import type { NextApiRequest, NextApiResponse } from 'next';
import WorkspaceModel from '@/models/MinutesWorkspace';
import RecordModel from '@/models/MinutesRecord';
import AttachmentModel from '@/models/MinutesAttachment';
import { authenticated, apiError, methodNotAllowed } from '@/lib/minutes/server';
import { canRead, membership } from '@/lib/minutes/permissions';
import { canAttach, DOCUMENT_MIME, MEDIA_MIME } from '@/lib/minutes/attachments';
import { likeSummaries } from '@/lib/minutes/favoritesServer';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    const workspaces = await WorkspaceModel.find({ 'members.userId': user.id }).lean() as unknown as Workspace[];
    const byWorkspace = new Map(workspaces.map((space) => [space.id, space]));
    const attachments = await AttachmentModel.find({ workspaceId: { $in: workspaces.map((space) => space.id) },
      shareInMemories: true, mime: { $in: MEDIA_MIME } })
      .select('id workspaceId recordId filename mime caption createdAt -_id').sort({ createdAt: -1 }).lean() as any[];
    const records = await RecordModel.find({ id: { $in: attachments.map((item) => item.recordId) } }).lean() as unknown as MinutesRecord[];
    const byRecord = new Map(records.map((record) => [`${record.workspaceId}:${record.id}`, record]));
    const media = attachments.flatMap((item) => {
      const space = byWorkspace.get(item.workspaceId);
      const record = byRecord.get(`${item.workspaceId}:${item.recordId}`);
      const member = space && membership(space, user.id);
      if (!space || !record || !member || !canRead(record, member)) return [];
      return [{ id: item.id, recordId: record.id, workspaceId: space.id, workspaceName: space.name,
        recordTitle: record.title, recordDate: record.date, filename: item.filename, mime: item.mime, createdAt: item.createdAt,
        caption: item.caption || '', canEditCaption: canAttach(record, member) }];
    });
    const likes = await likeSummaries('memory', media, user.id, byWorkspace);
    // Each record's documents travel with its album, so they can be downloaded from Memories.
    // Only records already shown above (readable, with shared media) are included.
    const shown = new Map(media.map((item) => [`${item.workspaceId}:${item.recordId}`, item]));
    const documents = ((await AttachmentModel.find({
      workspaceId: { $in: Array.from(new Set(media.map((item) => item.workspaceId))) },
      recordId: { $in: Array.from(new Set(media.map((item) => item.recordId))) },
      mime: { $in: DOCUMENT_MIME },
    }).select('id workspaceId recordId filename mime size createdAt -_id').sort({ createdAt: 1 }).lean()) as unknown as
      { id: string; workspaceId: string; recordId: string; filename: string; mime: string; size: number; createdAt: string }[])
      .filter((item) => shown.has(`${item.workspaceId}:${item.recordId}`));
    return res.json({ media: media.map((item) => ({ ...item, likes: likes.get(item.id) })), documents });
  } catch (error) { return apiError(res, error); }
}
