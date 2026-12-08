import { recordAudit } from '@/lib/minutes/audit';
import type { NextApiRequest, NextApiResponse } from 'next';
import WorkspaceModel from '@/models/MinutesWorkspace';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { branchAccess, isHeadquarters, subspaceAccess } from '@/lib/minutes/permissions';
import { stringField } from '@/lib/minutes/validation';
import { workspaceForMember } from '@/lib/minutes/spaces';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (req.method !== 'PATCH') return methodNotAllowed(res, ['PATCH']);
    const { workspace, member: actor } = await scopedWorkspace(req.body.workspaceId, user.id);
    const userId = stringField(req.body.userId, 'member', 100, true);
    const scopeId = stringField(req.body.scopeId, 'space', 100, true);
    const scope = req.body.scope;
    if (scope !== 'branch' && scope !== 'subspace') throw new HttpError(400, 'Choose a branch or subspace.');
    if (scope === 'branch' && (workspace.kind !== 'organization' || !workspace.branches.some((branch) => branch.id === scopeId)) ||
      scope === 'subspace' && (workspace.kind !== 'group' || !workspace.subspaces?.some((space) => space.id === scopeId)))
      throw new HttpError(404, 'Space not found.');
    if (!isHeadquarters(actor) && (scope === 'branch' ? branchAccess(actor, scopeId) !== 'admin' : subspaceAccess(actor, scopeId) !== 'admin'))
      throw new HttpError(403, 'Only an administrator of this space can manage access.');
    const target = workspace.members.find((person) => person.userId === userId);
    if (!target || ['owner', 'head_admin'].includes(target.role)) throw new HttpError(403, 'This member cannot be changed here.');
    const access = req.body.access;
    if (access !== null && !['viewer', 'editor', 'admin'].includes(access)) throw new HttpError(400, 'Choose valid access.');
    const branchGrants = scope === 'branch'
      ? [...(target.branchGrants || []).filter((grant) => grant.branchId !== scopeId), ...(access ? [{ branchId: scopeId, access }] : [])]
      : target.branchGrants || [];
    const subspaceGrants = scope === 'subspace'
      ? [...(target.subspaceGrants || []).filter((grant) => grant.subspaceId !== scopeId), ...(access ? [{ subspaceId: scopeId, access }] : [])]
      : target.subspaceGrants || [];
    const branchIds = scope === 'branch' && access === null ? target.branchIds.filter((id) => id !== scopeId) : target.branchIds;
    const changed = await WorkspaceModel.updateOne({ id: workspace.id,
      $and: [{ members: { $elemMatch: { userId: actor.userId, role: actor.role, branchIds: actor.branchIds,
        ...(actor.branchGrants ? { branchGrants: actor.branchGrants } : {}) } } },
        { members: { $elemMatch: { userId: target.userId, role: target.role, branchIds: target.branchIds,
          ...(target.branchGrants ? { branchGrants: target.branchGrants } : {}),
          ...(target.subspaceGrants ? { subspaceGrants: target.subspaceGrants } : {}) } } }],
    }, { $set: { 'members.$[target].branchIds': branchIds, 'members.$[target].branchGrants': branchGrants,
      'members.$[target].subspaceGrants': subspaceGrants } },
    { arrayFilters: [{ 'target.userId': userId }], runValidators: true });
    if (!changed.matchedCount) throw new HttpError(409, 'Membership changed. Reload and try again.');
    // Answer with the person as the actor may see them (a branch admin sees only shared branches).
    const updated = { ...target, branchIds, branchGrants, subspaceGrants };
    const visible = workspaceForMember(
      { ...workspace, members: workspace.members.map((person) => (person.userId === userId ? updated : person)) },
      actor.userId
    ).members.find((person) => person.userId === userId);
    await recordAudit(workspace, { id: user.id, name: actor.name || user.name }, {
      action: 'member.access_changed', summary: `changed ${target.name}’s access to spaces`, targetType: 'member', targetId: target.userId,
    });
    return res.json({ member: visible || null, userId });
  } catch (error) { return apiError(res, error); }
}
