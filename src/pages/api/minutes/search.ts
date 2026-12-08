import type { NextApiRequest, NextApiResponse } from 'next';
import WorkspaceModel from '@/models/MinutesWorkspace';
import RecordModel from '@/models/MinutesRecord';
import { canRead, membership, readableRecordsFilter } from '@/lib/minutes/permissions';
import { authenticated, apiError, HttpError, methodNotAllowed } from '@/lib/minutes/server';
import { SEARCH_MAX_LENGTH, searchRecords, searchTerms, termPattern } from '@/lib/minutes/search';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';

const FIELDS = 'id workspaceId branchId subspaceId authorId title type date venue attendees agenda discussion decisions actions visibility approval publication -_id';
const CANDIDATES = 400;

/** Records matching every word, from every workspace the person belongs to, limited to what they can read. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    const query = req.query.q;
    if (typeof query !== 'string' || query.length > SEARCH_MAX_LENGTH) throw new HttpError(400, `Search must be ${SEARCH_MAX_LENGTH} characters or fewer.`);
    const terms = searchTerms(query);
    if (!terms.length) return res.json({ hits: [] });
    const workspaces = (await WorkspaceModel.find({ 'members.userId': user.id }).lean()) as unknown as Workspace[];
    if (!workspaces.length) return res.json({ hits: [] });
    // The longest word narrows the candidates in the database; every word is then checked here.
    const anchor = new RegExp(termPattern([...terms].sort((a, b) => b.length - a.length)[0]), 'i');
    const narrow = { $or: ['title', 'decisions', 'discussion', 'agenda', 'attendees', 'venue', 'actions.title', 'actions.assignee'].map((field) => ({ [field]: anchor })) };
    const access = { $or: workspaces.map((workspace) => readableRecordsFilter(workspace.id, membership(workspace, user.id)!)) };
    const candidates = (await RecordModel.find({ $and: [access, narrow] }).select(FIELDS).sort({ date: -1 }).limit(CANDIDATES).lean()) as unknown as MinutesRecord[];
    const byId = new Map(workspaces.map((workspace) => [workspace.id, workspace]));
    const readable = candidates.filter((record) => {
      const workspace = byId.get(record.workspaceId);
      const member = workspace && membership(workspace, user.id);
      return !!member && canRead(record, member);
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ hits: searchRecords(readable, query), more: candidates.length === CANDIDATES });
  } catch (error) {
    return apiError(res, error);
  }
}
