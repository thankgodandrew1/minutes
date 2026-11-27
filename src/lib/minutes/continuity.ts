import type { ActionItem, MinutesRecord, RecordContent } from './types';

/**
 * "Matters arising": the action items a space agreed earlier and has not finished. A new meeting
 * in the same space starts by carrying them onto its agenda, so nothing silently drops.
 */
export interface OpenItem {
  recordId: string;
  recordTitle: string;
  recordDate: string;
  actionId: string;
  title: string;
  assignee: string;
  dueDate: string;
}
export interface Place {
  workspaceId: string;
  branchId: string | null;
  subspaceId: string | null;
}
const samePlace = (record: MinutesRecord, place: Place) =>
  record.workspaceId === place.workspaceId &&
  (record.branchId || null) === (place.branchId || null) &&
  (record.subspaceId || null) === (place.subspaceId || null);

/** Approved, unarchived records of one space, newest first. */
export function spaceHistory(records: MinutesRecord[], place: Place) {
  return records
    .filter((record) => samePlace(record, place) && record.approval === 'approved' && record.publication !== 'archived')
    .sort((a, b) => b.date.localeCompare(a.date));
}
export function mattersArising(
  records: MinutesRecord[],
  place: Place,
  isDone: (record: MinutesRecord, action: ActionItem) => boolean,
  limit = 12
): { previous: MinutesRecord | null; items: OpenItem[] } {
  const history = spaceHistory(records, place);
  const items = history
    .flatMap((record) =>
      record.actions
        .filter((action) => action.title.trim() && !isDone(record, action))
        .map((action) => ({
          recordId: record.id,
          recordTitle: record.title,
          recordDate: record.date,
          actionId: action.id,
          title: action.title.trim(),
          assignee: action.assignee,
          dueDate: action.dueDate,
        }))
    )
    // Items with a due date first, earliest first; then undated items from the newest records.
    .sort((a, b) => (a.dueDate && b.dueDate ? a.dueDate.localeCompare(b.dueDate) : a.dueDate ? -1 : b.dueDate ? 1 : b.recordDate.localeCompare(a.recordDate)))
    .slice(0, limit);
  return { previous: history.find((record) => record.type === 'meeting') || null, items };
}
const shortDate = (value: string) =>
  new Date(`${value}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
/** One agenda line per item, e.g. "Matters arising: Book the hall — Tunde (due 1 Dec)". */
export function agendaLines(items: OpenItem[]) {
  return items.map(
    (item) => `Matters arising: ${item.title}${item.assignee ? ` — ${item.assignee}` : ''}${item.dueDate ? ` (due ${shortDate(item.dueDate)})` : ''}`
  );
}
/** Appends lines to an agenda, skipping any already there. */
export function appendToAgenda(agenda: string, lines: string[]) {
  const existing = new Set(agenda.split('\n').map((line) => line.trim()));
  const fresh = lines.filter((line) => !existing.has(line));
  if (!fresh.length) return agenda;
  return [agenda.trimEnd(), ...fresh].filter(Boolean).join('\n');
}
/** Whether a draft holds anything worth keeping. */
export function hasWork(content: RecordContent) {
  return (
    [content.title, content.venue, content.attendees, content.agenda, content.discussion, content.decisions].some((value) => value.trim()) ||
    content.actions.some((action) => action.title.trim())
  );
}
