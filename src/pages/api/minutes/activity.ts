import type { NextApiRequest, NextApiResponse } from 'next';
import AuditModel from '@/models/MinutesAudit';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { activityFilterOf, canSeeEntry, canViewActivity, type ActivityEntry } from '@/lib/minutes/activity';
import { isHeadquarters } from '@/lib/minutes/permissions';

/** The activity log for one workspace, newest first, limited to what this administrator oversees. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    const { workspace, member } = await scopedWorkspace(req.query.workspaceId, user.id);
    if (!canViewActivity(member, workspace)) throw new HttpError(403, 'Only administrators can see the activity log.');
    const before = typeof req.query.before === 'string' && !Number.isNaN(Date.parse(req.query.before)) ? req.query.before : null;
    const filter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    const found = (await AuditModel.find({ workspaceId: workspace.id, ...(before ? { at: { $lt: before } } : {}) })
      .sort({ at: -1 })
      .limit(isHeadquarters(member) ? 100 : 400)
      .select('-_id')
      .lean()) as unknown as ActivityEntry[];
    const entries = found
      .filter((entry) => canSeeEntry(entry, member))
      .filter((entry) => filter === 'all' || activityFilterOf(entry.action) === filter)
      .slice(0, 100);
    return res.json({ entries, more: found.length === (isHeadquarters(member) ? 100 : 400) ? found[found.length - 1]?.at || null : null });
  } catch (error) {
    return apiError(res, error);
  }
}
