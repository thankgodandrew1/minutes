import type { NextApiRequest, NextApiResponse } from 'next';
import RecordModel from '@/models/MinutesRecord';
import AttachmentModel, { storedAttachmentBytes } from '@/models/MinutesAttachment';
import { uploadLimits } from '@/lib/minutes/attachments';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { canRead } from '@/lib/minutes/permissions';
import type { MinutesRecord } from '@/lib/minutes/types';
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    const { workspace, member } = await scopedWorkspace(req.query.workspaceId, user.id);
    if (typeof req.query.recordId !== 'string' || req.query.recordId.length > 100) throw new HttpError(400, 'Invalid record.');
    const record = await RecordModel.findOne({ id: req.query.recordId, workspaceId: workspace.id }).lean() as unknown as MinutesRecord | null;
    if (!record || !canRead(record, member)) throw new HttpError(404, 'Record not found.');
    const attachments = await AttachmentModel.find({ workspaceId: workspace.id, recordId: record.id })
      .select('id filename mime size createdAt shareInMemories -_id').sort({ createdAt: -1 }).lean();
    // Server-configured limits, so the form can warn before a large upload starts.
    const limits = uploadLimits();
    return res.json({ attachments, limits: { ...limits, availableBytes: Math.max(0, limits.storageBytes - await storedAttachmentBytes()) } });
  } catch (error) { return apiError(res, error); }
}
