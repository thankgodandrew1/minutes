import type { NextApiRequest, NextApiResponse } from 'next';
import WorkspaceModel from '@/models/MinutesWorkspace';
import ResolutionModel from '@/models/MinutesResolution';
import WitnessModel from '@/models/MinutesFutureWitness';
import RecordModel from '@/models/MinutesRecord';
import {
  authenticated,
  apiError,
  methodNotAllowed,
} from '@/lib/minutes/server';
import {
  canReadResolution,
  currentEligible,
  settle,
  type MinutesResolution,
} from '@/lib/minutes/resolutions';
import type { Workspace } from '@/lib/minutes/types';
import type { MinutesRecord } from '@/lib/minutes/types';
import type { FutureWitness } from '@/lib/minutes/futureWitness';
import { canCreate, canRead } from '@/lib/minutes/permissions';

/** Live notification centre: newly opened votes appear without a mail provider or delivery job. */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await authenticated(req, res);
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    const spaces = (await WorkspaceModel.find({ 'members.userId': user.id })
      .select('id name kind members branches subspaces -_id')
      .lean()) as unknown as Workspace[];
    const byId = new Map(spaces.map((space) => [space.id, space]));
    const now = new Date();
    const votes = (await ResolutionModel.find({
      workspaceId: { $in: spaces.map((space) => space.id) },
      status: 'open',
      closesAt: { $gt: now.toISOString() },
      $or: [{ eligibleIds: user.id }, { 'proxies.toId': user.id }],
    })
      .sort({ opensAt: -1 })
      .select(
        'id workspaceId branchId subspaceId title closesAt opensAt eligibleIds ballots proxies status restrictedToHeadquarters -_id'
      )
      .lean()) as unknown as MinutesResolution[];
    const notifications = votes.flatMap((vote) => {
      const space = byId.get(vote.workspaceId);
      const member = space?.members.find((person) => person.userId === user.id);
      if (
        !space ||
        !member ||
        !canReadResolution(vote, member) ||
        settle(vote, space, now)
      )
        return [];
      const eligible = currentEligible(vote, space);
      const own =
        eligible.includes(user.id) &&
        !vote.ballots.some((ballot) => ballot.userId === user.id) &&
        !(vote.proxies || []).some((grant) => grant.fromId === user.id);
      const represented = (vote.proxies || []).filter(
        (grant) =>
          grant.toId === user.id &&
          eligible.includes(grant.fromId) &&
          !vote.ballots.some((ballot) => ballot.userId === grant.fromId)
      ).length;
      if (!own && !represented) return [];
      return [
        {
          id: vote.id,
          workspaceId: space.id,
          workspaceName: space.name,
          title: vote.title,
          closesAt: vote.closesAt,
          opensAt: vote.opensAt,
          own,
          represented,
        },
      ];
    });
    const today = now.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
    const due = (await WitnessModel.find({
      workspaceId: { $in: spaces.map((space) => space.id) },
      status: 'open',
      reviewAt: { $lte: today },
    })
      .sort({ reviewAt: 1 })
      .select('id workspaceId sourceRecordId question reviewAt -_id')
      .lean()) as unknown as FutureWitness[];
    const sources = due.length
      ? ((await RecordModel.find({
          id: { $in: due.map((item) => item.sourceRecordId) },
          workspaceId: { $in: spaces.map((space) => space.id) },
        })
          .select(
            'id workspaceId branchId subspaceId authorId visibility approval publication -_id'
          )
          .lean()) as unknown as MinutesRecord[])
      : [];
    const sourceById = new Map(
      sources.map((record) => [`${record.workspaceId}:${record.id}`, record])
    );
    const futureTests = due.flatMap((item) => {
      const space = byId.get(item.workspaceId);
      const member = space?.members.find((person) => person.userId === user.id);
      const source = sourceById.get(
        `${item.workspaceId}:${item.sourceRecordId}`
      );
      return space &&
        member &&
        source &&
        canRead(source, member) &&
        canCreate(member, source.branchId, source.subspaceId)
        ? [
            {
              id: item.id,
              workspaceId: space.id,
              workspaceName: space.name,
              sourceRecordId: source.id,
              question: item.question,
              reviewAt: item.reviewAt,
            },
          ]
        : [];
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ notifications, futureTests });
  } catch (error) {
    return apiError(res, error);
  }
}
