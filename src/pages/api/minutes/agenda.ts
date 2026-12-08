import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import { AgendaModel } from '@/models/MinutesCollaboration';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import {
  canManageAgenda,
  canProposeAgenda,
  canSeeAgenda,
  CollaborationError,
  parseAgendaItem,
  type AgendaItem,
} from '@/lib/minutes/collaboration';
import { recordAudit } from '@/lib/minutes/audit';
import { sendNotices } from '@/lib/minutes/noticeServer';

/** Agenda items proposed before a meeting: GET to list, POST to propose, PATCH to schedule, decline, reopen or withdraw. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'POST', 'PATCH'].includes(req.method || '')) return methodNotAllowed(res, ['GET', 'POST', 'PATCH']);
    const { workspace, member } = await scopedWorkspace(req.method === 'GET' ? req.query.workspaceId : req.body.workspaceId, user.id);
    if (req.method === 'GET') {
      const items = (await AgendaModel.find({ workspaceId: workspace.id }).sort({ createdAt: -1 }).limit(300).select('-_id').lean()) as unknown as AgendaItem[];
      return res.json({ items: items.filter((item) => canSeeAgenda(item, member)) });
    }
    const now = new Date().toISOString();
    const name = member.name || user.name;
    if (req.method === 'POST') {
      const branchId = typeof req.body.branchId === 'string' && req.body.branchId ? req.body.branchId : null;
      const subspaceId = typeof req.body.subspaceId === 'string' && req.body.subspaceId ? req.body.subspaceId : null;
      if ((branchId && !workspace.branches.some((branch) => branch.id === branchId)) || (subspaceId && !workspace.subspaces?.some((space) => space.id === subspaceId)))
        throw new HttpError(400, 'Choose a space in this workspace.');
      if (!canProposeAgenda(member, workspace, branchId, subspaceId)) throw new HttpError(403, 'You can propose items only for your own spaces.');
      const fields = parseAgendaItem(req.body);
      const pending = await AgendaModel.countDocuments({ workspaceId: workspace.id, proposerId: user.id, status: 'proposed' });
      if (pending >= 20) throw new HttpError(429, 'You have 20 proposals waiting. Withdraw some or wait for the next meeting.');
      const item: AgendaItem = { id: randomUUID(), workspaceId: workspace.id, branchId, subspaceId, ...fields, proposerId: user.id, proposerName: name,
        createdAt: now, status: 'proposed', decidedByName: null, decidedAt: null };
      await AgendaModel.create(item);
      return res.status(201).json({ item });
    }
    if (typeof req.body.id !== 'string') throw new HttpError(400, 'Choose an agenda item.');
    const item = (await AgendaModel.findOne({ id: req.body.id, workspaceId: workspace.id }).select('-_id').lean()) as unknown as AgendaItem | null;
    if (!item || !canSeeAgenda(item, member)) throw new HttpError(404, 'Agenda item not found.');
    const action = req.body.action;
    if (action === 'withdraw') {
      if (item.proposerId !== user.id || item.status !== 'proposed') throw new HttpError(403, 'Only the person who proposed it can withdraw it, before it is decided.');
      await AgendaModel.deleteOne({ id: item.id });
      return res.json({ removed: item.id });
    }
    const next = action === 'schedule' ? 'scheduled' : action === 'decline' ? 'declined' : action === 'reopen' ? 'proposed' : null;
    if (!next) throw new HttpError(400, 'Unknown agenda action.');
    if (!canManageAgenda(item, member)) throw new HttpError(403, 'Only writers of this space decide its agenda.');
    const updated = await AgendaModel.findOneAndUpdate(
      { id: item.id },
      { $set: { status: next, decidedByName: next === 'proposed' ? null : name, decidedAt: next === 'proposed' ? null : now } },
      { new: true }
    )
      .select('-_id')
      .lean();
    if (next === 'declined')
      await recordAudit(workspace, { id: user.id, name }, { action: 'agenda.declined', summary: `declined the agenda item “${item.title}”`, targetType: 'record', branchId: item.branchId, subspaceId: item.subspaceId });
    if (next !== 'proposed')
      await sendNotices(workspace, [item.proposerId], {
        actorId: user.id, actorName: name, recordId: null, title: item.title, kind: next === 'scheduled' ? 'agenda_added' : 'agenda_declined', text: '',
      });
    return res.json({ item: updated });
  } catch (error) {
    if (error instanceof CollaborationError) return res.status(error.status).json({ error: error.message });
    return apiError(res, error);
  }
}
