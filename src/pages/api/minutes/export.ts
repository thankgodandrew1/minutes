import type { NextApiRequest, NextApiResponse } from 'next';
import mongoose from 'mongoose';
import RecordModel from '@/models/MinutesRecord';
import AttachmentModel from '@/models/MinutesAttachment';
import ResolutionModel from '@/models/MinutesResolution';
import GoalModel from '@/models/MinutesGoal';
import QuoteModel from '@/models/MinutesQuote';
import AuditModel from '@/models/MinutesAudit';
import FutureWitnessModel from '@/models/MinutesFutureWitness';
import TimeBridgeModel from '@/models/MinutesTimeBridge';
import { AgendaModel, CommentModel, SignoffModel } from '@/models/MinutesCollaboration';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { isHeadquarters } from '@/lib/minutes/permissions';
import { recordAudit } from '@/lib/minutes/audit';
import { crc32, safeName, ZipWriter } from '@/lib/minutes/zip';
import { exportFileName, exportReadme, placeOf, recordFolder, recordMarkdown } from '@/lib/minutes/exportContent';
import type { MinutesRecord } from '@/lib/minutes/types';

// The archive streams to the browser as it is built, so files never sit in memory.
export const config = { api: { responseLimit: false } };
const filesBucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db!, { bucketName: 'minutes_files' });
type StoredFile = { id: string; recordId: string; storageId: mongoose.Types.ObjectId; filename: string; mime: string; size: number; createdAt: string; caption?: string; shareInMemories?: boolean };

/**
 * Everything in one workspace as a ZIP: readable records, attached files, and JSON for moving elsewhere.
 * Only the owner and headquarters can export, because the archive includes every space and private draft.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  let started = false;
  try {
    const user = await authenticated(req, res);
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    const { workspace, member } = await scopedWorkspace(req.query.workspaceId, user.id);
    if (!isHeadquarters(member)) throw new HttpError(403, 'Only the owner and headquarters can export a workspace.');
    const id = workspace.id;
    const [records, files, votes, goals, quotes, agenda, comments, signoffs, activity, futureTests, timeBridge] = await Promise.all([
      RecordModel.find({ workspaceId: id }).select('-_id -lastOfflineMutationId').sort({ date: 1 }).lean() as unknown as Promise<MinutesRecord[]>,
      AttachmentModel.find({ workspaceId: id }).select('+storageId -_id').sort({ createdAt: 1 }).lean() as unknown as Promise<StoredFile[]>,
      ResolutionModel.find({ workspaceId: id }).select('-_id').lean(),
      GoalModel.find({ workspaceId: id }).select('-_id').lean(),
      QuoteModel.find({ workspaceId: id }).select('-_id').lean(),
      AgendaModel.find({ workspaceId: id }).select('-_id').lean(),
      CommentModel.find({ workspaceId: id }).select('-_id').lean(),
      SignoffModel.find({ workspaceId: id }).select('-_id').lean(),
      AuditModel.find({ workspaceId: id }).select('-_id').sort({ at: 1 }).lean(),
      FutureWitnessModel.find({ workspaceId: id }).select('-_id').lean(),
      TimeBridgeModel.find({ workspaceId: id }).select('-_id').lean(),
    ]);
    const at = new Date().toISOString();
    await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
      action: 'workspace.exported', summary: `exported the workspace (${records.length} records, ${files.length} files)`, targetType: 'workspace', targetId: id,
    });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="minutes-export.zip"; filename*=UTF-8''${encodeURIComponent(exportFileName(workspace, at))}`);
    started = true;
    const zip = new ZipWriter((chunk) => new Promise<void>((resolve, reject) => {
      if (res.destroyed) return reject(new Error('The download was cancelled.'));
      if (res.write(chunk)) resolve();
      else res.once('drain', () => resolve());
    }));
    const byId = new Map(records.map((record) => [record.id, record]));
    await zip.addText('README.txt', exportReadme({
      workspace, byName: member.name || user.name, at,
      counts: { Records: records.length, Files: files.length, Votes: votes.length, Goals: goals.length, 'Agenda proposals': agenda.length, 'Review comments': comments.length },
    }));
    const { invitations: _private, ...shareable } = workspace as typeof workspace & { invitations?: unknown };
    await zip.addJson('workspace.json', shareable);
    for (const record of records) await zip.addText(`records/${recordFolder(record)}.md`, recordMarkdown(record, placeOf(record, workspace)), new Date(record.updatedAt || at));
    await zip.addJson('data/records.json', records);
    await zip.addJson('data/votes.json', votes);
    await zip.addJson('data/goals.json', goals);
    await zip.addJson('data/quotes.json', quotes);
    await zip.addJson('data/agenda.json', agenda);
    await zip.addJson('data/review-comments.json', comments);
    await zip.addJson('data/sign-offs.json', signoffs);
    await zip.addJson('data/future-witness.json', futureTests);
    await zip.addJson('data/time-bridge.json', timeBridge);
    await zip.addJson('data/activity-log.json', activity);
    await zip.addJson('data/attachments.json', files.map(({ storageId: _storage, ...file }) => ({ ...file, path: '' })));
    for (const file of files) {
      const record = byId.get(file.recordId);
      const path = `files/${record ? recordFolder(record) : 'Unfiled'}/${safeName(file.filename)}`;
      // Read once for the checksum, then again into the archive, so a large video is never held in memory.
      let crc = 0;
      let size = 0;
      try {
        for await (const chunk of filesBucket().openDownloadStream(file.storageId)) {
          crc = crc32(chunk as Uint8Array, crc);
          size += (chunk as Uint8Array).length;
        }
      } catch {
        await zip.addText(`${path}.missing.txt`, `This file (${file.filename}) could not be read from storage when the export was made.\n`);
        continue;
      }
      await zip.addStream(path, size, crc, filesBucket().openDownloadStream(file.storageId) as AsyncIterable<Uint8Array>, new Date(file.createdAt || at));
    }
    await zip.finish();
    res.end();
  } catch (error) {
    if (!started) return apiError(res, error);
    // Headers are gone; stopping the stream makes the browser report a failed download instead of a broken file.
    console.error('Minutes export failed:', error instanceof Error ? error.message : 'Error');
    res.destroy();
  }
}
