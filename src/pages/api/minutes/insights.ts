import type { NextApiRequest, NextApiResponse } from 'next';
import RecordModel from '@/models/MinutesRecord';
import ProgressModel from '@/models/MinutesTaskProgress';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { readableRecordsFilter } from '@/lib/minutes/permissions';
import { canViewInsights, computeInsights, monthWindow, type InsightProgress } from '@/lib/minutes/insights';
import type { MinutesRecord } from '@/lib/minutes/types';

const lagosToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });

/** Meeting frequency and follow-through per space, for headquarters and space administrators. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    const { workspace, member } = await scopedWorkspace(req.query.workspaceId, user.id);
    if (!canViewInsights(member, workspace)) throw new HttpError(403, 'Only administrators can see insights.');
    const today = lagosToday();
    const from = `${monthWindow(today)[0]}-01`;
    const records = (await RecordModel.find({ $and: [readableRecordsFilter(workspace.id, member), { date: { $gte: from } }] })
      .select('id workspaceId branchId subspaceId type date approval publication correctionOfId actions history.action history.at -_id')
      .lean()) as unknown as MinutesRecord[];
    const progress = records.length
      ? ((await ProgressModel.find({ recordId: { $in: records.map((record) => record.id) } })
          .select('recordId actionId userId done -_id')
          .lean()) as unknown as InsightProgress[])
      : [];
    res.setHeader('Cache-Control', 'private, max-age=60');
    return res.json({ insights: computeInsights({ workspace, member, records, progress, today }) });
  } catch (error) {
    return apiError(res, error);
  }
}
