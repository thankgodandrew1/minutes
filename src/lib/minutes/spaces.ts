import type { Member, Visibility, Workspace } from './types';
import { branchAccess, isHeadquarters, membership } from './permissions';

export type SpaceKind = 'branch' | 'subspace';

/**
 * The part of a workspace one person may see. Headquarters (owner and headquarters or
 * group administrators) sees everything. In an organization, everyone else sees only the
 * exact branches they belong to and the people in those branches: not headquarters staff,
 * not other branches. In a group, subspaces stay hidden unless granted. Records and goals
 * are filtered separately by their own read rules.
 */
export function workspaceForMember(workspace: Workspace, userId: string): Workspace {
  const me = membership(workspace, userId);
  if (!me || isHeadquarters(me) || workspace.kind === 'personal') return workspace;
  if (workspace.kind === 'group') {
    const allowed = new Set((me.subspaceGrants || []).map((grant) => grant.subspaceId));
    return {
      ...workspace,
      subspaces: (workspace.subspaces || []).filter((space) => allowed.has(space.id)),
      members: workspace.members.map((person) => ({
        ...person,
        subspaceGrants: (person.subspaceGrants || []).filter((grant) => allowed.has(grant.subspaceId)),
      })),
    };
  }
  const allowed = new Set(
    workspace.branches.filter((branch) => branchAccess(me, branch.id)).map((branch) => branch.id)
  );
  const sharesABranch = (person: Member) =>
    !isHeadquarters(person) && Array.from(allowed).some((id) => branchAccess(person, id));
  return {
    ...workspace,
    branches: workspace.branches
      .filter((branch) => allowed.has(branch.id))
      .map((branch) => ({
        ...branch,
        parentId: branch.parentId && allowed.has(branch.parentId) ? branch.parentId : null,
      })),
    members: workspace.members
      .filter((person) => person.userId === userId || sharesABranch(person))
      .map((person) => ({
        ...person,
        branchIds: person.branchIds.filter((id) => allowed.has(id)),
        ...(person.branchGrants
          ? { branchGrants: person.branchGrants.filter((grant) => allowed.has(grant.branchId)) }
          : {}),
      })),
  };
}

export class SpaceError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Validates a two-step deletion. Records can move to headquarters/the whole group
 * or to another branch/subspace in the same workspace.
 * The server checks the typed name, so the confirmation step cannot be skipped.
 */
export function planSpaceDeletion(
  workspace: Workspace,
  kind: SpaceKind,
  id: unknown,
  moveTo: unknown,
  confirmName: unknown
) {
  const spaces = kind === 'branch' ? workspace.branches : workspace.subspaces || [];
  const space = typeof id === 'string' ? spaces.find((item) => item.id === id) : undefined;
  if (!space) throw new SpaceError(404, `That ${kind} no longer exists.`);
  if (kind === 'branch' && workspace.branches.some((branch) => branch.parentId === space.id))
    throw new SpaceError(409, `Move or delete the branches under ${space.name} first.`);
  const destination = moveTo === null || moveTo === undefined || moveTo === '' ? null : moveTo;
  if (
    destination !== null &&
    (typeof destination !== 'string' ||
      destination === space.id ||
      !spaces.some((item) => item.id === destination))
  )
    throw new SpaceError(400, 'Choose where its records should go.');
  if (typeof confirmName !== 'string' || confirmName.trim() !== space.name)
    throw new SpaceError(400, `Type “${space.name}” exactly to confirm.`);
  return { space, destination: destination as string | null };
}

/**
 * Every record from a deleted branch becomes private, whether moved to headquarters
 * or another branch. A subspace audience also becomes private when its record moves.
 */
export function relocatedVisibility(
  visibility: Visibility,
  kind: SpaceKind,
  _destination: string | null
): Visibility {
  return kind === 'branch' || visibility === 'subspace' ? 'private' : visibility;
}

/** A member's access with one deleted space removed. */
export function withoutSpace(person: Member, kind: SpaceKind, id: string): Member {
  if (kind === 'subspace')
    return person.subspaceGrants
      ? { ...person, subspaceGrants: person.subspaceGrants.filter((grant) => grant.subspaceId !== id) }
      : person;
  const branchIds = person.branchIds.filter((branchId) => branchId !== id);
  const branchGrants = person.branchGrants?.filter((grant) => grant.branchId !== id);
  // A branch role with no branch left would mean nothing: they become an ordinary member.
  const orphaned =
    ['branch_admin', 'secretary'].includes(person.role) && !branchIds.length && !branchGrants?.length;
  return {
    ...person,
    role: orphaned ? 'member' : person.role,
    branchIds,
    ...(branchGrants ? { branchGrants } : {}),
  };
}
