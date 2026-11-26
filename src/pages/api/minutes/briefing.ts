import type { NextApiRequest, NextApiResponse } from 'next';
import WorkspaceModel from '@/models/MinutesWorkspace';
import RecordModel from '@/models/MinutesRecord';
import ProgressModel from '@/models/MinutesTaskProgress';
import { projectBriefing, sortBriefing, type BriefingData } from '@/lib/minutes/briefing';
import { readableRecordsFilter } from '@/lib/minutes/permissions';
import { authenticated, apiError, HttpError, methodNotAllowed } from '@/lib/minutes/server';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';

const SOURCE_FIELDS = 'id workspaceId branchId subspaceId authorId title date decisions actions visibility approval publication -_id';
const PER_SPACE_LIMIT = 80;
const RESPONSE_LIMIT = 100;

function searchTerm(value: unknown) {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > 80)
    throw new HttpError(400, 'Search must be 80 characters or fewer.');
  return value.trim();
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
    const query = searchTerm(req.query.q);
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = query ? new RegExp(escaped, 'i') : null;
    const workspaces = (await WorkspaceModel.find({ 'members.userId': user.id }).lean()) as unknown as Workspace[];
    const pages = await Promise.all(workspaces.map(async (workspace) => {
      const member = workspace.members.find((person) => person.userId === user.id)!;
      const access = readableRecordsFilter(workspace.id, member);
      const published = { approval: 'approved', publication: 'published' };
      const [rawDecisions, rawActions] = await Promise.all([
        RecordModel.find({ $and: [access, published, { decisions: { $type: 'string', $ne: '' } },
          ...(pattern ? [{ $or: [{ title: pattern }, { decisions: pattern }] }] : [])] })
          .select(SOURCE_FIELDS).sort({ date: -1 }).limit(PER_SPACE_LIMIT).lean(),
        RecordModel.find({ $and: [access, published, { 'actions.assigneeIds': user.id }] })
          .select(SOURCE_FIELDS).sort({ date: -1 }).limit(PER_SPACE_LIMIT).lean(),
      ]);
      const decisionRecords = rawDecisions as unknown as MinutesRecord[];
      const actionRecords = rawActions as unknown as MinutesRecord[];
      const recordIds = Array.from(new Set([...decisionRecords, ...actionRecords].map((record) => record.id)));
      const [progress, corrections] = await Promise.all([
        recordIds.length ? ProgressModel.find({ workspaceId: workspace.id, recordId: { $in: recordIds } })
          .select('recordId actionId userId done -_id').lean() as unknown as { recordId: string; actionId: string; userId: string; done: boolean }[]
          : [],
        decisionRecords.length ? RecordModel.find({ $and: [access, published,
          { correctionOfId: { $in: decisionRecords.map((record) => record.id) } }] })
          .select(SOURCE_FIELDS + ' correctionOfId').lean() as unknown as MinutesRecord[] : [],
      ]);
      return {
        data: projectBriefing(workspace, user.id, decisionRecords, actionRecords, progress, query, corrections),
        limited: decisionRecords.length === PER_SPACE_LIMIT || actionRecords.length === PER_SPACE_LIMIT,
      };
    }));
    const combined: BriefingData = sortBriefing({
      decisions: pages.flatMap((page) => page.data.decisions),
      actions: pages.flatMap((page) => page.data.actions),
    });
    return res.json({
      decisions: combined.decisions.slice(0, RESPONSE_LIMIT),
      actions: combined.actions.slice(0, RESPONSE_LIMIT),
      limited: pages.some((page) => page.limited) ||
        combined.decisions.length > RESPONSE_LIMIT || combined.actions.length > RESPONSE_LIMIT,
    });
  } catch (error) {
    return apiError(res, error);
  }
}
