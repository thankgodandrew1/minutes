import type {
  Member,
  MinutesRecord,
  RecordAction,
  RecordState,
  Workspace,
} from './types';
import { hasPresetPermission } from './roles';
import { EDITABLE_APPROVALS } from './states';

/** Reviewing, approved, published and archived content is locked for every role. */
export function contentLocked(
  record: Pick<RecordState, 'approval' | 'publication'>
) {
  return (
    record.publication !== 'draft' ||
    !(EDITABLE_APPROVALS as readonly string[]).includes(record.approval)
  );
}
/** Anonymous access requires all three: approved, published and explicitly public. */
export const publicRecordCriteria = {
  approval: 'approved',
  publication: 'published',
  visibility: 'public',
  subspaceId: { $in: [null, ''] },
} as const;
/** Public pages receive record content only: no IDs, author, members, revision or history. */
export const PUBLIC_RECORD_FIELDS =
  'title type date venue chairperson secretary attendees agenda discussion decisions actions nextMeeting -_id';
/** The same lock, enforced again by the atomic database write for content saves. */
export const editableContentFilter = {
  approval: { $in: [...EDITABLE_APPROVALS] },
  publication: 'draft',
} as const;

export function isHeadquarters(member: Member) {
  return hasPresetPermission(member.role, 'workspace_oversight');
}
export function membership(workspace: Workspace, userId: string) {
  return workspace.members.find((m) => m.userId === userId);
}
export function subspaceAccess(member: Member, subspaceId: string | null | undefined) {
  return subspaceId
    ? member.subspaceGrants?.find((grant) => grant.subspaceId === subspaceId)?.access
    : undefined;
}
export function branchAccess(member: Member, branchId: string | null | undefined) {
  if (!branchId) return undefined;
  const explicit = member.branchGrants?.find((grant) => grant.branchId === branchId)?.access;
  if (explicit) return explicit;
  if (!member.branchIds.includes(branchId)) return undefined;
  return member.role === 'branch_admin' ? 'admin' : member.role === 'secretary' ? 'editor' : 'viewer';
}
export function canCreate(member: Member, branchId: string | null, subspaceId?: string | null) {
  if (subspaceId) return isHeadquarters(member) || ['editor', 'admin'].includes(subspaceAccess(member, subspaceId) || '');
  if (isHeadquarters(member)) return !branchId;
  return ['editor', 'admin'].includes(branchAccess(member, branchId) || '');
}
/** Records at headquarters level, and branch or subspace records sent there, are reviewed by headquarters. */
export function reviewedAtHeadquarters(record: Pick<MinutesRecord, 'branchId' | 'subspaceId' | 'reviewBy'>) {
  // Records from before routing existed carry no choice; they were submitted to headquarters, so they stay there.
  return (!record.branchId && !record.subspaceId) || record.reviewBy !== 'space';
}
/** An administrator of the exact branch or subspace the record belongs to. */
export function spaceAdmin(record: Pick<MinutesRecord, 'branchId' | 'subspaceId'>, member: Member) {
  return record.subspaceId
    ? subspaceAccess(member, record.subspaceId) === 'admin'
    : !!record.branchId && branchAccess(member, record.branchId) === 'admin';
}
/** Facts about the record's space that the record alone cannot tell. Worked out from the workspace, never taken from a request. */
export interface RecordContext {
  /** False when the record's branch or subspace has no administrator of its own. */
  spaceHasAdmin?: boolean;
}
/** Whether anyone outside headquarters administers the record's branch or subspace. */
export function spaceHasAdmin(workspace: Pick<Workspace, 'members'>, record: Pick<MinutesRecord, 'branchId' | 'subspaceId'>) {
  return workspace.members.some((person) => !isHeadquarters(person) && spaceAdmin(record, person));
}
/**
 * Whether headquarters runs this record's review, publishing and archiving: its own records, anything sent to it,
 * records from before routing, and records of a space with no administrator to decide. Everything else belongs to the
 * branch or subspace, and headquarters only reads it.
 */
export function headquartersDecides(record: Pick<MinutesRecord, 'branchId' | 'subspaceId' | 'reviewBy'>, context?: RecordContext) {
  return reviewedAtHeadquarters(record) || context?.spaceHasAdmin === false;
}
/** A space administrator publishing within their own branch or subspace. */
function publishesInSpace(record: MinutesRecord, member: Member) {
  return spaceAdmin(record, member) && record.visibility === (record.subspaceId ? 'subspace' : 'branch');
}
/**
 * Whether a record belongs on headquarters' own lists: headquarters business, anything sent to
 * headquarters, and what a space published to the whole workspace. A branch's internal records
 * appear only when headquarters opens that branch.
 */
export function onHeadquartersList(record: Pick<MinutesRecord, 'branchId' | 'subspaceId' | 'reviewBy' | 'publication' | 'approval' | 'visibility'>) {
  return (
    reviewedAtHeadquarters(record) ||
    (record.publication === 'published' && record.approval === 'approved' && (record.visibility === 'workspace' || record.visibility === 'public'))
  );
}
export function hasExactBranch(member: Member, branchId: string | null) {
  return !!branchAccess(member, branchId);
}
export function canRead(record: MinutesRecord, member?: Member) {
  if (record.subspaceId && !member) return false;
  if (
    record.publication === 'published' &&
    record.visibility === 'public' &&
    record.approval === 'approved' && !record.subspaceId
  )
    return true;
  if (!member) return false;
  if (isHeadquarters(member)) return true;
  if (record.subspaceId) {
    const access = subspaceAccess(member, record.subspaceId);
    if (!access) return false;
    if (record.authorId === member.userId) return true;
    if (record.visibility === 'private') return false;
    if (access === 'admin') return true;
    return record.visibility === 'subspace' && record.publication === 'published' && record.approval === 'approved';
  }
  if (
    member.userId === record.authorId &&
    hasExactBranch(member, record.branchId)
  )
    return true;
  if (record.visibility === 'private') return false;
  const inBranch = hasExactBranch(member, record.branchId);
  if (inBranch && branchAccess(member, record.branchId) === 'admin') return true;
  if (record.publication !== 'published' || record.approval !== 'approved')
    return false;
  return (
    record.visibility === 'workspace' ||
    (record.visibility === 'branch' && inBranch)
  );
}
export function canEdit(record: MinutesRecord, member: Member) {
  if (contentLocked(record) || !canRead(record, member)) return false;
  if (isHeadquarters(member)) return !record.branchId;
  if (record.subspaceId)
    return ['editor', 'admin'].includes(subspaceAccess(member, record.subspaceId) || '');
  return (
    hasPresetPermission(member.role, 'edit_any_record') ||
    (record.authorId === member.userId && canCreate(member, record.branchId)) ||
    branchAccess(member, record.branchId) === 'admin'
  );
}

export function canReadHistory(record: MinutesRecord, member: Member) {
  if (record.subspaceId)
    return canRead(record, member) && (isHeadquarters(member) || ['editor', 'admin'].includes(subspaceAccess(member, record.subspaceId) || ''));
  if (
    !canRead(record, member) ||
    !(hasPresetPermission(member.role, 'view_record_history') ||
      branchAccess(member, record.branchId) === 'admin' ||
      (branchAccess(member, record.branchId) === 'editor' && record.authorId === member.userId))
  )
    return false;
  return (
    isHeadquarters(member) ||
    (hasExactBranch(member, record.branchId) &&
      (record.authorId === member.userId ||
        (branchAccess(member, record.branchId) === 'admin' && record.visibility !== 'private')))
  );
}
export function recordForReader(
  record: MinutesRecord,
  member: Member
): MinutesRecord {
  const historyVisible = canReadHistory(record, member);
  const { lastOfflineMutationId: _internalMutation, ...visibleRecord } = record as MinutesRecord & { lastOfflineMutationId?: string };
  return {
    ...visibleRecord,
    history: historyVisible ? record.history : [],
    historyVisible,
  };
}

/** Apply the same exact-branch rules before documents leave MongoDB. */
export function readableRecordsFilter(workspaceId: string, member: Member) {
  if (isHeadquarters(member)) return { workspaceId };
  const branchIds = Array.from(new Set([...member.branchIds, ...(member.branchGrants || []).map((grant) => grant.branchId)]));
  const adminBranchIds = branchIds.filter((id) => branchAccess(member, id) === 'admin');
  const subspaceIds = (member.subspaceGrants || []).map((grant) => grant.subspaceId);
  const adminSubspaceIds = (member.subspaceGrants || []).filter((grant) => grant.access === 'admin').map((grant) => grant.subspaceId);
  return {
    workspaceId,
    $or: [
      {
        subspaceId: { $in: [null, ''] },
        publication: 'published',
        approval: 'approved',
        visibility: { $in: ['workspace', 'public'] },
      },
      { subspaceId: { $in: [null, ''] }, authorId: member.userId, branchId: { $in: branchIds } },
      { subspaceId: { $in: [null, ''] }, branchId: { $in: adminBranchIds }, visibility: { $ne: 'private' } },
      {
        subspaceId: { $in: [null, ''] },
        publication: 'published',
        approval: 'approved',
        visibility: 'branch',
        branchId: { $in: branchIds },
      },
      { subspaceId: { $in: subspaceIds }, authorId: member.userId },
      { subspaceId: { $in: adminSubspaceIds }, visibility: { $ne: 'private' } },
      { subspaceId: { $in: subspaceIds }, publication: 'published', approval: 'approved', visibility: 'subspace' },
    ],
  };
}
/**
 * Review, publishing and archiving follow the record's routing. A branch's (or subspace's) own records are approved,
 * published, unpublished and archived by that space's administrators; headquarters reads them but does not decide.
 * Headquarters decides on its own records, on what is sent to it, and in spaces that have no administrator.
 */
export function canAct(
  record: MinutesRecord,
  member: Member,
  action: RecordAction,
  context?: RecordContext
) {
  if (!canRead(record, member)) return false;
  const atHeadquarters = headquartersDecides(record, context);
  switch (action) {
    case 'save':
      return canEdit(record, member);
    case 'submit':
      return canEdit(record, member) && record.title.trim().length > 0;
    case 'approve':
    case 'request_changes':
      if (record.approval !== 'pending' || record.publication !== 'draft') return false;
      return atHeadquarters ? hasPresetPermission(member.role, 'review_record') : spaceAdmin(record, member);
    case 'publish':
      return (
        record.approval === 'approved' &&
        record.publication === 'draft' &&
        ((atHeadquarters && hasPresetPermission(member.role, 'publish_workspace')) || publishesInSpace(record, member))
      );
    case 'unpublish':
      // Taking a record down only narrows who can read it, so a space's administrators may do it whatever its audience.
      return (
        record.publication === 'published' &&
        (atHeadquarters
          ? hasPresetPermission(member.role, 'publish_workspace') || publishesInSpace(record, member)
          : spaceAdmin(record, member))
      );
    case 'archive':
      return (
        record.publication !== 'archived' &&
        (atHeadquarters ? hasPresetPermission(member.role, 'archive_record') : spaceAdmin(record, member))
      );
    case 'set_visibility':
      return (
        record.publication !== 'archived' &&
        ((isHeadquarters(member) && atHeadquarters) ||
          (branchAccess(member, record.branchId) === 'admin' &&
            hasExactBranch(member, record.branchId)) ||
          canEdit(record, member))
      );
  }
}
export function canSetVisibility(
  record: MinutesRecord,
  member: Member,
  visibility: MinutesRecord['visibility'],
  context?: RecordContext
) {
  if (
    !canAct(record, member, 'set_visibility', context) ||
    (visibility === 'branch' && !record.branchId)
  )
    return false;
  if (isHeadquarters(member)) {
    if (headquartersDecides(record, context)) return true;
    // A space's own record: headquarters only sets the audience of a draft it may edit, and only within that space.
    return (
      canEdit(record, member) &&
      (record.subspaceId ? ['private', 'subspace'] : ['private', 'branch']).includes(visibility) &&
      (visibility !== 'private' || record.authorId === member.userId)
    );
  }
  if (record.subspaceId)
    return ['private', 'subspace'].includes(visibility) &&
      (visibility === 'subspace' || record.authorId === member.userId) &&
      ['editor', 'admin'].includes(subspaceAccess(member, record.subspaceId) || '');
  if (
    !hasExactBranch(member, record.branchId) ||
    !['private', 'branch'].includes(visibility)
  )
    return false;
  return visibility === 'branch' || record.authorId === member.userId;
}
