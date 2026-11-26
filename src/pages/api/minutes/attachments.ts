import type { NextApiRequest, NextApiResponse } from 'next';
import RecordModel from '@/models/MinutesRecord';
import AttachmentModel, { storedAttachmentBytes } from '@/models/MinutesAttachment';
import { canAttach, uploadLimits } from '@/lib/minutes/attachments';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { canRead } from '@/lib/minutes/permissions';
import { FavoriteError, parseCaption } from '@/lib/minutes/favorites';
import type { MinutesRecord } from '@/lib/minutes/types';
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (req.method === 'PATCH') {
      // Edit a caption: allowed to anyone who may attach files to the record.
      const { workspace, member } = await scopedWorkspace(req.body.workspaceId, user.id);
      if (typeof req.body.id !== 'string' || req.body.id.length > 100) throw new HttpError(400, 'Invalid attachment.');
      const caption = parseCaption(req.body.caption);
      const attachment = (await AttachmentModel.findOne({ id: req.body.id, workspaceId: workspace.id }).lean()) as unknown as
        { id: string; recordId: string } | null;
      const record = attachment && ((await RecordModel.findOne({ id: attachment.recordId, workspaceId: workspace.id }).lean()) as unknown as MinutesRecord | null);
      if (!attachment || !record || !canRead(record, member)) throw new HttpError(404, 'Attachment not found.');
      if (!canAttach(record, member)) throw new HttpError(403, 'You cannot change captions on this record.');
      await AttachmentModel.updateOne({ id: attachment.id, workspaceId: workspace.id }, { $set: { caption } });
      return res.json({ attachment: { id: attachment.id, caption } });
    }
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET', 'PATCH']);
    const { workspace, member } = await scopedWorkspace(req.query.workspaceId, user.id);
    if (typeof req.query.recordId !== 'string' || req.query.recordId.length > 100) throw new HttpError(400, 'Invalid record.');
    const record = await RecordModel.findOne({ id: req.query.recordId, workspaceId: workspace.id }).lean() as unknown as MinutesRecord | null;
    if (!record || !canRead(record, member)) throw new HttpError(404, 'Record not found.');
    const attachments = await AttachmentModel.find({ workspaceId: workspace.id, recordId: record.id })
      .select('id filename mime size createdAt shareInMemories caption -_id').sort({ createdAt: -1 }).lean();
    // Server-configured limits, so the form can warn before a large upload starts.
    const limits = uploadLimits();
    return res.json({ attachments, limits: { ...limits, availableBytes: Math.max(0, limits.storageBytes - await storedAttachmentBytes()) } });
  } catch (error) {
    if (error instanceof FavoriteError) return res.status(400).json({ error: error.message });
    return apiError(res, error);
  }
}
