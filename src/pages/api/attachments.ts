import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import Busboy from 'busboy';
import mongoose from 'mongoose';
import RecordModel from '@/models/MinutesRecord';
import WorkspaceModel from '@/models/MinutesWorkspace';
import AttachmentModel, { storedAttachmentBytes } from '@/models/MinutesAttachment';
import { authenticated, apiError, HttpError, scopedWorkspace } from '@/lib/minutes/server';
import { canRead, membership } from '@/lib/minutes/permissions';
import {
  canAttach,
  DOCUMENT_MIME,
  formatMegabytes,
  matchesFileSignature,
  MEDIA_MIME,
  parseByteRange,
  uploadAllowance,
  uploadLimits,
  type UploadLimits,
} from '@/lib/minutes/attachments';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';
import { FavoriteError, parseCaption } from '@/lib/minutes/favorites';
import { featureEnabled } from '@/lib/operator/flags';

// Uploads stream straight into GridFS and downloads stream out, so neither is held in memory.
export const config = { api: { bodyParser: false, responseLimit: false } };
const MULTIPART_OVERHEAD = 64 * 1024;
// Small rejected uploads are read to the end so the client reliably receives the error response.
const DRAIN_BYTES = 32 * 1024 * 1024;
type Upload = { filename: string; mime: string; size: number; storageId: mongoose.Types.ObjectId };
type StoredAttachment = { id: string; workspaceId: string; recordId: string; storageId: mongoose.Types.ObjectId;
  filename: string; mime: string; size: number };

const filesBucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db!, { bucketName: 'minutes_files' });
/**
 * Discards an unread request body, up to a budget. Replying while a client is still sending and then
 * closing makes TCP reset the connection, and browsers report that instead of the error message.
 */
function drainRequest(req: NextApiRequest, budget: number) {
  return new Promise<boolean>((resolve) => {
    let seen = 0;
    const finish = (complete: boolean) => {
      clearTimeout(timer);
      req.off('data', onData);
      resolve(complete);
    };
    const onData = (chunk: Buffer) => {
      seen += chunk.length;
      if (seen > budget) { req.pause(); finish(false); }
    };
    const timer = setTimeout(() => finish(false), 30000);
    req.on('data', onData);
    req.once('end', () => finish(true));
    req.once('close', () => finish(req.complete));
    req.resume();
  });
}
/** ASCII fallback plus an RFC 5987 UTF-8 name; raw non-Latin-1 header text would throw. */
function contentDisposition(type: 'inline' | 'attachment', filename: string) {
  const fallback = filename.replace(/[^\x20-\x7e]|["\\]/g, '_');
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${type}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

async function receiveUpload(req: NextApiRequest, bucket: mongoose.mongo.GridFSBucket,
  limits: UploadLimits, availableBytes: number): Promise<Upload> {
  // Assigned inside a parser callback, so hold it in an object TypeScript will not narrow to null.
  const state: { upload: Promise<Upload> | null } = { upload: null };
  // files/fields limits reject extra parts. Busboy's parts limit fires on reaching the count, so a
  // limit of one would refuse every valid single-file upload.
  // Browsers send filenames as raw UTF-8; busboy would otherwise decode them as Latin-1 (é → Ã©).
  const parser = Busboy({ headers: req.headers, defParamCharset: 'utf8', limits: { files: 1, fields: 0,
    fileSize: Math.max(limits.videoBytes, limits.standardBytes) } });
  const parsed = new Promise<void>((resolve, reject) => {
    parser.on('file', (_field, file, info) => {
      const mime = info.mimeType;
      if (![...MEDIA_MIME, ...DOCUMENT_MIME].includes(mime)) {
        file.resume();
        reject(new HttpError(400, 'Unsupported file type.'));
        return;
      }
      const filename = (info.filename || 'attachment').slice(0, 180);
      const allowance = uploadAllowance(mime, limits, availableBytes);
      // The declared request size already exceeds this type's limit: refuse before storing anything.
      const declared = Number(req.headers['content-length']);
      if (Number.isFinite(declared) && declared > allowance.bytes + MULTIPART_OVERHEAD) {
        file.resume();
        reject(new HttpError(413, allowance.message));
        return;
      }
      const stream = bucket.openUploadStream(filename, { contentType: mime });
      let size = 0;
      let checked = false;
      let prefix = Buffer.alloc(0);
      let held: Buffer[] = [];
      const signatureBytes = mime === 'text/plain' ? 512 : 16;
      const validator = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          size += chunk.length;
          if (size > allowance.bytes) return callback(new HttpError(413, allowance.message));
          if (checked) { this.push(chunk); return callback(); }
          held.push(chunk);
          prefix = Buffer.concat([prefix, chunk.subarray(0, signatureBytes - prefix.length)]);
          if (prefix.length >= signatureBytes) {
            if (!matchesFileSignature(mime, prefix)) return callback(new HttpError(400, 'File content does not match its type.'));
            checked = true;
            for (const part of held) this.push(part);
            held = [];
          }
          callback();
        },
        flush(callback) {
          if (!size || !matchesFileSignature(mime, prefix)) return callback(new HttpError(400, 'Unsupported or empty file.'));
          for (const part of held) this.push(part);
          callback();
        },
      });
      file.on('limit', () => validator.destroy(new HttpError(413, allowance.message)));
      state.upload = pipeline(file, validator, stream)
        .then(() => ({ filename, mime, size, storageId: stream.id as mongoose.Types.ObjectId }))
        .catch(async (error) => { await stream.abort().catch(() => {}); parser.destroy(error); throw error; });
      // Attach a rejection handler now; the parser can still be reading when the stream fails.
      void state.upload.catch(() => {});
    });
    parser.on('filesLimit', () => reject(new HttpError(400, 'Choose one file.')));
    parser.on('fieldsLimit', () => reject(new HttpError(400, 'Unexpected form fields.')));
    parser.on('error', reject);
    parser.on('close', resolve);
    req.on('aborted', () => reject(new HttpError(400, 'Upload was interrupted.')));
  });
  req.pipe(parser);
  try {
    await parsed;
    if (!state.upload) throw new HttpError(400, 'Choose one file.');
    return await state.upload;
  } catch (error) {
    req.unpipe(parser);
    parser.destroy();
    if (state.upload) {
      const completed = await state.upload.catch(() => null);
      if (completed) await bucket.delete(completed.storageId).catch(() => {});
    }
    throw error;
  }
}

async function download(req: NextApiRequest, res: NextApiResponse, userId: string) {
  if (typeof req.query.id !== 'string' || req.query.id.length > 100) throw new HttpError(400, 'Invalid attachment.');
  const attachment = await AttachmentModel.findOne({ id: req.query.id }).select('+storageId').lean() as unknown as StoredAttachment | null;
  if (!attachment) throw new HttpError(404, 'Attachment not found.');
  const { workspace, member } = await scopedWorkspace(attachment.workspaceId, userId);
  const record = await RecordModel.findOne({ id: attachment.recordId, workspaceId: workspace.id }).lean() as unknown as MinutesRecord | null;
  if (!record || !canRead(record, member)) throw new HttpError(404, 'Attachment not found.');
  res.setHeader('Content-Type', attachment.mime);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Disposition', contentDisposition(MEDIA_MIME.includes(attachment.mime) ? 'inline' : 'attachment', attachment.filename));
  // Browsers fetch video in byte ranges to play and seek; Safari will not play video without them.
  const range = parseByteRange(req.headers.range, attachment.size);
  if (range === 'unsatisfiable') {
    res.setHeader('Content-Range', `bytes */${attachment.size}`);
    return res.status(416).end();
  }
  const { start, end } = range || { start: 0, end: attachment.size - 1 };
  if (range) {
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${attachment.size}`);
  }
  res.setHeader('Content-Length', end - start + 1);
  try {
    // `end` is exclusive for GridFS. pipeline also stops reading when a viewer seeks away.
    await pipeline(filesBucket().openDownloadStream(attachment.storageId, { start, end: end + 1 }), res);
  } catch {
    if (!res.headersSent) res.status(404).end();
    else res.destroy();
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (req.method === 'GET') return await download(req, res, user.id);
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); throw new HttpError(405, 'Method not allowed.'); }
    if (!await featureEnabled('uploads')) throw new HttpError(503, 'Uploads are temporarily paused. Existing files remain available.');
    if (typeof req.query.recordId !== 'string' || req.query.recordId.length > 100) throw new HttpError(400, 'Invalid record.');
    // Every access check happens before any of the request body is read.
    const { workspace, member } = await scopedWorkspace(req.query.workspaceId, user.id);
    const record = await RecordModel.findOne({ id: req.query.recordId, workspaceId: workspace.id }).lean() as unknown as MinutesRecord | null;
    if (!record || !canAttach(record, member)) throw new HttpError(403, 'You cannot attach files to this record.');
    if (await AttachmentModel.countDocuments({ workspaceId: workspace.id, recordId: record.id }) >= 100)
      throw new HttpError(409, 'This record has reached its 100 attachment limit.');
    const limits = uploadLimits();
    const available = limits.storageBytes - await storedAttachmentBytes();
    if (available <= 0) throw new HttpError(413, 'File storage is full. Ask an administrator to free space or raise the storage limit.');
    const declared = Number(req.headers['content-length']);
    const largestAllowed = Math.min(Math.max(limits.videoBytes, limits.standardBytes), available);
    if (Number.isFinite(declared) && declared > largestAllowed + MULTIPART_OVERHEAD)
      throw new HttpError(413, available < limits.videoBytes
        ? `Not enough file storage left: ${formatMegabytes(available)} available.`
        : `File exceeds the ${formatMegabytes(largestAllowed)} upload limit.`);

    // An optional caption, shown in Memories and favorites instead of the record title. Checked
    // before any file data is read, so a bad caption never costs a long upload.
    const caption = parseCaption(typeof req.query.caption === 'string' ? req.query.caption : '');
    const bucket = filesBucket();
    const upload = await receiveUpload(req, bucket, limits, available);
    try {
      // Access may have changed during a long upload; check again before linking the file.
      const currentWorkspace = await WorkspaceModel.findOne({ id: workspace.id, 'members.userId': user.id }).lean() as unknown as Workspace | null;
      const currentRecord = await RecordModel.findOne({ id: record.id, workspaceId: workspace.id }).lean() as unknown as MinutesRecord | null;
      const currentMember = currentWorkspace && membership(currentWorkspace, user.id);
      if (!currentRecord || !currentMember || !canAttach(currentRecord, currentMember))
        throw new HttpError(403, 'Your attachment access changed. Reload the record.');
      const shareInMemories = req.query.shareInMemories === 'true' && MEDIA_MIME.includes(upload.mime);
      const attachment = await AttachmentModel.create({ id: randomUUID(), workspaceId: workspace.id, recordId: record.id,
        storageId: upload.storageId, filename: upload.filename, mime: upload.mime, size: upload.size,
        uploaderId: user.id, createdAt: new Date().toISOString(), shareInMemories, caption });
      return res.status(201).json({ attachment: { id: attachment.id, filename: attachment.filename, mime: attachment.mime,
        size: attachment.size, createdAt: attachment.createdAt, shareInMemories, caption } });
    } catch (error) {
      await bucket.delete(upload.storageId).catch(() => {});
      throw error;
    }
  } catch (error) {
    // A rejected upload may still be arriving: finish reading a small remainder, otherwise close.
    if (req.method === 'POST' && !req.complete) {
      const declared = Number(req.headers['content-length']);
      const drained = !(declared > DRAIN_BYTES) && (await drainRequest(req, DRAIN_BYTES));
      if (!drained) res.setHeader('Connection', 'close');
    }
    if (error instanceof FavoriteError) return res.status(400).json({ error: error.message });
    return apiError(res, error);
  }
}
