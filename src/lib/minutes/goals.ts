import type { Member, Visibility } from './types';
import { branchAccess, hasExactBranch, isHeadquarters, subspaceAccess } from './permissions';
export interface MinutesGoal {
  id: string; workspaceId: string; branchId: string | null; subspaceId: string | null;
  creatorId: string; title: string; description: string; targetDate: string;
  visibility: Visibility; status: 'active' | 'paused' | 'completed';
  milestones: { id: string; title: string; assigneeIds: string[]; done: boolean }[];
  revision: number; createdAt: string; updatedAt: string;
}
export function canReadGoal(goal: MinutesGoal, member?: Member) {
  if (goal.visibility === 'public' && !goal.subspaceId) return true;
  if (!member) return false;
  if (isHeadquarters(member)) return true;
  if (goal.visibility === 'workspace') return true;
  if (goal.subspaceId) {
    const access = subspaceAccess(member, goal.subspaceId);
    return !!access && (goal.visibility === 'subspace' ||
      (goal.visibility === 'private' && goal.creatorId === member.userId));
  }
  if (goal.branchId) return hasExactBranch(member, goal.branchId) &&
    (goal.visibility === 'branch' ||
      (goal.visibility === 'private' && goal.creatorId === member.userId));
  return goal.visibility === 'private' && goal.creatorId === member.userId;
}
export function canEditGoal(goal: MinutesGoal, member: Member) {
  if (!canReadGoal(goal, member)) return false;
  if (goal.subspaceId) return isHeadquarters(member) || ['editor', 'admin'].includes(subspaceAccess(member, goal.subspaceId) || '');
  if (goal.branchId) return branchAccess(member, goal.branchId) === 'admin' ||
    (branchAccess(member, goal.branchId) === 'editor' && goal.creatorId === member.userId);
  return isHeadquarters(member);
}
