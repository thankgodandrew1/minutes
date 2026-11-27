import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import WorkspaceModel from '@/models/MinutesWorkspace';
import RecordModel from '@/models/MinutesRecord';
import GoalModel from '@/models/MinutesGoal';
import AttachmentModel from '@/models/MinutesAttachment';
import LinkModel from '@/models/MinutesLink';
import { authenticated, apiError, HttpError, methodNotAllowed } from '@/lib/minutes/server';
import { canCreate, canRead, isHeadquarters, readableRecordsFilter } from '@/lib/minutes/permissions';
import { canReadGoal, type MinutesGoal } from '@/lib/minutes/goals';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';

type Kind = 'record' | 'action' | 'goal' | 'media';
type Link = { id: string; fromWorkspaceId: string; fromRecordId: string; targetWorkspaceId: string; targetKind: Kind;
  targetId: string; targetRecordId?: string; relation: string; note: string; creatorId: string; creatorName: string; createdAt: string };
const id = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 100 ? value : null;
const escapeRegex = (value: string) => Array.from(value).map((char) => '.^$*+?()[]{}|\\'.includes(char) ? `\\${char}` : char).join('');

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'POST', 'DELETE'].includes(req.method || '')) return methodNotAllowed(res, ['GET', 'POST', 'DELETE']);
    const spaces = await WorkspaceModel.find({ 'members.userId': user.id }).lean() as unknown as Workspace[];
    const byId = new Map(spaces.map((space) => [space.id, space]));
    const memberOf = (workspaceId: string) => byId.get(workspaceId)?.members.find((member) => member.userId === user.id);
    const readRecord = async (workspaceId: string, recordId: string) => {
      const member = memberOf(workspaceId);
      if (!member) return null;
      const record = await RecordModel.findOne({ workspaceId, id: recordId }).select('id workspaceId branchId subspaceId title authorId visibility approval publication actions -_id').lean() as unknown as MinutesRecord | null;
      return record && canRead(record, member) ? record : null;
    };
    const resolve = async (workspaceId: string, kind: Kind, targetId: string, targetRecordId?: string) => {
      const space = byId.get(workspaceId);
      const member = memberOf(workspaceId);
      if (!space || !member) return null;
      if (kind === 'goal') {
        const goal = await GoalModel.findOne({ workspaceId, id: targetId }).lean() as unknown as MinutesGoal | null;
        return goal && canReadGoal(goal, member) ? { title: goal.title, recordId: null, workspaceName: space.name } : null;
      }
      const recordId = kind === 'record' ? targetId : targetRecordId;
      if (!recordId) return null;
      const record = await readRecord(workspaceId, recordId);
      if (!record) return null;
      if (kind === 'record') return { title: record.title, recordId, workspaceName: space.name };
      if (kind === 'action') {
        const action = record.actions?.find((item) => item.id === targetId);
        return action ? { title: action.title, recordId, workspaceName: space.name } : null;
      }
      const media = await AttachmentModel.findOne({ workspaceId, recordId, id: targetId }).select('filename caption mime -_id').lean() as { filename: string; caption?: string; mime: string } | null;
      return media && /^(image|video)\//.test(media.mime) ? { title: media.caption || media.filename, recordId, workspaceName: space.name } : null;
    };
    const sourceWorkspaceId = id(req.method === 'GET' ? req.query.workspaceId : req.body.workspaceId);
    const sourceRecordId = id(req.method === 'GET' ? req.query.recordId : req.body.recordId);
    if (!sourceWorkspaceId || !sourceRecordId || !await readRecord(sourceWorkspaceId, sourceRecordId)) throw new HttpError(404, 'Record not found.');
    if (req.method === 'GET') {
      const linked = await LinkModel.find({ $or: [
        { fromWorkspaceId: sourceWorkspaceId, fromRecordId: sourceRecordId },
        { targetWorkspaceId: sourceWorkspaceId, targetKind: 'record', targetId: sourceRecordId },
      ] }).sort({ createdAt: -1 }).lean() as unknown as Link[];
      const links = (await Promise.all(linked.map(async (link) => {
        const from = await readRecord(link.fromWorkspaceId, link.fromRecordId);
        const target = await resolve(link.targetWorkspaceId, link.targetKind, link.targetId, link.targetRecordId);
        if (!from || !target) return null;
        const { creatorId, ...safeLink } = link;
        return { ...safeLink, fromTitle: from.title, targetTitle: target.title, targetRecordId: target.recordId,
          targetWorkspaceName: target.workspaceName, direction: link.fromRecordId === sourceRecordId && link.fromWorkspaceId === sourceWorkspaceId ? 'out' : 'in',
          canDelete: link.creatorId === user.id || !!memberOf(sourceWorkspaceId) && isHeadquarters(memberOf(sourceWorkspaceId)!) };
      }))).filter(Boolean);
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
      if (q.length < 2) return res.json({ links, candidates: [] });
      const pattern = new RegExp(escapeRegex(q), 'i');
      const records = (await Promise.all(spaces.map(async (space) => {
        const member = memberOf(space.id)!;
        return RecordModel.find({ $and: [readableRecordsFilter(space.id, member), { $or: [{ title: pattern }, { 'actions.title': pattern }] }] })
          .select('id workspaceId branchId subspaceId title authorId visibility approval publication actions -_id').limit(30).lean() as unknown as Promise<MinutesRecord[]>;
      }))).flat().filter((record) => canRead(record, memberOf(record.workspaceId)));
      const goals = (await GoalModel.find({ workspaceId: { $in: spaces.map((space) => space.id) }, title: pattern })
        .limit(40).lean() as unknown as MinutesGoal[]).filter((goal) => canReadGoal(goal, memberOf(goal.workspaceId)));
      const media = await AttachmentModel.find({ workspaceId: { $in: spaces.map((space) => space.id) }, mime: /^(image|video)\//,
        $or: [{ caption: pattern }, { filename: pattern }] }).select('id workspaceId recordId filename caption -_id').limit(30).lean() as unknown as { id: string; workspaceId: string; recordId: string; filename: string; caption: string }[];
      const candidates = [
        ...records.filter((record) => pattern.test(record.title) && !(record.id === sourceRecordId && record.workspaceId === sourceWorkspaceId))
          .map((record) => ({ kind: 'record', id: record.id, recordId: record.id, workspaceId: record.workspaceId, title: record.title })),
        ...records.flatMap((record) => (record.actions || []).filter((action) => pattern.test(action.title)).map((action) =>
          ({ kind: 'action', id: action.id, recordId: record.id, workspaceId: record.workspaceId, title: action.title }))),
        ...goals.map((goal) => ({ kind: 'goal', id: goal.id, recordId: null, workspaceId: goal.workspaceId, title: goal.title })),
        ...(await Promise.all(media.map(async (item) => {
          const record = await readRecord(item.workspaceId, item.recordId);
          return record ? { kind: 'media', id: item.id, recordId: item.recordId, workspaceId: item.workspaceId, title: item.caption || item.filename } : null;
        }))).filter(Boolean),
      ].slice(0, 40).map((candidate) => ({ ...candidate, workspaceName: byId.get(candidate!.workspaceId)?.name }));
      return res.json({ links, candidates });
    }
    const source = await readRecord(sourceWorkspaceId, sourceRecordId);
    const member = memberOf(sourceWorkspaceId)!;
    if (!source || !canCreate(member, source.branchId, source.subspaceId)) throw new HttpError(403, 'You cannot add links to this record.');
    if (req.method === 'DELETE') {
      const linkId = id(req.body.id);
      const link = linkId ? await LinkModel.findOne({ id: linkId, fromWorkspaceId: sourceWorkspaceId, fromRecordId: sourceRecordId }).lean() as Link | null : null;
      if (!link || (link.creatorId !== user.id && !isHeadquarters(member))) throw new HttpError(404, 'Link not found.');
      await LinkModel.deleteOne({ id: link.id });
      return res.json({ deleted: link.id });
    }
    const targetWorkspaceId = id(req.body.targetWorkspaceId);
    const targetKind = req.body.targetKind as Kind;
    const targetId = id(req.body.targetId);
    const targetRecordId = id(req.body.targetRecordId);
    const relation = req.body.relation;
    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
    if (!targetWorkspaceId || !targetId || !['record', 'action', 'goal', 'media'].includes(targetKind) ||
      !['implements', 'evidences', 'continues', 'related'].includes(relation) || note.length > 500)
      throw new HttpError(400, 'Choose a valid relationship and target.');
    if (targetKind === 'record' && targetId === sourceRecordId && targetWorkspaceId === sourceWorkspaceId)
      throw new HttpError(400, 'A record cannot link to itself.');
    const target = await resolve(targetWorkspaceId, targetKind, targetId, targetRecordId || undefined);
    if (!target) throw new HttpError(404, 'Target not found or not visible to you.');
    const created = await LinkModel.create({ id: randomUUID(), fromWorkspaceId: sourceWorkspaceId, fromRecordId: sourceRecordId,
      targetWorkspaceId, targetKind, targetId, targetRecordId: target.recordId, relation, note, creatorId: user.id,
      creatorName: user.name, createdAt: new Date().toISOString() });
    return res.status(201).json({ link: created.toObject() });
  } catch (error) { return apiError(res, error); }
}
