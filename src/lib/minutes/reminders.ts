import { collectCalendarEvents } from './calendar';
import { canCreate } from './permissions';
import type { ResolutionView } from './resolutions';
import type { MinutesGoal } from './goals';
import type { Member, MinutesRecord, Workspace } from './types';
import type { Digest, ReminderItem } from './emailTemplates';

/**
 * What to remind one person about today, and their weekly digest. Pure: the server and the demo
 * use the same rules. Each reminder has a stable key so the sender can skip ones already sent;
 * that also means a missed day catches up instead of losing reminders.
 */
export interface Bridge {
  id: string;
  workspaceId: string;
  sourceRecordId: string;
  kind: 'tripwire' | 'alternative' | 'letter';
  heading: string;
  reviewAt: string;
  createdById: string;
  status: string;
}
export interface ReminderSource {
  userId: string;
  /** Today in Lagos, YYYY-MM-DD. */
  today: string;
  now: Date;
  spaces: { workspace: Workspace; member: Member }[];
  /** Records this person can read, from all their workspaces. */
  records: MinutesRecord[];
  /** This person's own task progress. */
  progress: { recordId: string; actionId: string; userId: string; done: boolean }[];
  votes: ResolutionView[];
  bridges: Bridge[];
  goals?: MinutesGoal[];
}
const DAY = 86400000;
const days = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY);
const short = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

function openActions(source: ReminderSource) {
  return source.records
    .filter((record) => record.approval === 'approved' && record.publication !== 'archived')
    .flatMap((record) =>
      record.actions
        .filter((action) => action.title.trim() && action.assigneeIds?.includes(source.userId) && !action.done)
        .filter((action) => !source.progress.some((entry) => entry.recordId === record.id && entry.actionId === action.id && entry.done))
        .map((action) => ({ record, action }))
    );
}
const spaceName = (source: ReminderSource, workspaceId: string) => source.spaces.find((entry) => entry.workspace.id === workspaceId)?.workspace.name || 'Minutes';

export function collectReminders(source: ReminderSource): ReminderItem[] {
  const { today, userId } = source;
  const items: ReminderItem[] = [];
  for (const { record, action } of openActions(source)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(action.dueDate)) continue;
    const left = days(today, action.dueDate);
    const where = `“${record.title}”, ${spaceName(source, record.workspaceId)}`;
    if (left >= 0 && left <= 1)
      items.push({ key: `due:${record.id}:${action.id}:${action.dueDate}`, kind: 'due_soon', title: action.title,
        detail: `${left === 0 ? 'due today' : 'due tomorrow'}, from ${where}`, workspaceId: record.workspaceId, recordId: record.id });
    else if (left < 0) {
      // Two nudges at most: the day after it fell due, and a week later.
      const stage = -left >= 7 ? 7 : 1;
      items.push({ key: `overdue:${record.id}:${action.id}:${action.dueDate}:${stage}`, kind: 'overdue', title: action.title,
        detail: `was due ${short(action.dueDate)}, from ${where}`, workspaceId: record.workspaceId, recordId: record.id });
    }
  }
  // The next meeting of each space, from its most recent record, two days ahead.
  const latest = new Map<string, MinutesRecord>();
  for (const record of source.records) {
    if (record.type !== 'meeting' || record.publication === 'archived' || !record.nextMeeting) continue;
    const key = `${record.workspaceId}:${record.branchId || ''}:${record.subspaceId || ''}`;
    const current = latest.get(key);
    if (!current || record.date > current.date) latest.set(key, record);
  }
  for (const [key, record] of Array.from(latest.entries())) {
    const left = days(today, record.nextMeeting);
    if (left < 0 || left > 2) continue;
    items.push({ key: `meeting:${key}:${record.nextMeeting}`, kind: 'meeting', title: `Meeting ${left === 0 ? 'today' : left === 1 ? 'tomorrow' : `on ${short(record.nextMeeting)}`}`,
      detail: `${spaceName(source, record.workspaceId)}, as set in “${record.title}”`, workspaceId: record.workspaceId, recordId: record.id });
  }
  for (const vote of source.votes) {
    const left = new Date(vote.closesAt).getTime() - source.now.getTime();
    if (vote.status !== 'open' || !vote.canVote || vote.myChoice || vote.myProxy || left <= 0 || left > DAY) continue;
    items.push({ key: `vote:${vote.id}:closing`, kind: 'vote_closing', title: vote.title,
      detail: `voting closes within a day and you have not voted, ${spaceName(source, vote.workspaceId)}`, workspaceId: vote.workspaceId });
  }
  const readable = new Map(source.records.map((record) => [record.id, record]));
  for (const bridge of source.bridges) {
    const record = readable.get(bridge.sourceRecordId);
    if (!record || bridge.reviewAt > today || days(bridge.reviewAt, today) > 3) continue;
    if (bridge.kind === 'letter') {
      if (bridge.createdById === userId) continue;
      items.push({ key: `letter:${bridge.id}`, kind: 'letter', title: bridge.heading,
        detail: `a letter attached to “${record.title}” has opened`, workspaceId: record.workspaceId, recordId: record.id });
    } else if (bridge.status === 'open') {
      const member = source.spaces.find((entry) => entry.workspace.id === record.workspaceId)?.member;
      if (!member || !canCreate(member, record.branchId, record.subspaceId || null)) continue;
      items.push({ key: `review:${bridge.id}`, kind: 'review_due', title: bridge.heading,
        detail: `${bridge.kind === 'tripwire' ? 'tripwire' : 'path not taken'} on “${record.title}” is due for review`, workspaceId: record.workspaceId, recordId: record.id });
    }
  }
  return items;
}

/** The weekly summary: decisions approved in the last 7 days, open actions, votes waiting, the week ahead. */
export function buildDigest(source: ReminderSource): Digest {
  const { today } = source;
  const weekAgo = new Date(Date.parse(`${today}T12:00:00Z`) - 7 * DAY).toISOString();
  const decisions = source.records
    .filter((record) => record.approval === 'approved' && record.publication === 'published')
    .flatMap((record) => {
      const approved = [...(record.history || [])].reverse().find((event) => event.action === 'approve');
      return approved && approved.at >= weekAgo ? [{ title: record.title, workspaceName: spaceName(source, record.workspaceId), date: approved.at.slice(0, 10) }] : [];
    })
    .sort((a, b) => b.date.localeCompare(a.date));
  const actions = openActions(source)
    .map(({ record, action }) => ({
      title: action.title,
      dueDate: action.dueDate,
      overdue: !!action.dueDate && action.dueDate < today,
      workspaceName: spaceName(source, record.workspaceId),
    }))
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  const votes = source.votes
    .filter((vote) => vote.status === 'open' && vote.canVote && !vote.myChoice && !vote.myProxy)
    .map((vote) => ({ title: vote.title, closesAt: vote.closesAt, workspaceName: spaceName(source, vote.workspaceId) }));
  const upcoming = collectCalendarEvents({
    userId: source.userId,
    origin: '',
    today,
    spaces: source.spaces,
    records: source.records,
    progress: source.progress,
    resolutions: source.votes,
    goals: source.goals || [],
  })
    .filter((event) => event.category !== 'Action' && event.date >= today && days(today, event.date) <= 7)
    .map((event) => ({ title: event.title, date: event.date }));
  return { decisions, actions, votes, upcoming };
}

/** ISO week label, e.g. 2026-W49, for one digest per week. */
export function isoWeek(day: string) {
  const [year, month, date] = day.split('-').map(Number);
  const value = new Date(Date.UTC(year, month - 1, date));
  // Move to the Thursday of this week; its year is the ISO year.
  value.setUTCDate(value.getUTCDate() + 4 - (value.getUTCDay() || 7));
  const yearStart = Date.UTC(value.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((value.getTime() - yearStart) / DAY + 1) / 7);
  return `${value.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
