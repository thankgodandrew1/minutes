import type { NextApiRequest, NextApiResponse } from 'next';
import type { PipelineStage } from 'mongoose';
import WorkspaceModel from '@/models/MinutesWorkspace';
import RecordModel from '@/models/MinutesRecord';
import ProgressModel from '@/models/MinutesTaskProgress';
import { briefingSince, DEFAULT_BRIEFING_WINDOW, isBriefingWindow, projectBriefing, type ActionBrief, type DecisionBrief } from '@/lib/minutes/briefing';
import { readableRecordsFilter } from '@/lib/minutes/permissions';
import { authenticated, apiError, HttpError, methodNotAllowed } from '@/lib/minutes/server';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';

const PAGE_SIZE = 20;
const FIELDS = { id: 1, workspaceId: 1, branchId: 1, subspaceId: 1, authorId: 1,
  title: 1, date: 1, decisions: 1, actions: 1, visibility: 1, approval: 1, publication: 1,
  correctionOfId: 1, _id: 0 } as const;

function pageNumber(value: unknown) {
  if (value === undefined) return 1;
  if (typeof value !== 'string' || !/^[1-9]\d{0,6}$/.test(value))
    throw new HttpError(400, 'Choose a valid page.');
  return Number(value);
}
function searchTerm(value: unknown) {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > 80)
    throw new HttpError(400, 'Search must be 80 characters or fewer.');
  return value.trim();
}
type Cursor = { r?: number; d: string; i: string };
function readCursor(value: unknown): Cursor | null {
  if (value === undefined) return null;
  if (typeof value !== 'string' || value.length > 500 || !/^[A-Za-z0-9_-]+$/.test(value)) throw new HttpError(400, 'Invalid pagination cursor.');
  try {
    const decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Cursor;
    if (typeof decoded.d !== 'string' || decoded.d.length > 30 || typeof decoded.i !== 'string' || !/^[A-Za-z0-9-]{1,100}$/.test(decoded.i) ||
      (decoded.r !== undefined && !Number.isFinite(decoded.r))) throw new Error('Bad cursor');
    return decoded;
  } catch { throw new HttpError(400, 'Invalid pagination cursor.'); }
}
const writeCursor = (item: MinutesRecord & { rank?: number }) => Buffer.from(JSON.stringify({ r: item.rank, d: item.date, i: item.id })).toString('base64url');

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    const query = searchTerm(req.query.q);
    const words = query.match(new RegExp('[\\p{L}\\p{N}]+', 'gu'))?.join(' ') || '';
    const decisionPage = pageNumber(req.query.decisionPage);
    const actionPage = pageNumber(req.query.actionPage);
    const decisionCursor = readCursor(req.query.decisionCursor);
    const actionCursor = readCursor(req.query.actionCursor);
    if (req.query.window !== undefined && !isBriefingWindow(req.query.window)) throw new HttpError(400, 'Choose a valid time range.');
    const since = briefingSince(isBriefingWindow(req.query.window) ? req.query.window : DEFAULT_BRIEFING_WINDOW);
    const workspaces = await WorkspaceModel.find({ 'members.userId': user.id }).lean() as unknown as Workspace[];
    if (!workspaces.length) return res.json({ decisions: [], actions: [], pagination: {
      decisions: { page: decisionPage, hasMore: false }, actions: { page: actionPage, hasMore: false } } });
    const byId = new Map(workspaces.map((workspace) => [workspace.id, workspace]));
    const access = { $or: workspaces.map((workspace) => readableRecordsFilter(
      workspace.id, workspace.members.find((member) => member.userId === user.id)!
    )) };
    const published = { approval: 'approved', publication: 'published' };
    const decisionFilter = { $and: [access, published, { decisions: { $type: 'string', $ne: '' } },
      ...(since ? [{ date: { $gte: since } }] : []),
      ...(words ? [{ $text: { $search: words } }] : query ? [{ id: '__no_search_terms__' }] : [])] };
    const actionFilter = { $and: [access, published, { 'actions.assigneeIds': user.id }] };
    if (words) await RecordModel.collection.createIndex(
      { title: 'text', decisions: 'text' },
      { name: 'minutes_decision_search_v1', weights: { title: 10, decisions: 4 }, default_language: 'none' }
    );
    const recordsPage = async (filter: object, page: number, ranked: boolean, cursor: Cursor | null) => {
      const pipeline: Record<string, unknown>[] = [{ $match: filter }];
      if (ranked) pipeline.push({ $addFields: { rank: { $meta: 'textScore' } } });
      if (cursor) {
        if (ranked && cursor.r === undefined) throw new HttpError(400, 'Search cursor does not match this query.');
        pipeline.push({ $match: ranked ? { $or: [
          { rank: { $lt: cursor.r } },
          { rank: cursor.r, date: { $lt: cursor.d } },
          { rank: cursor.r, date: cursor.d, id: { $gt: cursor.i } },
        ] } : { $or: [{ date: { $lt: cursor.d } }, { date: cursor.d, id: { $gt: cursor.i } }] } });
      }
      pipeline.push({ $sort: ranked ? { rank: -1, date: -1, id: 1 } : { date: -1, id: 1 } },
        ...(cursor ? [] : [{ $skip: (page - 1) * PAGE_SIZE }]), { $limit: PAGE_SIZE + 1 }, { $project: { ...FIELDS, rank: 1 } });
      const raw = await RecordModel.aggregate(pipeline as unknown as PipelineStage[]).exec() as (MinutesRecord & { rank?: number })[];
      const records = raw.slice(0, PAGE_SIZE);
      return { records, hasMore: raw.length > PAGE_SIZE, nextCursor: raw.length > PAGE_SIZE && records.length ? writeCursor(records[records.length - 1]) : null };
    };
    const [decisionBatch, actionBatch] = await Promise.all([
      recordsPage(decisionFilter, decisionPage, !!words, decisionCursor),
      recordsPage(actionFilter, actionPage, false, actionCursor),
    ]);
    const ids = Array.from(new Set([...decisionBatch.records, ...actionBatch.records].map((item) => item.id)));
    const [progress, corrections] = await Promise.all([
      ids.length ? ProgressModel.find({ recordId: { $in: ids } })
        .select('recordId actionId userId done -_id').lean() as unknown as { recordId: string; actionId: string; userId: string; done: boolean }[] : [],
      decisionBatch.records.length ? RecordModel.find({ $and: [access, published,
        { correctionOfId: { $in: decisionBatch.records.map((item) => item.id) } }] })
        .select('id workspaceId correctionOfId branchId subspaceId authorId approval publication visibility -_id').lean() as unknown as MinutesRecord[] : [],
    ]);
    const decisions: DecisionBrief[] = decisionBatch.records.flatMap((record) => {
      const workspace = byId.get(record.workspaceId);
      return workspace ? projectBriefing(workspace, user.id, [record], [], progress, '', corrections).decisions : [];
    });
    const actions: ActionBrief[] = actionBatch.records.flatMap((record) => {
      const workspace = byId.get(record.workspaceId);
      return workspace ? projectBriefing(workspace, user.id, [], [record], progress).actions : [];
    });
    return res.json({ decisions, actions, pagination: {
      decisions: { page: decisionPage, hasMore: decisionBatch.hasMore, nextCursor: decisionBatch.nextCursor },
      actions: { page: actionPage, hasMore: actionBatch.hasMore, nextCursor: actionBatch.nextCursor },
    } });
  } catch (error) {
    return apiError(res, error);
  }
}
