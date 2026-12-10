import { recordAudit } from '@/lib/minutes/audit';
import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import WorkspaceModel from '@/models/MinutesWorkspace';
import {
  authenticated,
  apiError,
  HttpError,
  methodNotAllowed,
} from '@/lib/minutes/server';
import { stringField } from '@/lib/minutes/validation';
import { workspaceForMember } from '@/lib/minutes/spaces';
import type { Workspace } from '@/lib/minutes/types';
import { isHeadquarters, membership } from '@/lib/minutes/permissions';
import { DESCRIPTION_LIMIT, PRINT_COLOR_IDS, PRINT_COLORS, type PrintColor } from '@/lib/minutes/printColors';
import { aiDraftingConfigured } from '@/lib/minutes/aiDraft';
import { featureEnabled } from '@/lib/operator/flags';

function descriptionField(value: unknown) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new HttpError(400, 'The description must be text.');
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length > DESCRIPTION_LIMIT) throw new HttpError(400, `Keep the description to ${DESCRIPTION_LIMIT} characters.`);
  return text;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await authenticated(req, res);
    if (req.method === 'GET') {
      const workspaces = await WorkspaceModel.find({
        'members.userId': user.id,
      }).lean() as unknown as Workspace[];
      // Each person receives only their part: their own branches or subspaces and the people in them.
      return res.json({ workspaces: workspaces.map((space) => workspaceForMember(space, user.id)) });
    }
    if (req.method === 'PATCH') {
      const workspace = (await WorkspaceModel.findOne({ id: req.body.workspaceId, 'members.userId': user.id }).lean()) as unknown as Workspace | null;
      const member = workspace && membership(workspace, user.id);
      if (!workspace || !member) throw new HttpError(404, 'Workspace not found.');
      const actor = { id: user.id, name: member.name || user.name };
      if (req.body.action === 'transfer') {
        // Ownership moves to another member; the previous owner stays on as a headquarters administrator.
        if (member.role !== 'owner') throw new HttpError(403, 'Only the owner can hand over ownership.');
        if (workspace.kind === 'personal') throw new HttpError(400, 'A personal workspace belongs to one person and cannot be handed over.');
        const target = typeof req.body.toUserId === 'string' ? membership(workspace, req.body.toUserId) : undefined;
        if (!target || target.userId === user.id) throw new HttpError(400, 'Choose another member of this workspace.');
        if (req.body.confirmName !== workspace.name) throw new HttpError(400, 'Type the workspace name exactly to confirm.');
        const updated = await WorkspaceModel.findOneAndUpdate(
          { id: workspace.id, members: { $elemMatch: { userId: user.id, role: 'owner' } }, 'members.userId': target.userId },
          { $set: { 'members.$[me].role': 'head_admin', 'members.$[them].role': 'owner' } },
          { new: true, arrayFilters: [{ 'me.userId': user.id }, { 'them.userId': target.userId }] }
        ).lean() as unknown as Workspace | null;
        if (!updated) throw new HttpError(409, 'The workspace changed. Reload and try again.');
        await recordAudit(workspace, actor, {
          action: 'workspace.ownership_transferred', summary: `handed ownership of ${workspace.name} to ${target.name || target.email}`,
          targetType: 'workspace', targetId: workspace.id,
        });
        return res.json({ workspace: workspaceForMember(updated, user.id) });
      }
      if (req.body.action === 'ai') {
        // Sharing notes with an AI provider is the owner's decision, for the whole workspace.
        if (member.role !== 'owner') throw new HttpError(403, 'Only the owner can turn AI drafting on or off.');
        if (typeof req.body.aiDrafting !== 'boolean') throw new HttpError(400, 'Choose on or off.');
        if (req.body.aiDrafting && !aiDraftingConfigured()) throw new HttpError(400, 'AI drafting is not set up on this server yet.');
        const updated = (await WorkspaceModel.findOneAndUpdate({ id: workspace.id }, { $set: { aiDrafting: req.body.aiDrafting } }, { new: true }).lean()) as unknown as Workspace;
        if (!!workspace.aiDrafting !== req.body.aiDrafting)
          await recordAudit(workspace, actor, {
            action: 'workspace.ai_drafting', summary: req.body.aiDrafting ? 'turned on AI drafting from notes' : 'turned off AI drafting from notes',
            targetType: 'workspace', targetId: workspace.id,
          });
        return res.json({ workspace: workspaceForMember(updated, user.id) });
      }
      // Name, description and print colour: headquarters (or the owner of a personal space).
      if (!isHeadquarters(member)) throw new HttpError(403, 'Only headquarters can change the workspace details.');
      const changes: Partial<Pick<Workspace, 'name' | 'description' | 'printColor'>> = {};
      if (req.body.name !== undefined) changes.name = stringField(req.body.name, 'workspace name', 100, true);
      if (req.body.description !== undefined) changes.description = descriptionField(req.body.description);
      if (req.body.printColor !== undefined) {
        if (!PRINT_COLOR_IDS.includes(req.body.printColor)) throw new HttpError(400, 'Choose one of the print colours.');
        changes.printColor = req.body.printColor as PrintColor;
      }
      if (!Object.keys(changes).length) throw new HttpError(400, 'Nothing to change.');
      const updated = (await WorkspaceModel.findOneAndUpdate({ id: workspace.id }, { $set: changes }, { new: true, runValidators: true }).lean()) as unknown as Workspace;
      const said = [
        changes.name && changes.name !== workspace.name ? `renamed the workspace to ${changes.name}` : '',
        changes.description !== undefined && changes.description !== (workspace.description || '') ? 'updated the workspace description' : '',
        changes.printColor && changes.printColor !== (workspace.printColor || 'purple') ? `set the print colour to ${PRINT_COLORS[changes.printColor].label.toLowerCase()}` : '',
      ].filter(Boolean);
      if (said.length)
        await recordAudit(workspace, actor, { action: 'workspace.updated', summary: said.join(', '), targetType: 'workspace', targetId: workspace.id });
      return res.json({ workspace: workspaceForMember(updated, user.id) });
    }
    if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST', 'PATCH']);
    if (!await featureEnabled('new_workspaces')) throw new HttpError(503, 'New workspace creation is temporarily paused.');
    const name = stringField(req.body.name, 'workspace name', 100, true);
    const description = descriptionField(req.body.description);
    if (!['organization', 'group', 'personal'].includes(req.body.kind))
      throw new HttpError(400, 'Invalid workspace type.');
    const workspace = await WorkspaceModel.create({
      id: randomUUID(),
      name,
      description,
      printColor: 'purple',
      kind: req.body.kind,
      members: [
        {
          userId: user.id,
          name: user.name,
          email: user.email,
          role: 'owner',
          branchIds: [],
          subspaceGrants: [],
        },
      ],
      branches: [],
      subspaces: [],
      subspaceRevision: 0,
      createdAt: new Date().toISOString(),
    });
    await recordAudit({ id: workspace.id }, { id: user.id, name: user.name }, {
      action: 'workspace.created', summary: `created the workspace ${name}`, targetType: 'workspace', targetId: workspace.id,
    });
    return res.status(201).json({ workspace });
  } catch (error) {
    return apiError(res, error);
  }
}
