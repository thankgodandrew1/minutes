import type { RecordContent } from './types';

/**
 * The exact text a record's fingerprint is computed over: the approved content, plus which record
 * and which approval it belongs to. Action completion is left out on purpose: tasks are ticked off
 * after approval without changing what was decided.
 */
export function canonicalRecord(
  record: RecordContent & { id: string; workspaceId: string },
  approvedAt: string
) {
  const clean = (value: unknown) => String(value ?? '').replace(/\r\n?/g, '\n').normalize('NFC');
  return JSON.stringify([
    'minutes-seal-v1',
    clean(record.workspaceId),
    clean(record.id),
    clean(approvedAt),
    clean(record.title),
    clean(record.type),
    clean(record.date),
    clean(record.venue),
    clean(record.chairperson),
    clean(record.secretary),
    clean(record.attendees),
    clean(record.agenda),
    clean(record.discussion),
    clean(record.decisions),
    (record.actions || []).map((action) => [
      clean(action.id),
      clean(action.title),
      clean(action.assignee),
      [...(action.assigneeIds || [])].sort(),
      clean(action.dueDate),
    ]),
    clean(record.nextMeeting),
  ]);
}
/** The complete SHA-256 fingerprint in groups of four, as printed on the page. */
export function formatFingerprint(hex: string) {
  return hex
    .toUpperCase()
    .replace(/(.{4})(?=.)/g, '$1 ');
}
