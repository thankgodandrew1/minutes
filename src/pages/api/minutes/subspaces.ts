import { recordAudit } from '@/lib/minutes/audit';
import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import WorkspaceModel from '@/models/MinutesWorkspace';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { isHeadquarters } from '@/lib/minutes/permissions';
import { stringField } from '@/lib/minutes/validation';
import { deleteSpace } from '@/lib/minutes/spaceDeletion';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (!['POST', 'DELETE'].includes(req.method || '')) return methodNotAllowed(res, ['POST', 'DELETE']);
    const { workspace, member } = await scopedWorkspace(req.body.workspaceId, user.id);
    if (workspace.kind !== 'group' || !isHeadquarters(member))
      throw new HttpError(403, 'Only group administrators can change subspaces.');
    // Deleting is two-step: a destination for the records, then the subspace name typed exactly.
    if (req.method === 'DELETE') {
      const name = workspace.subspaces?.find((item) => item.id === req.body.id || item.id === req.body.subspaceId)?.name || 'a subspace';
      const outcome = await deleteSpace(workspace, user, 'subspace', req.body);
      await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
        action: 'subspace.deleted', summary: `deleted the subspace ${name} (${outcome.moved} ${outcome.moved === 1 ? 'record' : 'records'} moved)`, targetType: 'subspace', targetId: outcome.deleted,
      });
      return res.json(outcome);
    }
    const name = stringField(req.body.name, 'subspace name', 100, true);
    if (workspace.subspaces?.some((space) => space.name.toLowerCase() === name.toLowerCase()))
      throw new HttpError(409, 'A subspace with this name already exists.');
    const subspace = { id: randomUUID(), name, createdAt: new Date().toISOString() };
    const revision = workspace.subspaceRevision || 0;
    const updated = await WorkspaceModel.updateOne(
      { id: workspace.id, members: { $elemMatch: { userId: user.id, role: member.role } },
        ...(revision ? { subspaceRevision: revision } : { $or: [{ subspaceRevision: 0 }, { subspaceRevision: { $exists: false } }] }) },
      { $push: { subspaces: subspace }, $inc: { subspaceRevision: 1 } },
      { runValidators: true }
    );
    if (!updated.modifiedCount) throw new HttpError(409, 'Subspace or access changed. Reload and try again.');
    await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
      action: 'subspace.created', summary: `created the subspace ${subspace.name}`, targetType: 'subspace', targetId: subspace.id, subspaceId: subspace.id,
    });
    return res.status(201).json({ subspace, subspaceRevision: revision + 1 });
  } catch (error) { return apiError(res, error); }
}
