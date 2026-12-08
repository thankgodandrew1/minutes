import type { NextApiRequest, NextApiResponse } from 'next';
import RecordModel from '@/models/MinutesRecord';
import ProgressModel from '@/models/MinutesTaskProgress';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { canRead } from '@/lib/minutes/permissions';
import type { MinutesRecord } from '@/lib/minutes/types';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'PATCH'].includes(req.method || '')) return methodNotAllowed(res, ['GET', 'PATCH']);
    const input = req.method === 'GET' ? req.query : req.body;
    const { workspace, member } = await scopedWorkspace(input.workspaceId, user.id);
    if (typeof input.recordId !== 'string' || input.recordId.length > 100)
      throw new HttpError(400, 'Invalid record.');
    const record = await RecordModel.findOne({ id: input.recordId, workspaceId: workspace.id }).lean() as unknown as MinutesRecord | null;
    if (!record || !canRead(record, member)) throw new HttpError(404, 'Record not found.');
    if (req.method === 'GET') {
      const progress = await ProgressModel.find({ recordId: record.id, workspaceId: workspace.id }).select('actionId userId done updatedAt -_id').lean();
      return res.json({ progress });
    }
    if (typeof input.actionId !== 'string' || input.actionId.length > 100 || typeof input.done !== 'boolean')
      throw new HttpError(400, 'Invalid task update.');
    const task = record.actions.find((action) => action.id === input.actionId);
    if (!task) throw new HttpError(404, 'Task not found.');
    if (!task.assigneeIds?.includes(user.id))
      throw new HttpError(403, 'Only an assigned member can update this task.');
    const updatedAt = new Date().toISOString();
    await ProgressModel.updateOne(
      { workspaceId: workspace.id, recordId: record.id, actionId: task.id, userId: user.id },
      { $set: { done: input.done, updatedAt } },
      { upsert: true, runValidators: true }
    );
    return res.json({ progress: { actionId: task.id, userId: user.id, done: input.done, updatedAt } });
  } catch (error) { return apiError(res, error); }
}
