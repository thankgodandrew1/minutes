import { createHash } from 'crypto';
import { assignableRoles } from './roles';
import type { Role, WorkspaceKind } from './types';

export const INVITATION_TTL_MS = 7 * 86400000;
/** Soft cap so pending invitations cannot grow the workspace document without bound. */
export const MAX_PENDING_INVITATIONS = 100;

/** Stored invitation. The raw token is never persisted; only its SHA-256 hash. */
export interface StoredInvitation {
  tokenHash: string;
  email: string;
  role: Role;
  branchIds: string[];
  /** Group invitations can grant access to specific subspaces on acceptance. */
  subspaceGrants?: SubspaceGrant[];
  expiresAt: string;
  createdAt?: string;
  invitedBy?: string;
}
export type SubspaceGrant = { subspaceId: string; access: 'viewer' | 'editor' | 'admin' };
/** What administrators may see. Never includes the token or its hash. */
export interface InvitationSummary {
  id: string;
  email: string;
  role: Role;
  branchIds: string[];
  subspaceGrants: SubspaceGrant[];
  expiresAt: string;
  createdAt: string | null;
  canRevoke: boolean;
}

export function hashInvitationToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}
/** Tokens are 32 random bytes encoded as lowercase hex. */
export function isInvitationToken(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}
/** A stable management ID derived from the hash, so legacy invitations need no migration. */
export function invitationId(tokenHash: string) {
  return createHash('sha256')
    .update(`minutes-invitation:${tokenHash}`)
    .digest('hex')
    .slice(0, 32);
}
export function pendingInvitations(
  invitations: StoredInvitation[] | undefined,
  now: string
) {
  return (invitations || []).filter(
    (invitation) =>
      typeof invitation?.tokenHash === 'string' &&
      typeof invitation.expiresAt === 'string' &&
      invitation.expiresAt > now
  );
}
/** An administrator may replace or revoke only invitations for roles they could grant. */
export function canManageInvitation(
  kind: WorkspaceKind,
  actorRole: Role,
  invitation: Pick<StoredInvitation, 'role'>
) {
  if (actorRole === 'branch_admin') return false; // Branch authority also requires exact assigned branch IDs.
  return assignableRoles(kind, actorRole).includes(invitation.role);
}
export function invitationSummary(
  invitation: StoredInvitation,
  kind: WorkspaceKind,
  actorRole: Role
): InvitationSummary {
  return {
    id: invitationId(invitation.tokenHash),
    email: invitation.email,
    role: invitation.role,
    branchIds: Array.isArray(invitation.branchIds)
      ? [...invitation.branchIds]
      : [],
    subspaceGrants: Array.isArray(invitation.subspaceGrants)
      ? invitation.subspaceGrants.map((grant) => ({ ...grant }))
      : [],
    expiresAt: invitation.expiresAt,
    createdAt: invitation.createdAt || null,
    canRevoke: canManageInvitation(kind, actorRole, invitation),
  };
}
