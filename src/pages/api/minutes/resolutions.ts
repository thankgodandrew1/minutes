import { recordAudit } from '@/lib/minutes/audit';
import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import ResolutionModel from '@/models/MinutesResolution';
import { createInSpace } from '@/lib/minutes/scopedCreation';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import {
  canPropose,
  canReadResolution,
  castVote,
  checkIn,
  closeEarly,
  delegateVote,
  eligibleVoters,
  parseResolution,
  ResolutionError,
  resolutionView,
  revokeProxy,
  settle,
  withdraw,
  type MinutesResolution,
} from '@/lib/minutes/resolutions';
import { workspaceForMember } from '@/lib/minutes/spaces';
import { emailProxyAppointed, emailVoteOpened } from '@/lib/minutes/voteNotifier';
import type { Member, Workspace } from '@/lib/minutes/types';

/** Applies a change computed from the current document; retries when someone else voted at the same moment. */
async function update(
  workspaceId: string,
  id: string,
  change: (current: MinutesResolution) => MinutesResolution | null
): Promise<MinutesResolution | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = (await ResolutionModel.findOne({ id, workspaceId }).select('-_id').lean()) as unknown as MinutesResolution | null;
    if (!current) return null;
    const next = change(current);
    if (!next) return current;
    const fields: Partial<MinutesResolution> = { ...next };
    delete fields.id;
    delete fields.workspaceId;
    const saved = (await ResolutionModel.findOneAndUpdate(
      { id, workspaceId, revision: current.revision },
      { $set: { ...fields, revision: current.revision + 1 } },
      { new: true, runValidators: true }
    ).select('-_id').lean()) as unknown as MinutesResolution | null;
    if (saved) return saved;
  }
  throw new HttpError(409, 'Many people are voting at once. Please try again.');
}
/** Closes any vote whose deadline passed or whose voters have all voted, before anyone reads it. */
async function settled(resolution: MinutesResolution, workspace: Workspace) {
  if (resolution.status !== 'open') return resolution;
  return (await update(workspace.id, resolution.id, (current) => {
    const changes = settle(current, workspace, new Date());
    return changes ? { ...current, ...changes, updatedAt: new Date().toISOString() } : null;
  })) || resolution;
}
const viewFor = (resolution: MinutesResolution, workspace: Workspace, member: Member) =>
  resolutionView(resolution, workspace, member.userId, workspaceForMember(workspace, member.userId).members);

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'POST', 'PATCH'].includes(req.method || '')) return methodNotAllowed(res, ['GET', 'POST', 'PATCH']);
    const { workspace, member } = await scopedWorkspace(req.method === 'GET' ? req.query.workspaceId : req.body.workspaceId, user.id);
    if (req.method === 'GET') {
      const all = (await ResolutionModel.find({ workspaceId: workspace.id }).sort({ createdAt: -1 }).lean()) as unknown as MinutesResolution[];
      const readable = all.filter((resolution) => canReadResolution(resolution, member));
      const current = await Promise.all(readable.map((resolution) => settled(resolution, workspace)));
      return res.json({ resolutions: current.map((resolution) => viewFor(resolution, workspace, member)) });
    }
    const now = new Date();
    if (req.method === 'POST') {
      if (workspace.kind === 'personal') throw new HttpError(400, 'Votes need more than one person. Use a group or organization workspace.');
      const branchId = req.body.branchId || null;
      const subspaceId = req.body.subspaceId || null;
      if ((branchId && subspaceId) || (branchId && workspace.kind !== 'organization') || (subspaceId && workspace.kind !== 'group'))
        throw new HttpError(400, 'Choose a valid space for this vote.');
      if (typeof branchId === 'string' && !workspace.branches.some((branch) => branch.id === branchId)) throw new HttpError(400, 'Branch not found.');
      if (typeof subspaceId === 'string' && !workspace.subspaces?.some((space) => space.id === subspaceId)) throw new HttpError(400, 'Subspace not found.');
      if (!canPropose(member, branchId, subspaceId)) throw new HttpError(403, 'You cannot put a motion to this space.');
      const fields = parseResolution(req.body, now);
      const build = (current: Workspace) => {
        const eligibleIds = eligibleVoters(current, branchId, subspaceId);
        if (eligibleIds.length < 2) throw new HttpError(400, 'A vote needs at least two people in this space.');
        const at = now.toISOString();
        return { id: randomUUID(), workspaceId: workspace.id, branchId, subspaceId, proposerId: user.id, proposerName: member.name || user.name,
          ...fields, eligibleIds, ballots: [], attendanceIds: [], proxies: [], opensAt: at, status: 'open', outcome: null, closedAt: null, closedEarlyBy: null,
          revision: 1, createdAt: at, updatedAt: at };
      };
      // Branch and subspace votes are created atomically with a check that the space still exists.
      const created = branchId || subspaceId
        ? await createInSpace(workspace.id, user.id, branchId, subspaceId, async (session, current) => {
            const [document] = await ResolutionModel.create([build(current)], { session });
            return document.toObject();
          })
        : (await ResolutionModel.create(build(workspace))).toObject();
      // Everyone who can vote hears about it by email too, unless they turned vote emails off.
      const emailed = await emailVoteOpened(created as MinutesResolution, workspace);
      await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
        action: 'vote.opened', summary: `opened the vote “${fields.title}”`, targetType: 'vote', targetId: (created as MinutesResolution).id, branchId, subspaceId,
      });
      return res.status(201).json({ resolution: viewFor(created as MinutesResolution, workspace, member), emailed });
    }
    if (typeof req.body.id !== 'string' || req.body.id.length > 100) throw new HttpError(400, 'Choose a vote.');
    const existing = (await ResolutionModel.findOne({ id: req.body.id, workspaceId: workspace.id }).lean()) as unknown as MinutesResolution | null;
    if (!existing || !canReadResolution(existing, member)) throw new HttpError(404, 'Vote not found.');
    const action = req.body.action;
    if (!['vote', 'close', 'withdraw', 'check_in', 'delegate', 'revoke_proxy'].includes(action)) throw new HttpError(400, 'Unknown vote action.');
    const saved = await update(workspace.id, existing.id, (current) => {
      // A vote that has just passed its deadline closes first; a late ballot is then refused.
      const due = settle(current, workspace, now);
      const live = due ? { ...current, ...due } : current;
      if (action === 'vote') return castVote(live, workspace, user.id, req.body.choice, now, req.body.forUserId || user.id);
      if (action === 'check_in') return checkIn(live, workspace, user.id, now);
      if (action === 'delegate') return delegateVote(live, workspace, user.id, req.body.toId, now);
      if (action === 'revoke_proxy') return revokeProxy(live, user.id, now);
      if (action === 'close') return closeEarly(live, workspace, member, now);
      return withdraw(live, member, now);
    });
    if (!saved) throw new HttpError(404, 'Vote not found.');
    if (action === 'delegate') await emailProxyAppointed(saved, workspace, user.id, req.body.toId);
    if (action === 'close' || action === 'withdraw')
      await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
        action: action === 'close' ? 'vote.closed' : 'vote.withdrawn',
        summary: action === 'close' ? `closed the vote “${saved.title}” early${saved.outcome ? ` (${saved.outcome.replace('_', ' ')})` : ''}` : `withdrew the vote “${saved.title}”`,
        targetType: 'vote', targetId: saved.id, branchId: saved.branchId, subspaceId: saved.subspaceId,
      });
    return res.json({ resolution: viewFor(saved, workspace, member) });
  } catch (error) {
    if (error instanceof ResolutionError) return res.status(error.status).json({ error: error.message });
    return apiError(res, error);
  }
}
