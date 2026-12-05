import { recordAudit } from '@/lib/minutes/audit';
import type { NextApiRequest, NextApiResponse } from 'next';
import { randomBytes } from 'crypto';
import WorkspaceModel from '@/models/MinutesWorkspace';
import { appOrigin, emailConfigured } from '@/lib/auth/config';
import { sendAuthEmail } from '@/lib/auth/email';
import { invitationEmail } from '@/lib/minutes/emailTemplates';
import { roleLabels } from '@/lib/minutes/roles';
import {
  authenticated,
  apiError,
  HttpError,
  methodNotAllowed,
  scopedWorkspace,
} from '@/lib/minutes/server';
import { branchAccess, isHeadquarters, subspaceAccess } from '@/lib/minutes/permissions';
import { assignableRoles } from '@/lib/minutes/roles';
import { workspaceForMember } from '@/lib/minutes/spaces';
import { stringField } from '@/lib/minutes/validation';
import type { Member, Role, Workspace } from '@/lib/minutes/types';
import {
  MembershipError,
  validateAssignment,
  validateSubspaceGrants,
  rejectCustomGrants,
} from '@/lib/minutes/members';
import {
  canManageInvitation,
  hashInvitationToken,
  INVITATION_TTL_MS,
  invitationId,
  invitationSummary,
  isInvitationToken,
  MAX_PENDING_INVITATIONS,
  pendingInvitations,
  type StoredInvitation,
} from '@/lib/minutes/invitations';

const UNAVAILABLE =
  'This invitation has expired, was used, or is for a different email.';

async function storedInvitations(workspaceId: string) {
  const document = (await WorkspaceModel.findOne({ id: workspaceId })
    .select('+invitations')
    .lean()) as unknown as { invitations?: StoredInvitation[] } | null;
  return document?.invitations || [];
}
/** Administrative writes apply only while the actor still holds the role they were authorized with. */
function whileActorHolds(workspace: Workspace, member: Member) {
  return {
    id: workspace.id,
    members: { $elemMatch: { userId: member.userId, role: member.role, branchIds: member.branchIds,
      ...(member.branchGrants ? { branchGrants: member.branchGrants } : {}),
      ...(member.subspaceGrants ? { subspaceGrants: member.subspaceGrants } : {}) } },
  };
}
/** Group members who administer at least one subspace may invite people into those subspaces. */
function administersSubspace(workspace: Workspace, actor: Member) {
  return workspace.kind === 'group' &&
    (workspace.subspaces || []).some((space) => subspaceAccess(actor, space.id) === 'admin');
}
function canAdministerInvitation(workspace: Workspace, actor: Member, target: StoredInvitation) {
  return isHeadquarters(actor)
    ? canManageInvitation(workspace.kind, actor.role, target)
    : workspace.kind === 'organization' &&
      ['member', 'secretary', 'branch_admin'].includes(target.role) &&
      target.branchIds.length > 0 && target.branchIds.every((id) => branchAccess(actor, id) === 'admin') ||
      workspace.kind === 'group' && target.role === 'member' && !!target.subspaceGrants?.length &&
      target.subspaceGrants.every((grant) => subspaceAccess(actor, grant.subspaceId) === 'admin');
}
async function managedWorkspace(id: unknown, userId: string) {
  const scoped = await scopedWorkspace(id, userId);
  if ((!isHeadquarters(scoped.member) && !administersSubspace(scoped.workspace, scoped.member) &&
    !(scoped.workspace.kind === 'organization' && scoped.workspace.branches.some((branch) => branchAccess(scoped.member, branch.id) === 'admin'))) || scoped.workspace.kind === 'personal')
    throw new HttpError(
      403,
      'You cannot manage invitations for this workspace.'
    );
  return scoped;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await authenticated(req, res);
    if (req.method === 'GET') {
      const { workspace, member } = await managedWorkspace(
        req.query.workspaceId,
        user.id
      );
      const now = new Date().toISOString();
      return res.json({
        invitations: pendingInvitations(
          await storedInvitations(workspace.id),
          now
        ).filter((invitation) => isHeadquarters(member) || canAdministerInvitation(workspace, member, invitation))
          .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))
          .map((invitation) => ({
            ...invitationSummary(invitation, workspace.kind, member.role),
            canRevoke: canAdministerInvitation(workspace, member, invitation),
          })),
      });
    }
    if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);

    if (req.body.action === 'accept') {
      if (!user.emailVerified)
        throw new HttpError(
          403,
          'Verify your sign-in email before joining a workspace.'
        );
      if (!isInvitationToken(req.body.token))
        throw new HttpError(404, UNAVAILABLE);
      const tokenHash = hashInvitationToken(req.body.token);
      const email = user.email.toLowerCase();
      const now = new Date().toISOString();
      const match = { tokenHash, email, expiresAt: { $gt: now } };
      const workspace = (await WorkspaceModel.findOne({
        invitations: { $elemMatch: match },
      })
        .select('+invitations')
        .lean()) as unknown as
        (Workspace & { invitations: StoredInvitation[] }) | null;
      if (!workspace) throw new HttpError(404, UNAVAILABLE);
      if (workspace.members.some((m) => m.userId === user.id))
        throw new HttpError(409, 'You already belong to this workspace.');
      const invitation = workspace.invitations.find(
        (i) => i.tokenHash === tokenHash
      )!;
      let assignment: { role: Role; branchIds: string[]; subspaceGrants?: StoredInvitation['subspaceGrants'] };
      try {
        assignment = validateAssignment(
          workspace,
          invitation.role,
          invitation.branchIds
        );
        const subspaceGrants = validateSubspaceGrants(workspace, invitation.subspaceGrants || []);
        if (subspaceGrants.length) assignment.subspaceGrants = subspaceGrants;
      } catch {
        throw new HttpError(
          409,
          'This invitation is no longer valid. Ask an administrator for a new one.'
        );
      }
      // One document update adds the member and consumes every invitation for this email.
      const updated = await WorkspaceModel.updateOne(
        {
          id: workspace.id,
          'members.userId': { $ne: user.id },
          invitations: { $elemMatch: match },
        },
        {
          $push: {
            members: {
              userId: user.id,
              name: user.name,
              email: user.email,
              ...assignment,
            },
          },
          $pull: { invitations: { email } },
        },
        { runValidators: true }
      );
      if (!updated.modifiedCount)
        throw new HttpError(
          409,
          'You already belong to this workspace or the invitation was used.'
        );
      await recordAudit(workspace, { id: user.id, name: user.name }, {
        action: 'invitation.accepted', summary: 'accepted an invitation and joined', targetType: 'member', targetId: user.id,
      });
      return res.json({ workspaceId: workspace.id });
    }

    const { workspace, member } = await managedWorkspace(
      req.body.workspaceId,
      user.id
    );

    if (req.body.action === 'revoke') {
      const id = stringField(req.body.invitationId, 'invitation', 64, true);
      const target = (await storedInvitations(workspace.id)).find(
        (invitation) =>
          typeof invitation?.tokenHash === 'string' &&
          invitationId(invitation.tokenHash) === id
      );
      if (!target) throw new HttpError(404, 'Invitation not found.');
      if (!canAdministerInvitation(workspace, member, target))
        throw new HttpError(403, 'Only the owner can revoke this invitation.');
      const result = await WorkspaceModel.updateOne(
        {
          ...whileActorHolds(workspace, member),
          'invitations.tokenHash': target.tokenHash,
        },
        { $pull: { invitations: { tokenHash: target.tokenHash } } }
      );
      if (!result.modifiedCount)
        throw new HttpError(409, 'Invitations changed. Reload and try again.');
      await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
        action: 'invitation.revoked', summary: `revoked the invitation for ${target.email}`, targetType: 'invitation',
        branchId: target.branchIds.length === 1 ? target.branchIds[0] : null,
        subspaceId: target.subspaceGrants?.length === 1 ? target.subspaceGrants[0].subspaceId : null,
      });
      return res.json({ revoked: id });
    }
    if (req.body.action !== undefined && req.body.action !== 'create')
      throw new HttpError(400, 'Unknown invitation action.');

    rejectCustomGrants(req.body);
    const email = stringField(
      req.body.email,
      'email address',
      254,
      true
    ).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new HttpError(400, 'Enter a valid email address.');
    const role = req.body.role as Role;
    if (!assignableRoles(workspace.kind, member.role).includes(role) &&
        !(workspace.kind === 'organization' && workspace.branches.some((branch) => branchAccess(member, branch.id) === 'admin') && ['member', 'secretary', 'branch_admin'].includes(role)) &&
        !(administersSubspace(workspace, member) && role === 'member'))
      throw new HttpError(403, 'You cannot grant this role.');
    const { branchIds } = validateAssignment(
      workspace,
      role,
      req.body.branchIds
    );
    const subspaceGrants = validateSubspaceGrants(workspace, req.body.subspaceGrants ?? []);
    if (!isHeadquarters(member)) {
      if (workspace.kind === 'organization' && (!branchIds.length || !branchIds.every((id) => branchAccess(member, id) === 'admin')))
        throw new HttpError(403, 'You can invite people only into your assigned branches.');
      if (workspace.kind === 'group' && (!subspaceGrants.length || !subspaceGrants.every((grant) => subspaceAccess(member, grant.subspaceId) === 'admin')))
        throw new HttpError(403, 'You can invite people only into subspaces you administer.');
    }
    const existing = workspace.members.find((m) => m.email.toLowerCase() === email);
    if (existing) {
      // Already in the workspace: grant the requested space directly instead of a second invitation.
      // A branch admin cannot see people outside their branches, so this is how they add them.
      const levels = { member: 'viewer', secretary: 'editor', branch_admin: 'admin' } as const;
      const level = levels[role as keyof typeof levels];
      const grantable = !isHeadquarters(existing) && existing.userId !== member.userId &&
        (workspace.kind === 'organization' ? branchIds.length > 0 && !!level : subspaceGrants.length > 0);
      if (!grantable) throw new HttpError(409, 'This person is already a member.');
      const branchGrants = workspace.kind === 'organization'
        ? [...(existing.branchGrants || []).filter((grant) => !branchIds.includes(grant.branchId)),
            ...branchIds.map((branchId) => ({ branchId, access: level! }))]
        : existing.branchGrants;
      const nextSubspaceGrants = workspace.kind === 'group'
        ? [...(existing.subspaceGrants || []).filter((grant) => !subspaceGrants.some((next) => next.subspaceId === grant.subspaceId)),
            ...subspaceGrants]
        : existing.subspaceGrants;
      const changed = await WorkspaceModel.updateOne(
        { id: workspace.id, $and: [
          { members: whileActorHolds(workspace, member).members },
          { members: { $elemMatch: { userId: existing.userId, role: existing.role, branchIds: existing.branchIds } } },
        ] },
        { $set: workspace.kind === 'organization'
          ? { 'members.$[target].branchGrants': branchGrants }
          : { 'members.$[target].subspaceGrants': nextSubspaceGrants } },
        { arrayFilters: [{ 'target.userId': existing.userId }], runValidators: true }
      );
      if (!changed.matchedCount) throw new HttpError(409, 'Membership changed. Reload and try again.');
      const after = { ...existing, ...(branchGrants ? { branchGrants } : {}), ...(nextSubspaceGrants ? { subspaceGrants: nextSubspaceGrants } : {}) };
      const visible = workspaceForMember(
        { ...workspace, members: workspace.members.map((person) => (person.userId === existing.userId ? after : person)) },
        member.userId
      ).members.find((person) => person.userId === existing.userId);
      await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
        action: 'member.access_changed', summary: `gave ${existing.name} access to ${(subspaceGrants[0]?.subspaceId ? workspace.subspaces?.find((space) => space.id === subspaceGrants[0]?.subspaceId)?.name : branchIds[0] ? workspace.branches.find((item) => item.id === branchIds[0])?.name : null) || 'another space'}`, targetType: 'member', targetId: existing.userId,
        branchId: branchIds.length === 1 ? branchIds[0] : null, subspaceId: subspaceGrants.length === 1 ? subspaceGrants[0].subspaceId : null,
      });
      return res.json({ added: true, member: visible || null });
    }
    const now = new Date();
    const nowIso = now.toISOString();
    const pending = pendingInvitations(
      await storedInvitations(workspace.id),
      nowIso
    );
    const previous = pending.filter((invitation) => invitation.email === email);
    if (
      previous.some(
        (invitation) =>
          !canAdministerInvitation(workspace, member, invitation)
      )
    )
      throw new HttpError(
        409,
        'The owner has already invited this person. Ask the owner to revoke that invitation first.'
      );
    if (pending.length - previous.length >= MAX_PENDING_INVITATIONS)
      throw new HttpError(
        429,
        'This workspace has too many pending invitations. Revoke unused invitations or wait for them to expire.'
      );
    const token = randomBytes(32).toString('hex');
    const invitation: StoredInvitation = {
      tokenHash: hashInvitationToken(token),
      email,
      role,
      branchIds,
      ...(subspaceGrants.length ? { subspaceGrants } : {}),
      expiresAt: new Date(now.getTime() + INVITATION_TTL_MS).toISOString(),
      createdAt: nowIso,
      invitedBy: user.id,
    };
    // Reissuing replaces this person's earlier link; expired invitations are pruned.
    const actorFilter = whileActorHolds(workspace, member);
    const pruned = await WorkspaceModel.updateOne(actorFilter, {
      $pull: {
        invitations: { $or: [{ email }, { expiresAt: { $lte: nowIso } }] },
      },
    });
    if (!pruned.matchedCount)
      throw new HttpError(
        409,
        'Your workspace access changed. Reload and try again.'
      );
    const added = await WorkspaceModel.updateOne(actorFilter, {
      $push: { invitations: invitation },
    });
    if (!added.matchedCount)
      throw new HttpError(
        409,
        'Your workspace access changed. Reload and try again.'
      );
    const url = `${appOrigin()}/invite/${token}`;
    await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
      action: 'invitation.created', summary: `invited ${email} as ${role.replace('_', ' ')}`, targetType: 'invitation',
      branchId: branchIds.length === 1 ? branchIds[0] : null, subspaceId: subspaceGrants.length === 1 ? subspaceGrants[0].subspaceId : null,
    });
    // The invitee gets the link by email when email is configured; the inviter can still copy it.
    let emailed = false;
    if (emailConfigured()) {
      const places = [
        ...branchIds.map((id) => workspace.branches.find((branch) => branch.id === id)?.name).filter(Boolean),
        ...subspaceGrants.map((grant) => workspace.subspaces?.find((space) => space.id === grant.subspaceId)?.name).filter(Boolean),
      ] as string[];
      const roleLabel = workspace.kind === 'group' && role === 'head_admin' ? 'Group administrator' : roleLabels[role as Role];
      emailed = await sendAuthEmail({
        to: email,
        ...invitationEmail({ inviterName: member.name || user.name, workspaceName: workspace.name, roleLabel: roleLabel.toLowerCase(), places, url, expiresAt: invitation.expiresAt }),
      }).then(
        () => true,
        () => false
      );
    }
    return res.status(201).json({
      url,
      emailed,
      expiresAt: invitation.expiresAt,
      invitation: { ...invitationSummary(invitation, workspace.kind, member.role), canRevoke: true },
    });
  } catch (error) {
    if (error instanceof MembershipError)
      return res.status(400).json({ error: error.message });
    return apiError(res, error);
  }
}
