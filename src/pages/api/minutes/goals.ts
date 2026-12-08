import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import GoalModel from '@/models/MinutesGoal';
import { createInSpace } from '@/lib/minutes/scopedCreation';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { branchAccess, canCreate, isHeadquarters, subspaceAccess } from '@/lib/minutes/permissions';
import { canEditGoal, canReadGoal, type MinutesGoal } from '@/lib/minutes/goals';
import { stringField } from '@/lib/minutes/validation';
import type { Visibility, Workspace } from '@/lib/minutes/types';
function parseTargetDate(value: unknown) {
  const date = stringField(value || '', 'target date', 10);
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date))
    throw new HttpError(400, 'Invalid target date.');
  return date;
}

function parseMilestones(value: unknown, workspace: Workspace, branchId: string | null, subspaceId: string | null) {
  if (!Array.isArray(value) || value.length > 50) throw new HttpError(400, 'Choose up to 50 milestones.');
  const seen = new Set<string>();
  return value.map((item) => {
    if (!item || typeof item !== 'object') throw new HttpError(400, 'Invalid milestone.');
    const id = typeof item.id === 'string' && /^[a-zA-Z0-9-]{1,100}$/.test(item.id) ? item.id : randomUUID();
    if (seen.has(id)) throw new HttpError(400, 'Duplicate milestone.'); seen.add(id);
    const title = stringField(item.title, 'milestone', 300, true);
    if (!Array.isArray(item.assigneeIds) || item.assigneeIds.length > 50) throw new HttpError(400, 'Invalid assignees.');
    const assigneeIds = Array.from(new Set(item.assigneeIds as string[]));
    for (const userId of assigneeIds) {
      const person = workspace.members.find((member) => member.userId === userId);
      if (!person || (branchId && !isHeadquarters(person) && !branchAccess(person, branchId)) ||
        (subspaceId && !isHeadquarters(person) && !subspaceAccess(person, subspaceId)))
        throw new HttpError(400, 'Assignees must belong to this goal space.');
    }
    return { id, title, assigneeIds, done: item.done === true };
  });
}
function parseVisibility(value: unknown, branchId: string | null, subspaceId: string | null, administrator: boolean): Visibility {
  const allowed = subspaceId ? ['private', 'subspace'] : branchId ? ['private', 'branch', 'workspace', 'public'] : ['private', 'workspace', 'public'];
  if (typeof value !== 'string' || !allowed.includes(value)) throw new HttpError(400, 'Invalid goal visibility.');
  if (!administrator && ['workspace', 'public'].includes(value)) throw new HttpError(403, 'Only headquarters may widen goal visibility.');
  return value as Visibility;
}
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'POST', 'PATCH'].includes(req.method || '')) return methodNotAllowed(res, ['GET', 'POST', 'PATCH']);
    const { workspace, member } = await scopedWorkspace(req.method === 'GET' ? req.query.workspaceId : req.body.workspaceId, user.id);
    if (req.method === 'GET') {
      const goals = await GoalModel.find({ workspaceId: workspace.id }).sort({ updatedAt: -1 }).lean() as unknown as MinutesGoal[];
      return res.json({ goals: goals.filter((goal) => canReadGoal(goal, member)) });
    }
    const now = new Date().toISOString();
    if (req.method === 'POST') {
      const branchId = req.body.branchId || null;
      const subspaceId = req.body.subspaceId || null;
      if (branchId && subspaceId || branchId && workspace.kind !== 'organization' || subspaceId && (workspace.kind !== 'group' || !workspace.subspaces?.some((space) => space.id === subspaceId)))
        throw new HttpError(400, 'Invalid goal space.');
      if (branchId && !workspace.branches.some((branch) => branch.id === branchId)) throw new HttpError(400, 'Branch not found.');
      if (!canCreate(member, branchId, subspaceId)) throw new HttpError(403, 'You cannot create a goal here.');
      const title = stringField(req.body.title, 'goal title', 200, true);
      const description = stringField(req.body.description || '', 'goal description', 5000);
      const targetDate = parseTargetDate(req.body.targetDate);
      const visibility = parseVisibility(req.body.visibility || (subspaceId ? 'subspace' : branchId ? 'branch' : 'private'), branchId, subspaceId, isHeadquarters(member));
      const milestones = parseMilestones(req.body.milestones || [], workspace, branchId, subspaceId);
      const document = { id: randomUUID(), workspaceId: workspace.id, branchId, subspaceId, creatorId: user.id,
        title, description, targetDate, visibility, milestones, status: 'active', revision: 1, createdAt: now, updatedAt: now };
      const goal = branchId || subspaceId
        ? await createInSpace(workspace.id, user.id, branchId, subspaceId, async (session, current) => {
            parseMilestones(req.body.milestones || [], current, branchId, subspaceId);
            const [created] = await GoalModel.create([document], { session });
            return created;
          })
        : await GoalModel.create(document);
      return res.status(201).json({ goal: goal.toObject() });
    }
    if (typeof req.body.id !== 'string' || req.body.id.length > 100 || !Number.isInteger(req.body.revision))
      throw new HttpError(400, 'Provide the goal and its revision.');
    const goal = await GoalModel.findOne({ id: req.body.id, workspaceId: workspace.id }).lean() as unknown as MinutesGoal | null;
    if (!goal || !canReadGoal(goal, member)) throw new HttpError(404, 'Goal not found.');
    if (goal.revision !== req.body.revision) throw new HttpError(409, 'Goal changed. Reload and try again.');
    let changes: Record<string, unknown> = {};
    if (req.body.action === 'progress') {
      const milestone = goal.milestones.find((item) => item.id === req.body.milestoneId);
      if (!milestone || typeof req.body.done !== 'boolean') throw new HttpError(400, 'Invalid milestone update.');
      if (!milestone.assigneeIds.includes(user.id) && !canEditGoal(goal, member)) throw new HttpError(403, 'Only an assignee or goal editor may update progress.');
      changes = { milestones: goal.milestones.map((item) => item.id === milestone.id ? { ...item, done: req.body.done } : item) };
    } else {
      if (!canEditGoal(goal, member)) throw new HttpError(403, 'You cannot edit this goal.');
      if (req.body.action === 'status') {
        if (!['active', 'paused', 'completed'].includes(req.body.status)) throw new HttpError(400, 'Invalid goal status.');
        changes = { status: req.body.status };
      } else if (req.body.action === 'visibility') {
        const visibility = parseVisibility(req.body.visibility, goal.branchId, goal.subspaceId, isHeadquarters(member));
        if (visibility === 'private' && goal.creatorId !== user.id && !isHeadquarters(member))
          throw new HttpError(403, 'Only the creator can make this goal private.');
        changes = { visibility };
      } else if (req.body.action === 'save') {
        changes = { title: stringField(req.body.title, 'goal title', 200, true), description: stringField(req.body.description || '', 'goal description', 5000),
          targetDate: parseTargetDate(req.body.targetDate),
          milestones: parseMilestones(req.body.milestones || [], workspace, goal.branchId, goal.subspaceId) };
      } else throw new HttpError(400, 'Invalid goal action.');
    }
    const updated = await GoalModel.findOneAndUpdate({ id: goal.id, workspaceId: workspace.id, revision: goal.revision },
      { $set: { ...changes, updatedAt: now }, $inc: { revision: 1 } }, { new: true, runValidators: true }).lean();
    if (!updated) throw new HttpError(409, 'Goal changed. Reload and try again.');
    return res.json({ goal: updated });
  } catch (error) { return apiError(res, error); }
}
