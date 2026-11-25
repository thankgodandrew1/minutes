import type { Member, Role, Workspace } from './types';
import { ROLE_IDS, hasPresetPermission } from './roles';
export class MembershipError extends Error {}
export function validateSubspaceGrants(workspace: Workspace, value: unknown) {
  if (!Array.isArray(value) || value.length > 100) throw new MembershipError('Select valid subspace access.');
  if (workspace.kind !== 'group' && value.length) throw new MembershipError('Only groups have subspaces.');
  const seen = new Set<string>();
  return value.map((grant) => {
    if (!grant || typeof grant !== 'object' ||
      !workspace.subspaces?.some((space) => space.id === grant.subspaceId) ||
      !['viewer', 'editor', 'admin'].includes(grant.access) || seen.has(grant.subspaceId))
      throw new MembershipError('Select valid subspace access.');
    seen.add(grant.subspaceId);
    return { subspaceId: grant.subspaceId as string, access: grant.access as 'viewer' | 'editor' | 'admin' };
  });
}
export function rejectCustomGrants(input: Record<string, unknown>) {
  if (
    ['permissions', 'grants', 'customRole', 'roleDefinition'].some((key) =>
      Object.prototype.hasOwnProperty.call(input, key)
    )
  )
    throw new MembershipError(
      'This pilot supports fixed role presets only; custom permission grants are not available.'
    );
}
export function canManageMember(
  actor: Member,
  target: Member,
  nextRole = target.role
) {
  if (target.role === 'owner' || nextRole === 'owner') return false;
  if (hasPresetPermission(actor.role, 'grant_administrator')) return true;
  return (
    hasPresetPermission(actor.role, 'manage_members') &&
    target.role !== 'head_admin' &&
    nextRole !== 'head_admin'
  );
}
export function validateAssignment(
  workspace: Workspace,
  role: unknown,
  branchIds: unknown
): { role: Role; branchIds: string[] } {
  if (
    typeof role !== 'string' ||
    !(ROLE_IDS as readonly string[]).includes(role) ||
    role === 'owner'
  )
    throw new MembershipError('Select a valid member role.');
  if (workspace.kind === 'personal')
    throw new MembershipError(
      'Personal workspaces do not have additional members.'
    );
  if (
    workspace.kind === 'group' &&
    !['head_admin', 'member'].includes(String(role))
  )
    throw new MembershipError(
      'Groups support administrators and members. Branch roles require an organization.'
    );
  const selectedBranches = branchIds === undefined && workspace.kind === 'group' ? [] : branchIds;
  if (
    !Array.isArray(selectedBranches) ||
    selectedBranches.length > 100 ||
    selectedBranches.some(
      (id) =>
        typeof id !== 'string' ||
        !workspace.branches.some((branch) => branch.id === id)
    )
  )
    throw new MembershipError('Select branches from this workspace.');
  if (['branch_admin', 'secretary'].includes(String(role)) && !selectedBranches.length)
    throw new MembershipError('Assign at least one branch to this role.');
  return {
    role: role as Role,
    branchIds: Array.from(new Set(selectedBranches as string[])),
  };
}
