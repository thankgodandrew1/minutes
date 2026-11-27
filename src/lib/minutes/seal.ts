import { createHash, createHmac, createPrivateKey, createPublicKey, hkdfSync, sign, timingSafeEqual, verify, type KeyObject } from 'crypto';
import { canonicalRecord } from './sealCanonical';
import type { MinutesRecord, RecordVersion } from './types';

/**
 * Seals for approved records. A seal code names the record and the moment of approval, and carries
 * a signature over the fingerprint of the approved content. Only this server can issue a valid code,
 * so codes cannot be guessed to discover records, and an edited database entry no longer verifies.
 */
const RECORD_ID = /^[A-Za-z0-9-]{1,100}$/;
const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');

/** Stable signing key. Set MINUTES_SEAL_SEED to 64 hex characters before production rotation. */
export function sealSigningKey(secret = process.env.AUTH_SECRET): KeyObject | null {
  const explicit = process.env.MINUTES_SEAL_SEED;
  if (explicit && !/^[0-9a-fA-F]{64}$/.test(explicit)) return null;
  if (!explicit && (!secret || secret.length < 16)) return null;
  const seed = explicit ? Buffer.from(explicit, 'hex') : Buffer.from(hkdfSync('sha256', secret!, 'minutes', 'record-seal-ed25519-v2', 32));
  return createPrivateKey({ key: Buffer.concat([ED25519_PKCS8_PREFIX, seed]), format: 'der', type: 'pkcs8' });
}
export function sealPublicKey(key: KeyObject) {
  const publicKey = createPublicKey(key);
  const spki = publicKey.export({ format: 'der', type: 'spki' }) as Buffer;
  return { spki: spki.toString('base64'), fingerprint: createHash('sha256').update(spki).digest('hex') };
}
export function signedSealCode(key: KeyObject, recordId: string, approvedAt: string, digest: string) {
  const time = new Date(approvedAt).getTime().toString(36);
  const payload = `minutes-seal-v2|${recordId}|${time}|${digest}`;
  return `v2.${recordId}.${time}.${sign(null, Buffer.from(payload), key).toString('base64url')}`;
}
export function parseSignedSealCode(code: unknown) {
  if (typeof code !== 'string' || code.length > 210) return null;
  const parts = code.split('.');
  if (parts.length !== 4 || parts[0] !== 'v2') return null;
  const [, recordId, time, signature] = parts;
  const approvedMs = parseInt(time, 36);
  if (!RECORD_ID.test(recordId) || !/^[0-9a-z]{1,12}$/.test(time) || !Number.isSafeInteger(approvedMs) || !/^[A-Za-z0-9_-]{86}$/.test(signature)) return null;
  return { recordId, time, approvedMs, signature };
}
export function verifySignedSeal(key: KeyObject, code: unknown, record: MinutesRecord | null) {
  const parsed = parseSignedSealCode(code);
  if (!parsed || !record || record.id !== parsed.recordId) return null;
  const approval = (record.history || []).find((event) => event.action === 'approve' && new Date(event.at).getTime() === parsed.approvedMs);
  if (!approval) return null;
  const digest = fingerprint({ ...approval.content, id: record.id, workspaceId: record.workspaceId }, approval.at);
  const payload = `minutes-seal-v2|${record.id}|${parsed.time}|${digest}`;
  if (!verify(null, Buffer.from(payload), createPublicKey(key), Buffer.from(parsed.signature, 'base64url'))) return null;
  const latest = latestApproval(record);
  const status: 'current' | 'archived' | 'superseded' | 'withdrawn' =
    latest && latest.at !== approval.at ? 'superseded' : record.approval !== 'approved' ? 'withdrawn' : record.publication === 'archived' ? 'archived' : 'current';
  return { approval, digest, status, latest };
}

/** A key for seals only, derived from the app secret so no new secret has to be configured. */
export function sealKey(secret = process.env.AUTH_SECRET): Buffer | null {
  if (!secret || secret.length < 16) return null;
  return Buffer.from(hkdfSync('sha256', secret, 'minutes', 'record-seal-v1', 32));
}
export function fingerprint(record: Parameters<typeof canonicalRecord>[0], approvedAt: string) {
  return createHash('sha256').update(canonicalRecord(record, approvedAt), 'utf8').digest('hex');
}
/** The latest approval, which is the version a current print shows. */
export function latestApproval(record: Pick<MinutesRecord, 'history'>): RecordVersion | undefined {
  return [...(record.history || [])].reverse().find((event) => event.action === 'approve');
}
function tag(key: Buffer, recordId: string, approvedAt: string, digest: string) {
  return createHmac('sha256', key).update(`${recordId}|${approvedAt}|${digest}`).digest('base64url').slice(0, 22);
}
export function sealCode(key: Buffer, recordId: string, approvedAt: string, digest: string) {
  return `${recordId}.${new Date(approvedAt).getTime().toString(36)}.${tag(key, recordId, approvedAt, digest)}`;
}
export function parseSealCode(code: unknown) {
  if (typeof code !== 'string' || code.length > 160) return null;
  const parts = code.split('.');
  if (parts.length !== 3) return null;
  const [recordId, time, signature] = parts;
  const approvedMs = parseInt(time, 36);
  if (!RECORD_ID.test(recordId) || !/^[0-9a-z]{1,12}$/.test(time) || !Number.isFinite(approvedMs) || !/^[A-Za-z0-9_-]{22}$/.test(signature))
    return null;
  return { recordId, approvedMs, signature };
}
/** Finds the approval a code refers to and checks its signature against that approved content. */
export function verifySeal(key: Buffer, code: unknown, record: MinutesRecord | null) {
  const parsed = parseSealCode(code);
  if (!parsed || !record || record.id !== parsed.recordId) return null;
  const approval = (record.history || []).find(
    (event) => event.action === 'approve' && new Date(event.at).getTime() === parsed.approvedMs
  );
  if (!approval) return null;
  const snapshot = { ...approval.content, id: record.id, workspaceId: record.workspaceId };
  const digest = fingerprint(snapshot, approval.at);
  const expected = Buffer.from(tag(key, record.id, approval.at, digest));
  const given = Buffer.from(parsed.signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const latest = latestApproval(record);
  const status: 'current' | 'archived' | 'superseded' | 'withdrawn' =
    latest && latest.at !== approval.at
      ? 'superseded'
      : record.approval !== 'approved'
        ? 'withdrawn'
        : record.publication === 'archived'
          ? 'archived'
          : 'current';
  return { approval, digest, status, latest };
}
