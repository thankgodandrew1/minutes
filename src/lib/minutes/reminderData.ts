import WorkspaceModel from '@/models/MinutesWorkspace';
import RecordModel from '@/models/MinutesRecord';
import ProgressModel from '@/models/MinutesTaskProgress';
import ResolutionModel from '@/models/MinutesResolution';
import BridgeModel from '@/models/MinutesTimeBridge';
import GoalModel from '@/models/MinutesGoal';
import { canRead, membership } from './permissions';
import { canReadGoal, type MinutesGoal } from './goals';
import { canReadResolution, resolutionView, settle, type MinutesResolution } from './resolutions';
import { workspaceForMember } from './spaces';
import type { Bridge, ReminderSource } from './reminders';
import type { MinutesRecord, Workspace } from './types';

/** Today in Lagos, YYYY-MM-DD. */
export const lagosToday = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });

/**
 * Loads what reminders and digests need, once, then builds each person's view with the same
 * permission checks as the app. Only the last few history events are read (for approval dates).
 */
export async function reminderSources(now: Date, onlyUserIds?: string[]) {
  const today = lagosToday(now);
  const workspaces = (await WorkspaceModel.find(onlyUserIds ? { 'members.userId': { $in: onlyUserIds } } : {}).lean()) as unknown as Workspace[];
  const ids = workspaces.map((space) => space.id);
  const [records, progress, votes, bridges, goals] = await Promise.all([
    RecordModel.find({ workspaceId: { $in: ids }, publication: { $ne: 'archived' } })
      .select({ history: { $slice: -6 } })
      .lean() as unknown as Promise<MinutesRecord[]>,
    ProgressModel.find({ workspaceId: { $in: ids } }).select('recordId actionId userId done -_id').lean() as unknown as Promise<
      { recordId: string; actionId: string; userId: string; done: boolean }[]
    >,
    ResolutionModel.find({ workspaceId: { $in: ids }, status: 'open' }).lean() as unknown as Promise<MinutesResolution[]>,
    BridgeModel.find({ workspaceId: { $in: ids }, reviewAt: { $lte: today } })
      .select('id workspaceId sourceRecordId kind heading reviewAt createdById status -_id')
      .lean() as unknown as Promise<Bridge[]>,
    GoalModel.find({ workspaceId: { $in: ids }, status: 'active' }).lean() as unknown as Promise<MinutesGoal[]>,
  ]);
  const people = new Map<string, { name: string; email: string }>();
  for (const space of workspaces)
    for (const person of space.members)
      if ((!onlyUserIds || onlyUserIds.includes(person.userId)) && !people.has(person.userId))
        people.set(person.userId, { name: person.name || 'there', email: person.email });
  return Array.from(people.entries()).map(([userId, person]) => {
    const spaces = workspaces.flatMap((workspace) => {
      const member = membership(workspace, userId);
      return member ? [{ workspace, member }] : [];
    });
    const readable = records.filter((record) => {
      const entry = spaces.find(({ workspace }) => workspace.id === record.workspaceId);
      return !!entry && canRead(record, entry.member);
    });
    const views = votes.flatMap((vote) => {
      const entry = spaces.find(({ workspace }) => workspace.id === vote.workspaceId);
      if (!entry || !canReadResolution(vote, entry.member)) return [];
      const current = { ...vote, ...(settle(vote, entry.workspace, now) || {}) };
      return [resolutionView(current, entry.workspace, userId, workspaceForMember(entry.workspace, userId).members)];
    });
    const source: ReminderSource = {
      userId,
      today,
      now,
      spaces,
      records: readable,
      progress: progress.filter((entry) => entry.userId === userId),
      votes: views,
      bridges: bridges.filter((bridge) => spaces.some(({ workspace }) => workspace.id === bridge.workspaceId)),
      goals: goals.filter((goal) => {
        const entry = spaces.find(({ workspace }) => workspace.id === goal.workspaceId);
        return !!entry && canReadGoal(goal, entry.member);
      }),
    };
    return { userId, name: person.name, email: person.email, source };
  });
}
