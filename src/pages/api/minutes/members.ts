import { recordAudit } from '@/lib/minutes/audit';
import type { NextApiRequest, NextApiResponse } from 'next';
import WorkspaceModel from '@/models/MinutesWorkspace';
import {
  authenticated,
  apiError,
  HttpError,
  methodNotAllowed,
  scopedWorkspace,
} from '@/lib/minutes/server';
import {
  canManageMember,
  MembershipError,
  validateAssignment,
  rejectCustomGrants,
  validateSubspaceGrants,
} from '@/lib/minutes/members';
import { stringField } from '@/lib/minutes/validation';
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await authenticated(req, res);
    if (req.method !== 'PATCH') return methodNotAllowed(res, ['PATCH']);
    const { workspace, member: actor } = await scopedWorkspace(
      req.body.workspaceId,
      user.id
    );
    const userId = stringField(req.body.userId, 'member ID', 100, true);
    const target = workspace.members.find((member) => member.userId === userId);
    if (!target) throw new HttpError(404, 'Member not found.');
    if (!canManageMember(actor, target))
      throw new HttpError(403, 'You cannot manage this member.');
    rejectCustomGrants(req.body);
    const assignment = validateAssignment(
      workspace,
      req.body.role,
      req.body.branchIds
    );
    const subspaceGrants = assignment.role !== target.role ? [] : req.body.subspaceGrants === undefined
      ? target.subspaceGrants || []
      : validateSubspaceGrants(workspace, req.body.subspaceGrants);
    const branchGrants = assignment.role !== target.role ? [] : target.branchGrants || [];
    if (!canManageMember(actor, target, assignment.role))
      throw new HttpError(
        403,
        'Only the owner can grant headquarters administration.'
      );
    const result = await WorkspaceModel.updateOne(
      {
        id: workspace.id,
        $and: [
          {
            members: { $elemMatch: { userId: actor.userId, role: actor.role } },
          },
          {
            members: {
              $elemMatch: {
                userId: target.userId,
                role: target.role,
                branchIds: target.branchIds,
              },
            },
          },
        ],
      },
      {
        $set: {
          'members.$[target].role': assignment.role,
          'members.$[target].branchIds': assignment.branchIds,
          'members.$[target].subspaceGrants': subspaceGrants,
          'members.$[target].branchGrants': branchGrants,
        },
      },
      { arrayFilters: [{ 'target.userId': userId }], runValidators: true }
    );
    if (!result.matchedCount)
      throw new HttpError(409, 'Membership changed. Reload and try again.');
    await recordAudit(workspace, { id: user.id, name: actor.name || user.name }, {
      action: 'member.access_changed',
      summary: `changed ${target.name}’s role or access (now ${assignment.role.replace('_', ' ')})`,
      targetType: 'member', targetId: target.userId,
    });
    return res.json({ member: { ...target, ...assignment, subspaceGrants, branchGrants } });
  } catch (error) {
    if (error instanceof MembershipError)
      return res.status(400).json({ error: error.message });
    return apiError(res, error);
  }
}
