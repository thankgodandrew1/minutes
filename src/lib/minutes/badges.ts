/**
 * Badges on people's pictures: a mark for what they do in the workspace, a dot when they have been
 * active lately, and recognition they earn by keeping good records. Everything is worked out from the
 * records and goals the viewer can already see, so a badge never reveals a record someone cannot open.
 */
import type { MinutesGoal } from './goals';
import type { MinutesRecord, Role } from './types';

/** The one mark in the corner of a person's picture. Every member has signed in with a confirmed email. */
export type PersonMark = 'owner' | 'head_admin' | 'branch_admin' | 'secretary' | 'verified';
export const personMark = (role: Role): PersonMark => (role === 'member' ? 'verified' : role);

export const ACTIVE_DAYS = 7;
const DAY = 86400000;

/** When this person last wrote, changed, reviewed or published a record, or null if never. */
export function lastActivity(userId: string, records: MinutesRecord[]): string | null {
  let latest: string | null = null;
  const consider = (at: string | undefined) => {
    if (at && (!latest || at > latest)) latest = at;
  };
  for (const record of records) {
    if (record.authorId === userId) consider(record.createdAt);
    for (const event of record.history) if (event.actorId === userId) consider(event.at);
  }
  return latest;
}
export const activeRecently = (last: string | null, now = Date.now(), days = ACTIVE_DAYS) =>
  !!last && now - Date.parse(last) <= days * DAY;

export type RecognitionId = 'first-record' | 'scribe' | 'follow-through' | 'reviewer' | 'rhythm' | 'milestones';
export interface Recognition {
  id: RecognitionId;
  label: string;
  /** What earns it, written for the person reading their own profile. */
  description: string;
  goal: number;
  count: number;
  earned: boolean;
}
export const RECOGNITIONS: { id: RecognitionId; label: string; description: string; goal: number }[] = [
  { id: 'first-record', label: 'First record', description: 'Wrote a first record', goal: 1 },
  { id: 'scribe', label: 'Faithful scribe', description: 'Wrote 10 records', goal: 10 },
  { id: 'follow-through', label: 'Follows through', description: 'Finished 5 actions by their due date', goal: 5 },
  { id: 'reviewer', label: 'Careful reviewer', description: 'Approved 5 records', goal: 5 },
  { id: 'rhythm', label: 'Steady rhythm', description: 'Recorded a meeting three months in a row', goal: 3 },
  { id: 'milestones', label: 'Goal getter', description: 'Completed 3 goal milestones', goal: 3 },
];

/** Actions assigned to this person and finished on time. Without a dated history, a done action counts. */
function actionsOnTime(userId: string, records: MinutesRecord[]) {
  let count = 0;
  for (const record of records) {
    for (const action of record.actions) {
      if (!action.done || !action.assigneeIds?.includes(userId)) continue;
      const finished = record.history.find((version) =>
        version.content?.actions?.some((entry) => entry.id === action.id && entry.done)
      );
      if (!finished || !action.dueDate || finished.at.slice(0, 10) <= action.dueDate) count += 1;
    }
  }
  return count;
}

/** The longest run of consecutive months in which this person recorded a meeting. */
function longestMonthRun(userId: string, records: MinutesRecord[]) {
  const months = records
    .filter((record) => record.authorId === userId && record.type === 'meeting' && /^\d{4}-\d{2}/.test(record.date))
    .map((record) => Number(record.date.slice(0, 4)) * 12 + Number(record.date.slice(5, 7)) - 1)
    .sort((a, b) => a - b)
    .filter((month, index, all) => index === 0 || month !== all[index - 1]);
  let best = 0;
  let run = 0;
  months.forEach((month, index) => {
    run = index > 0 && month === months[index - 1] + 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

export function recognitionsFor(userId: string, records: MinutesRecord[], goals: MinutesGoal[] = []): Recognition[] {
  const written = records.filter((record) => record.authorId === userId).length;
  const counts: Record<RecognitionId, number> = {
    'first-record': written,
    scribe: written,
    'follow-through': actionsOnTime(userId, records),
    reviewer: records.filter((record) => record.history.some((event) => event.action === 'approve' && event.actorId === userId)).length,
    rhythm: longestMonthRun(userId, records),
    milestones: goals.reduce((sum, goal) => sum + goal.milestones.filter((item) => item.done && item.assigneeIds.includes(userId)).length, 0),
  };
  return RECOGNITIONS.map((badge) => ({
    ...badge,
    count: Math.min(counts[badge.id], badge.goal),
    earned: counts[badge.id] >= badge.goal,
  }));
}
