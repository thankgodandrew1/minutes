import type { Member, MinutesRecord } from './types';
import { branchAccess, canRead, isHeadquarters, subspaceAccess } from './permissions';

const MB = 1024 * 1024;
export const MAX_STANDARD_ATTACHMENT_BYTES = 25 * MB;
// One upload is one HTTP request, and Node ends requests after 5 minutes: 150 MB needs ~4 Mbps upstream.
export const DEFAULT_MAX_VIDEO_MB = 150;
export const DEFAULT_FILE_STORAGE_MB = 256;
// iPhones record QuickTime (.mov) by default; Android records MP4.
export const VIDEO_MIME = ['video/mp4', 'video/quicktime', 'video/webm'];
export const MEDIA_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', ...VIDEO_MIME];
export const DOCUMENT_MIME = ['application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];

export interface UploadLimits {
  standardBytes: number;
  videoBytes: number;
  /** Deployment-wide cap on stored attachment bytes, protecting the shared database. */
  storageBytes: number;
}
function megabytes(value: string | undefined, fallback: number, min: number, max: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}
/** Read on the server for each request; the browser receives limits from the API instead. */
export function uploadLimits(env: Record<string, string | undefined> = process.env): UploadLimits {
  return {
    standardBytes: MAX_STANDARD_ATTACHMENT_BYTES,
    videoBytes: megabytes(env.MINUTES_MAX_VIDEO_MB, DEFAULT_MAX_VIDEO_MB, 25, 2048) * MB,
    storageBytes: megabytes(env.MINUTES_FILE_STORAGE_MB, DEFAULT_FILE_STORAGE_MB, 25, 1048576) * MB,
  };
}
export function typeLimit(mime: string, limits: Pick<UploadLimits, 'standardBytes' | 'videoBytes'>) {
  return mime.startsWith('video/') ? limits.videoBytes : limits.standardBytes;
}
export function formatMegabytes(bytes: number) {
  return `${Math.floor(bytes / MB)} MB`;
}
/** The binding limit for one file: its type limit or the storage still available, whichever is smaller. */
export function uploadAllowance(mime: string, limits: UploadLimits, availableBytes: number) {
  const byType = typeLimit(mime, limits);
  if (availableBytes < byType)
    return {
      bytes: Math.max(0, availableBytes),
      message: `Not enough file storage left: ${formatMegabytes(Math.max(0, availableBytes))} available.`,
    };
  return {
    bytes: byType,
    message: `File exceeds the ${formatMegabytes(byType)} limit for ${mime.startsWith('video/') ? 'videos' : 'this file type'}.`,
  };
}

/** Parses a single `bytes=` range for media seeking. `null` means serve the whole file. */
export function parseByteRange(header: unknown, size: number): { start: number; end: number } | null | 'unsatisfiable' {
  if (typeof header !== 'string') return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (!match[1] && !match[2])) return null; // Malformed or multiple ranges: send everything.
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!suffix || !size) return 'unsatisfiable';
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(match[1]);
  const requestedEnd = match[2] ? Number(match[2]) : Infinity;
  if (requestedEnd < start) return null; // Reversed range: invalid, so ignore it.
  if (start >= size) return 'unsatisfiable';
  return { start, end: Math.min(requestedEnd, size - 1) };
}

export function matchesFileSignature(mime: string, bytes: Buffer) {
  const prefix = bytes.subarray(0, 16);
  if (mime === 'image/jpeg') return prefix[0] === 0xff && prefix[1] === 0xd8 && prefix[2] === 0xff;
  if (mime === 'image/png') return prefix.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mime === 'image/gif') return ['GIF87a', 'GIF89a'].includes(prefix.subarray(0, 6).toString());
  if (mime === 'image/webp') return prefix.subarray(0, 4).toString() === 'RIFF' && prefix.subarray(8, 12).toString() === 'WEBP';
  if (mime === 'video/mp4') return prefix.subarray(4, 8).toString() === 'ftyp';
  // Modern QuickTime files open with an ftyp atom; older ones with a top-level movie or data atom.
  if (mime === 'video/quicktime') return ['ftyp', 'moov', 'mdat', 'wide', 'free'].includes(prefix.subarray(4, 8).toString());
  if (mime === 'video/webm') return prefix.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (mime === 'application/pdf') return prefix.subarray(0, 5).toString() === '%PDF-';
  if (mime.includes('wordprocessingml')) return prefix.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  if (mime === 'text/plain') return !bytes.subarray(0, 512).includes(0) && !/^\s*<(?:!doctype|html|script|svg)/i.test(bytes.subarray(0, 512).toString());
  return false;
}
export function canAttach(record: MinutesRecord, member: Member) {
  if (!canRead(record, member) || record.publication === 'archived') return false;
  if (record.subspaceId) return isHeadquarters(member) || ['editor', 'admin'].includes(subspaceAccess(member, record.subspaceId) || '');
  if (record.branchId) return branchAccess(member, record.branchId) === 'admin' ||
    (branchAccess(member, record.branchId) === 'editor' && record.authorId === member.userId);
  return isHeadquarters(member);
}
