import type { NextApiRequest, NextApiResponse } from 'next';
import WorkspaceModel from '@/models/MinutesWorkspace';
import ResolutionModel from '@/models/MinutesResolution';
import WitnessModel from '@/models/MinutesFutureWitness';
import RecordModel from '@/models/MinutesRecord';
import NoticeModel from '@/models/MinutesNotice';
import type { MinutesNotice } from '@/lib/minutes/notices';
import {
  authenticated,
  apiError,
  HttpError,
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
    if (req.method === 'PATCH') {
      // Mark updates as read: some by id, or all of them.
      const ids = Array.isArray(req.body.ids) ? req.body.ids.filter((id: unknown) => typeof id === 'string' && id.length <= 100).slice(0, 200) : [];
      if (!ids.length && req.body.all !== true) throw new HttpError(400, 'Choose updates to mark as read.');
      await NoticeModel.updateMany({ userId: user.id, readAt: null, ...(ids.length ? { id: { $in: ids } } : {}) }, { $set: { readAt: new Date() } });
      return res.json({ ok: true });
    }
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET', 'PATCH']);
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
    // Updates on records: only those whose record the person can still read, in a workspace they still belong to.
    const notices = (await NoticeModel.find({ userId: user.id, workspaceId: { $in: spaces.map((space) => space.id) } })
      .sort({ createdAt: -1 })
      .limit(40)
      .select('-_id')
      .lean()) as unknown as (Omit<MinutesNotice, 'createdAt' | 'readAt'> & { createdAt: Date; readAt: Date | null })[];
    const noticeRecords = notices.some((notice) => notice.recordId)
      ? ((await RecordModel.find({ id: { $in: notices.flatMap((notice) => (notice.recordId ? [notice.recordId] : [])) } })
          .select('id workspaceId branchId subspaceId authorId visibility approval publication -_id')
          .lean()) as unknown as MinutesRecord[])
      : [];
    const updates: MinutesNotice[] = notices.flatMap((notice) => {
      const space = byId.get(notice.workspaceId);
      const member = space?.members.find((person) => person.userId === user.id);
      const record = notice.recordId ? noticeRecords.find((entry) => entry.id === notice.recordId && entry.workspaceId === notice.workspaceId) : null;
      if (!space || !member || (notice.recordId && (!record || !canRead(record, member)))) return [];
      return [{ ...notice, workspaceName: space.name, createdAt: new Date(notice.createdAt).toISOString(), readAt: notice.readAt ? new Date(notice.readAt).toISOString() : null }];
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ notifications, futureTests, updates, unread: updates.filter((notice) => !notice.readAt).length });
  } catch (error) {
    return apiError(res, error);
  }
}
