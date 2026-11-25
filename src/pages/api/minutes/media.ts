import type { NextApiRequest, NextApiResponse } from 'next';
import WorkspaceModel from '@/models/MinutesWorkspace';
import RecordModel from '@/models/MinutesRecord';
import AttachmentModel from '@/models/MinutesAttachment';
import { authenticated, apiError, methodNotAllowed } from '@/lib/minutes/server';
import { canRead, membership } from '@/lib/minutes/permissions';
import { MEDIA_MIME } from '@/lib/minutes/attachments';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    const workspaces = await WorkspaceModel.find({ 'members.userId': user.id }).lean() as unknown as Workspace[];
    const byWorkspace = new Map(workspaces.map((space) => [space.id, space]));
    const attachments = await AttachmentModel.find({ workspaceId: { $in: workspaces.map((space) => space.id) },
      shareInMemories: true, mime: { $in: MEDIA_MIME } })
      .select('id workspaceId recordId filename mime createdAt -_id').sort({ createdAt: -1 }).lean() as any[];
    const records = await RecordModel.find({ id: { $in: attachments.map((item) => item.recordId) } }).lean() as unknown as MinutesRecord[];
    const byRecord = new Map(records.map((record) => [`${record.workspaceId}:${record.id}`, record]));
    const media = attachments.flatMap((item) => {
      const space = byWorkspace.get(item.workspaceId);
      const record = byRecord.get(`${item.workspaceId}:${item.recordId}`);
      const member = space && membership(space, user.id);
      if (!space || !record || !member || !canRead(record, member)) return [];
      return [{ id: item.id, recordId: record.id, workspaceId: space.id, workspaceName: space.name,
        recordTitle: record.title, recordDate: record.date, filename: item.filename, mime: item.mime, createdAt: item.createdAt }];
    });
    return res.json({ media });
  } catch (error) { return apiError(res, error); }
}
