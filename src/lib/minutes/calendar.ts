import type { MinutesGoal } from './goals';
import type { ResolutionView } from './resolutions';
import type { Member, MinutesRecord, Workspace } from './types';

/**
 * A personal calendar (iCalendar, RFC 5545) of what Minutes asks of someone: their open actions,
 * the next meetings of their spaces, votes waiting for them and goal targets. Built from data the
 * person can already read; the server and the demo both use these functions.
 */
export interface CalendarEvent {
  uid: string;
  date: string;
  title: string;
  description: string;
  url: string;
  category: 'Action' | 'Meeting' | 'Vote' | 'Goal';
}
export interface CalendarSource {
  userId: string;
  origin: string;
  /** Today in the workspace's time zone, YYYY-MM-DD. */
  today: string;
  spaces: { workspace: Workspace; member: Member }[];
  /** Records the person can read. */
  records: MinutesRecord[];
  /** The person's own task progress. */
  progress: { recordId: string; actionId: string; userId: string; done: boolean }[];
  resolutions: ResolutionView[];
  goals: MinutesGoal[];
}
const DAY = /^\d{4}-\d{2}-\d{2}$/;
function shift(date: string, days: number) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
const lagosDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });

export function collectCalendarEvents(source: CalendarSource): CalendarEvent[] {
  const { userId, origin, today } = source;
  const from = shift(today, -30);
  const until = shift(today, 400);
  const inWindow = (date: string) => DAY.test(date) && date >= from && date <= until;
  const link = (workspaceId: string, recordId?: string) =>
    `${origin}/?workspaceId=${encodeURIComponent(workspaceId)}${recordId ? `&recordId=${encodeURIComponent(recordId)}` : ''}`;
  const spaceOf = (workspaceId: string) => source.spaces.find((entry) => entry.workspace.id === workspaceId)?.workspace;
  const placeName = (workspace: Workspace, branchId: string | null | undefined, subspaceId: string | null | undefined) =>
    subspaceId
      ? workspace.subspaces?.find((space) => space.id === subspaceId)?.name || 'Subspace'
      : branchId
        ? workspace.branches.find((branch) => branch.id === branchId)?.name || 'Branch'
        : workspace.kind === 'organization'
          ? 'Headquarters'
          : workspace.kind === 'group'
            ? 'Whole group'
            : 'Personal';
  const events: CalendarEvent[] = [];
  const live = source.records.filter((record) => record.publication !== 'archived');

  // Actions assigned to this person in approved records, until they are done.
  for (const record of live) {
    if (record.approval !== 'approved') continue;
    const workspace = spaceOf(record.workspaceId);
    if (!workspace) continue;
    for (const action of record.actions) {
      if (!action.assigneeIds?.includes(userId) || action.done || !inWindow(action.dueDate)) continue;
      if (source.progress.some((entry) => entry.recordId === record.id && entry.actionId === action.id && entry.userId === userId && entry.done))
        continue;
      events.push({
        uid: `action-${record.id}-${action.id}`,
        date: action.dueDate,
        title: `Due: ${action.title}`,
        description: `Action from “${record.title}” (${workspace.name}, ${placeName(workspace, record.branchId, record.subspaceId)}).`,
        url: link(record.workspaceId, record.id),
        category: 'Action',
      });
    }
  }
  // The next meeting of each space, as set by its most recent record.
  const latest = new Map<string, MinutesRecord>();
  for (const record of live) {
    if (record.type !== 'meeting' || !inWindow(record.nextMeeting) || record.nextMeeting < today) continue;
    const key = `${record.workspaceId}:${record.branchId || ''}:${record.subspaceId || ''}`;
    const current = latest.get(key);
    if (!current || record.date > current.date) latest.set(key, record);
  }
  for (const [key, record] of Array.from(latest.entries())) {
    const workspace = spaceOf(record.workspaceId);
    if (!workspace) continue;
    const place = placeName(workspace, record.branchId, record.subspaceId);
    events.push({
      uid: `meeting-${key.replace(/[^A-Za-z0-9-]/g, '-')}-${record.nextMeeting}`,
      date: record.nextMeeting,
      title: `Meeting: ${workspace.kind === 'personal' ? workspace.name : `${workspace.name} · ${place}`}`,
      description: `Next meeting, as set in “${record.title}”.`,
      url: link(record.workspaceId, record.id),
      category: 'Meeting',
    });
  }
  // Votes this person can still cast or change.
  for (const vote of source.resolutions) {
    const workspace = spaceOf(vote.workspaceId);
    const date = lagosDay(vote.closesAt);
    if (!workspace || vote.status !== 'open' || !vote.canVote || !inWindow(date)) continue;
    const time = new Date(vote.closesAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' });
    events.push({
      uid: `vote-${vote.id}`,
      date,
      title: `${vote.myChoice ? 'Vote closes' : 'Vote needed'}: ${vote.title}`,
      description: `Voting closes at ${time} (Lagos time). ${vote.myChoice ? `You voted ${vote.myChoice}; you can change it until then.` : 'You have not voted yet.'}`,
      url: link(vote.workspaceId),
      category: 'Vote',
    });
  }
  // Active goals the person created or has a milestone in.
  for (const goal of source.goals) {
    const workspace = spaceOf(goal.workspaceId);
    if (!workspace || goal.status !== 'active' || !inWindow(goal.targetDate)) continue;
    if (goal.creatorId !== userId && !goal.milestones.some((milestone) => milestone.assigneeIds.includes(userId))) continue;
    const open = goal.milestones.filter((milestone) => !milestone.done).length;
    events.push({
      uid: `goal-${goal.id}`,
      date: goal.targetDate,
      title: `Goal target: ${goal.title}`,
      description: `${open} of ${goal.milestones.length} milestones still open (${workspace.name}).`,
      url: link(goal.workspaceId),
      category: 'Goal',
    });
  }
  return events.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

/** Escapes TEXT values (RFC 5545 §3.3.11). */
export function escapeText(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}
/** Folds a content line at 75 octets without splitting a UTF-8 character (RFC 5545 §3.1). */
export function foldLine(line: string) {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  // Array.from walks whole code points, so surrogate pairs (emoji) are never split.
  for (const char of Array.from(line)) {
    const size = encoder.encode(char).length;
    const limit = parts.length ? 74 : 75;
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}
const compact = (date: string) => date.replaceAll('-', '');
export function buildCalendar(name: string, events: CalendarEvent[], now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Minutes//Personal calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(name)}`,
    'X-WR-TIMEZONE:Africa/Lagos',
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
  ];
  for (const event of events)
    lines.push(
      'BEGIN:VEVENT',
      `UID:${event.uid}@minutes`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(event.date)}`,
      `DTEND;VALUE=DATE:${compact(shift(event.date, 1))}`,
      `SUMMARY:${escapeText(event.title)}`,
      `DESCRIPTION:${escapeText(`${event.description}\n${event.url}`)}`,
      `URL:${event.url}`,
      `CATEGORIES:${event.category}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT'
    );
  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}
