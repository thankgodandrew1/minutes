import { branchAccess, isHeadquarters, subspaceAccess } from './permissions';
import type { MinutesResolution } from './resolutions';
import type { Member, MinutesRecord, Workspace } from './types';

/**
 * The administrator's activity log: who approved, published, changed access or deleted what.
 * Headquarters sees the whole workspace; branch and subspace administrators see their own spaces.
 */
export type ActivityTarget = 'record' | 'member' | 'invitation' | 'branch' | 'subspace' | 'vote' | 'workspace' | 'goal';
export interface ActivityEntry {
  id: string;
  workspaceId: string;
  at: string;
  actorId: string;
  actorName: string;
  /** e.g. record.approved, member.access_changed, branch.deleted */
  action: string;
  /** Reads after the actor's name: "approved “Lagos monthly meeting”". */
  summary: string;
  targetType: ActivityTarget;
  targetId?: string | null;
  branchId?: string | null;
  subspaceId?: string | null;
}
export const ACTIVITY_FILTERS = {
  all: 'Everything',
  records: 'Records',
  people: 'People & access',
  votes: 'Votes',
  workspace: 'Spaces & workspace',
} as const;
export type ActivityFilter = keyof typeof ACTIVITY_FILTERS;
export function activityFilterOf(action: string): Exclude<ActivityFilter, 'all'> {
  if (/^(record|comment|signoff|correction|agenda)\./.test(action)) return 'records';
  if (/^(member|invitation)\./.test(action)) return 'people';
  if (action.startsWith('vote.')) return 'votes';
  return 'workspace';
}
/** Whether someone may open the activity page at all. */
export function canViewActivity(member: Member | undefined, workspace: Pick<Workspace, 'kind' | 'branches' | 'subspaces'>) {
  if (!member || workspace.kind === 'personal') return false;
  return (
    isHeadquarters(member) ||
    workspace.branches.some((branch) => branchAccess(member, branch.id) === 'admin') ||
    (workspace.subspaces || []).some((space) => subspaceAccess(member, space.id) === 'admin')
  );
}
export function canSeeEntry(entry: Pick<ActivityEntry, 'branchId' | 'subspaceId'>, member: Member) {
  if (isHeadquarters(member)) return true;
  if (entry.subspaceId) return subspaceAccess(member, entry.subspaceId) === 'admin';
  if (entry.branchId) return branchAccess(member, entry.branchId) === 'admin';
  return false;
}

const HISTORY_ACTIONS: Record<string, string> = {
  'Created draft': 'created',
  submit: 'submitted for review',
  approve: 'approved',
  request_changes: 'requested changes to',
  publish: 'published',
  unpublish: 'unpublished',
  archive: 'archived',
};
/** The demo has no server log, so its activity is read from record histories and votes. */
export function derivedActivity(workspace: Workspace, records: MinutesRecord[], votes: MinutesResolution[]): ActivityEntry[] {
  const entries: ActivityEntry[] = [];
  for (const record of records.filter((entry) => entry.workspaceId === workspace.id))
    (record.history || []).forEach((event, index) => {
      const verb = HISTORY_ACTIONS[event.action];
      if (!verb) return;
      entries.push({
        id: `${record.id}:${index}`,
        workspaceId: workspace.id,
        at: event.at,
        actorId: event.actorId || '',
        actorName: event.by,
        action: `record.${event.action === 'Created draft' ? 'created' : event.action}`,
        summary: `${verb} “${record.title}”`,
        targetType: 'record',
        targetId: record.id,
        branchId: record.branchId,
        subspaceId: record.subspaceId || null,
      });
    });
  for (const vote of votes.filter((entry) => entry.workspaceId === workspace.id)) {
    entries.push({ id: `${vote.id}:open`, workspaceId: workspace.id, at: vote.opensAt, actorId: vote.proposerId, actorName: vote.proposerName,
      action: 'vote.opened', summary: `opened the vote “${vote.title}”`, targetType: 'vote', targetId: vote.id, branchId: vote.branchId, subspaceId: vote.subspaceId });
    if (vote.status !== 'open' && vote.closedAt)
      entries.push({ id: `${vote.id}:close`, workspaceId: workspace.id, at: vote.closedAt, actorId: '', actorName: 'Minutes',
        action: vote.status === 'withdrawn' ? 'vote.withdrawn' : 'vote.closed',
        summary: vote.status === 'withdrawn' ? `withdrew the vote “${vote.title}”` : `closed the vote “${vote.title}”${vote.outcome ? ` (${vote.outcome.replace('_', ' ')})` : ''}`,
        targetType: 'vote', targetId: vote.id, branchId: vote.branchId, subspaceId: vote.subspaceId });
  }
  return entries.sort((a, b) => b.at.localeCompare(a.at));
}
