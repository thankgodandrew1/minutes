import { canViewActivity } from './activity';
import { branchAccess, isHeadquarters, subspaceAccess } from './permissions';
import type { ActionItem, Member, MinutesRecord, Workspace } from './types';

/**
 * Headquarters insights: how often each space meets, and whether what it agrees gets done.
 * Pure, so the server and the demo compute the same figures from the same rules.
 */
export type InsightProgress = { recordId: string; actionId: string; userId: string; done: boolean };
export interface SpaceInsight {
  key: string;
  name: string;
  branchId: string | null;
  subspaceId: string | null;
  /** Meetings recorded in each month of the window, oldest first. */
  months: number[];
  meetings: number;
  lastMeeting: string | null;
  /** Actions from approved records in the window whose due date has arrived. */
  due: number;
  done: number;
  overdue: number;
  /** Whole percent of due actions that are done, or null when nothing is due yet. */
  followThrough: number | null;
  /** Median days from first submission to approval, or null with no approvals. */
  approvalDays: number | null;
}
export interface MonthTrend {
  month: string;
  due: number;
  done: number;
  followThrough: number | null;
}
export interface WorkspaceInsights {
  today: string;
  /** YYYY-MM, oldest first. */
  months: string[];
  spaces: SpaceInsight[];
  /** Follow-through for actions due in each month, across the spaces shown. */
  trend: MonthTrend[];
  totals: {
    meetings: number;
    due: number;
    done: number;
    overdue: number;
    followThrough: number | null;
    approvalDays: number | null;
    /** Spaces with no meeting in the last QUIET_DAYS days. */
    quiet: number;
  };
}

export const INSIGHT_MONTHS = 6;
export const QUIET_DAYS = 60;
const DAY_MS = 86400000;

/** Who may open insights: headquarters for everything, branch and subspace administrators for their own spaces. */
export const canViewInsights = canViewActivity;

/** The calendar months ending with today's month, oldest first. */
export function monthWindow(today: string, count = INSIGHT_MONTHS) {
  const [year, month] = today.split('-').map(Number);
  return Array.from({ length: count }, (_, index) => {
    const shifted = new Date(Date.UTC(year, month - 1 - (count - 1 - index), 1));
    return shifted.toISOString().slice(0, 7);
  });
}
const median = (values: number[]) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  return Math.round(value * 10) / 10;
};
const percent = (done: number, due: number) => (due ? Math.round((done / due) * 100) : null);

/** Days from the first submission to the latest approval, from the record's own history. */
export function approvalDays(record: Pick<MinutesRecord, 'history' | 'approval'>) {
  if (record.approval !== 'approved') return null;
  const submitted = record.history.find((entry) => entry.action === 'submit');
  const approved = [...record.history].reverse().find((entry) => entry.action === 'approve');
  if (!submitted || !approved) return null;
  const days = (Date.parse(approved.at) - Date.parse(submitted.at)) / DAY_MS;
  return Number.isFinite(days) && days >= 0 ? days : null;
}

function actionDone(record: MinutesRecord, action: ActionItem, progress: InsightProgress[]) {
  return (
    !!action.done ||
    (!!action.assigneeIds?.length &&
      action.assigneeIds.every((id) => progress.some((entry) => entry.recordId === record.id && entry.actionId === action.id && entry.userId === id && entry.done)))
  );
}

/** The spaces this member oversees, in the order the workspace lists them. */
export function insightSpaces(workspace: Workspace, member: Member) {
  const hq = isHeadquarters(member);
  const spaces: Pick<SpaceInsight, 'key' | 'name' | 'branchId' | 'subspaceId'>[] = [];
  if (hq) spaces.push({ key: 'main', name: workspace.kind === 'group' ? 'Whole group' : 'Headquarters', branchId: null, subspaceId: null });
  if (workspace.kind === 'organization')
    for (const branch of workspace.branches)
      if (hq || branchAccess(member, branch.id) === 'admin') spaces.push({ key: `b:${branch.id}`, name: branch.name, branchId: branch.id, subspaceId: null });
  if (workspace.kind === 'group')
    for (const space of workspace.subspaces || [])
      if (hq || subspaceAccess(member, space.id) === 'admin') spaces.push({ key: `s:${space.id}`, name: space.name, branchId: null, subspaceId: space.id });
  return spaces;
}

export function computeInsights({
  workspace,
  member,
  records,
  progress,
  today,
}: {
  workspace: Workspace;
  member: Member;
  /** Records the member can read; anything outside their spaces is ignored. */
  records: MinutesRecord[];
  progress: InsightProgress[];
  /** YYYY-MM-DD in the workspace's day (Lagos). */
  today: string;
}): WorkspaceInsights {
  const months = monthWindow(today);
  const from = `${months[0]}-01`;
  const quietSince = new Date(Date.parse(`${today}T12:00:00Z`) - QUIET_DAYS * DAY_MS).toISOString().slice(0, 10);
  // A correction re-states an earlier meeting, so it is not counted as another one.
  const relevant = records.filter((record) => record.workspaceId === workspace.id && !record.correctionOfId);
  const trend = new Map(months.map((month) => [month, { due: 0, done: 0 }]));
  const allApprovalDays: number[] = [];
  const spaces = insightSpaces(workspace, member).map((space): SpaceInsight => {
    const own = relevant.filter((record) => (record.branchId || null) === space.branchId && (record.subspaceId || null) === space.subspaceId);
    const meetings = own.filter((record) => record.type !== 'event' && record.date <= today);
    const counts = months.map((month) => meetings.filter((record) => record.date.startsWith(month)).length);
    let due = 0;
    let done = 0;
    for (const record of own)
      if (record.approval === 'approved' && record.publication !== 'archived' && record.date >= from)
        for (const action of record.actions)
          if (action.title.trim() && action.dueDate && action.dueDate <= today) {
            const finished = actionDone(record, action, progress);
            due += 1;
            if (finished) done += 1;
            const bucket = trend.get(action.dueDate.slice(0, 7));
            if (bucket) {
              bucket.due += 1;
              if (finished) bucket.done += 1;
            }
          }
    const days = own.filter((record) => record.date >= from).map(approvalDays).filter((value): value is number => value !== null);
    allApprovalDays.push(...days);
    const last = meetings.reduce<string | null>((latest, record) => (!latest || record.date > latest ? record.date : latest), null);
    return {
      ...space,
      months: counts,
      meetings: counts.reduce((sum, value) => sum + value, 0),
      lastMeeting: last,
      due,
      done,
      overdue: due - done,
      followThrough: percent(done, due),
      approvalDays: median(days),
    };
  });
  const sum = (pick: (space: SpaceInsight) => number) => spaces.reduce((total, space) => total + pick(space), 0);
  const due = sum((space) => space.due);
  const done = sum((space) => space.done);
  return {
    today,
    months,
    spaces,
    trend: months.map((month) => {
      const bucket = trend.get(month) || { due: 0, done: 0 };
      return { month, ...bucket, followThrough: percent(bucket.done, bucket.due) };
    }),
    totals: {
      meetings: sum((space) => space.meetings),
      due,
      done,
      overdue: due - done,
      followThrough: percent(done, due),
      approvalDays: median(allApprovalDays),
      quiet: spaces.filter((space) => !space.lastMeeting || space.lastMeeting < quietSince).length,
    },
  };
}

/** "Dec 2026" for a YYYY-MM month. */
export const monthLabel = (month: string, withYear = false) =>
  new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });
