import { recordAudit } from '@/lib/minutes/audit';
import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import WorkspaceModel from '@/models/MinutesWorkspace';
import {
  authenticated,
  apiError,
  HttpError,
  methodNotAllowed,
  scopedWorkspace,
} from '@/lib/minutes/server';
import { branchAccess, isHeadquarters } from '@/lib/minutes/permissions';
import { stringField } from '@/lib/minutes/validation';
import { BranchError, validateBranchChange } from '@/lib/minutes/branches';
import { deleteSpace } from '@/lib/minutes/spaceDeletion';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await authenticated(req, res);
    if (!['POST', 'PATCH', 'DELETE'].includes(req.method || ''))
      return methodNotAllowed(res, ['POST', 'PATCH', 'DELETE']);
    const { workspace, member } = await scopedWorkspace(
      req.body.workspaceId,
      user.id
    );
    if (workspace.kind !== 'organization')
      throw new HttpError(
        403,
        'Only organizations have branches.'
      );
    // Only headquarters deletes, in two steps: a destination for the records, then the name typed exactly.
    if (req.method === 'DELETE') {
      if (!isHeadquarters(member))
        throw new HttpError(403, 'Only headquarters can delete a branch.');
      const name = workspace.branches.find((item) => item.id === req.body.id || item.id === req.body.branchId)?.name || 'a branch';
      const outcome = await deleteSpace(workspace, user, 'branch', req.body);
      await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
        action: 'branch.deleted', summary: `deleted the branch ${name} (${outcome.moved} ${outcome.moved === 1 ? 'record' : 'records'} moved)`, targetType: 'branch', targetId: outcome.deleted,
      });
      return res.json(outcome);
    }
    const revision = workspace.branchRevision || 0;
    if (
      req.body.branchRevision !== undefined &&
      req.body.branchRevision !== revision
    )
      throw new HttpError(
        409,
        'The branch structure changed. Reload the workspace before saving.'
      );
    const id =
      req.method === 'PATCH'
        ? stringField(req.body.id, 'branch ID', 100, true)
        : randomUUID();
    if (!isHeadquarters(member) && (req.method !== 'PATCH' || branchAccess(member, id) !== 'admin'))
      throw new HttpError(403, 'Only headquarters creates branches; branch administrators may edit their assigned branch.');
    if (
      req.method === 'PATCH' &&
      !workspace.branches.some((branch) => branch.id === id)
    )
      throw new HttpError(404, 'Branch not found.');
    const parentId =
      req.body.parentId === null ||
      req.body.parentId === undefined ||
      req.body.parentId === ''
        ? null
        : stringField(req.body.parentId, 'parent branch', 100, true);
    if (!isHeadquarters(member) && workspace.branches.find((item) => item.id === id)?.parentId !== parentId)
      throw new HttpError(403, 'Only headquarters can change branch hierarchy.');
    const branch = validateBranchChange(workspace.branches, {
      id,
      name: stringField(req.body.name, 'branch name', 100, true),
      location: stringField(req.body.location, 'location', 200),
      parentId,
    });
    const branches =
      req.method === 'PATCH'
        ? workspace.branches.map((item) => (item.id === id ? branch : item))
        : [...workspace.branches, branch];
    const result = await WorkspaceModel.updateOne(
      {
        id: workspace.id,
        members: { $elemMatch: { userId: member.userId, role: member.role, branchIds: member.branchIds,
          ...(member.branchGrants ? { branchGrants: member.branchGrants } : {}) } },
        ...(revision === 0
          ? {
              $or: [
                { branchRevision: 0 },
                { branchRevision: { $exists: false } },
              ],
            }
          : { branchRevision: revision }),
      },
      { $set: { branches }, $inc: { branchRevision: 1 } },
      { runValidators: true }
    );
    if (!result.modifiedCount)
      throw new HttpError(
        409,
        'The branch structure changed. Reload and try again.'
      );
    await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
      action: req.method === 'POST' ? 'branch.created' : 'branch.changed',
      summary: req.method === 'POST' ? `created the branch ${branch.name}` : `renamed or moved the branch ${branch.name}`,
      targetType: 'branch', targetId: branch.id, branchId: branch.id,
    });
    return res
      .status(req.method === 'POST' ? 201 : 200)
      .json({ branch, branchRevision: revision + 1 });
  } catch (error) {
    if (error instanceof BranchError)
      return res.status(400).json({ error: error.message });
    return apiError(res, error);
  }
}
