import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import WorkspaceModel from '@/models/MinutesWorkspace';
import RecordModel from '@/models/MinutesRecord';
import BridgeModel from '@/models/MinutesTimeBridge';
import {
  authenticated,
  apiError,
  HttpError,
  methodNotAllowed,
  scopedWorkspace,
} from '@/lib/minutes/server';
import { canCreate, canRead, isHeadquarters } from '@/lib/minutes/permissions';
import {
  bridgeResultAllowed,
  bridgeVisible,
  parseBridge,
  BridgeError,
  type TimeBridgeArtifact,
} from '@/lib/minutes/timeBridge';
import type { Member, MinutesRecord, Workspace } from '@/lib/minutes/types';

const validId = (value: unknown) =>
  typeof value === 'string' && /^[A-Za-z0-9-]{1,100}$/.test(value)
    ? value
    : null;
const keyOf = (workspaceId: string, recordId: string) =>
  `${workspaceId}:${recordId}`;
const todayInLagos = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
function safeArtifact(
  item: TimeBridgeArtifact,
  source: MinutesRecord,
  space: Workspace,
  member: Member,
  evidence: MinutesRecord | null,
  userId: string
) {
  const { createdById: _creator, resolvedById: _resolver, ...safe } = item;
  const evidenceVisible = evidence && canRead(evidence, member);
  return {
    ...safe,
    resolutionNote:
      item.evidenceRecordId && !evidenceVisible ? '' : item.resolutionNote,
    sourceTitle: source.title,
    workspaceName: space.name,
    isAuthor: item.createdById === userId,
    canResolve:
      item.status === 'open' &&
      item.kind !== 'letter' &&
      canCreate(member, source.branchId, source.subspaceId),
    evidenceRecordId: evidenceVisible ? item.evidenceRecordId : null,
    evidenceTitle: evidenceVisible ? evidence!.title : null,
  };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'POST', 'PATCH'].includes(req.method || ''))
      return methodNotAllowed(res, ['GET', 'POST', 'PATCH']);
    if (req.method === 'GET') {
      const spaces = (await WorkspaceModel.find({
        'members.userId': user.id,
      }).lean()) as unknown as Workspace[];
      const byId = new Map(spaces.map((space) => [space.id, space]));
      const workspaceId =
        req.query.workspaceId === undefined
          ? null
          : validId(req.query.workspaceId);
      const sourceRecordId =
        req.query.sourceRecordId === undefined
          ? null
          : validId(req.query.sourceRecordId);
      if (
        (req.query.workspaceId !== undefined && !workspaceId) ||
        (req.query.sourceRecordId !== undefined && !sourceRecordId)
      )
        throw new HttpError(400, 'Invalid source.');
      if (workspaceId && !byId.has(workspaceId))
        throw new HttpError(404, 'Workspace not found.');
      const items = (await BridgeModel.find({
        workspaceId: workspaceId || { $in: spaces.map((space) => space.id) },
        ...(sourceRecordId ? { sourceRecordId } : {}),
      })
        .sort({ reviewAt: 1, id: 1 })
        .select('-_id')
        .lean()) as unknown as TimeBridgeArtifact[];
      const recordIds = Array.from(
        new Set(
          items.flatMap((item) => [
            item.sourceRecordId,
            ...(item.evidenceRecordId ? [item.evidenceRecordId] : []),
          ])
        )
      );
      const records = recordIds.length
        ? ((await RecordModel.find({
            id: { $in: recordIds },
            workspaceId: { $in: spaces.map((space) => space.id) },
          })
            .select(
              'id workspaceId branchId subspaceId title authorId visibility approval publication createdAt -_id'
            )
            .lean()) as unknown as MinutesRecord[])
        : [];
      const recordById = new Map(
        records.map((record) => [keyOf(record.workspaceId, record.id), record])
      );
      const today = todayInLagos();
      const visible = items.flatMap((item) => {
        const space = byId.get(item.workspaceId);
        const member = space?.members.find(
          (person) => person.userId === user.id
        );
        const source = recordById.get(
          keyOf(item.workspaceId, item.sourceRecordId)
        );
        if (
          !space ||
          !member ||
          !source ||
          !canRead(source, member) ||
          !bridgeVisible(item, user.id, today, isHeadquarters(member))
        )
          return [];
        const evidence = item.evidenceRecordId
          ? recordById.get(keyOf(item.workspaceId, item.evidenceRecordId)) ||
            null
          : null;
        return [safeArtifact(item, source, space, member, evidence, user.id)];
      });
      return res.json({ artifacts: visible });
    }
    const { workspace, member } = await scopedWorkspace(
      req.body.workspaceId,
      user.id
    );
    if (req.method === 'POST') {
      const sourceRecordId = validId(req.body.sourceRecordId);
      if (!sourceRecordId) throw new HttpError(400, 'Choose a source record.');
      const source = (await RecordModel.findOne({
        workspaceId: workspace.id,
        id: sourceRecordId,
      }).lean()) as unknown as MinutesRecord | null;
      if (!source || !canRead(source, member))
        throw new HttpError(404, 'Source record not found.');
      if (source.approval !== 'approved' || source.publication !== 'published')
        throw new HttpError(
          409,
          'Time Bridge needs an approved, published source record.'
        );
      if (!canCreate(member, source.branchId, source.subspaceId))
        throw new HttpError(403, 'You cannot add a Time Bridge item here.');
      const values = parseBridge(req.body, new Date());
      const created = await BridgeModel.create({
        id: randomUUID(),
        workspaceId: workspace.id,
        sourceRecordId,
        ...values,
        createdAt: new Date().toISOString(),
        createdById: user.id,
        createdByName: member.name || user.name,
        status: 'open',
        evidenceRecordId: null,
        resolutionNote: '',
        resolvedAt: null,
        resolvedById: null,
        resolvedByName: null,
      });
      const { _id: _mongoId, ...item } =
        created.toObject() as TimeBridgeArtifact & { _id?: unknown };
      return res.status(201).json({
        artifact: safeArtifact(item, source, workspace, member, null, user.id),
      });
    }
    const artifactId = validId(req.body.id);
    if (!artifactId) throw new HttpError(400, 'Choose a Time Bridge item.');
    const current = (await BridgeModel.findOne({
      workspaceId: workspace.id,
      id: artifactId,
    }).lean()) as unknown as TimeBridgeArtifact | null;
    if (!current) throw new HttpError(404, 'Time Bridge item not found.');
    const source = (await RecordModel.findOne({
      workspaceId: workspace.id,
      id: current.sourceRecordId,
    }).lean()) as unknown as MinutesRecord | null;
    if (!source || !canRead(source, member))
      throw new HttpError(404, 'Time Bridge item not found.');
    if (!canCreate(member, source.branchId, source.subspaceId))
      throw new HttpError(403, 'You cannot settle this item.');
    if (current.status !== 'open')
      throw new HttpError(409, 'This item has already been settled.');
    const result = req.body.result;
    if (
      typeof result !== 'string' ||
      !bridgeResultAllowed(current.kind, result)
    )
      throw new HttpError(400, 'Choose a valid result for this item.');
    const note =
      typeof req.body.resolutionNote === 'string'
        ? req.body.resolutionNote.trim()
        : '';
    if (note.length < 12 || note.length > 2000)
      throw new HttpError(400, 'Explain the result in 12–2000 characters.');
    const evidenceRecordId = validId(req.body.evidenceRecordId);
    if (!evidenceRecordId || evidenceRecordId === source.id)
      throw new HttpError(400, 'Choose a later evidence record.');
    const evidence = (await RecordModel.findOne({
      workspaceId: workspace.id,
      id: evidenceRecordId,
    }).lean()) as unknown as MinutesRecord | null;
    if (
      !evidence ||
      evidence.approval !== 'approved' ||
      evidence.publication !== 'published' ||
      evidence.createdAt < current.createdAt ||
      !canRead(evidence, member)
    )
      throw new HttpError(
        400,
        'Evidence must be a later approved, published record you can read.'
      );
    if (canRead(source) && !canRead(evidence))
      throw new HttpError(400, 'Public source records need public evidence.');
    if (
      workspace.members.some(
        (person) => canRead(source, person) && !canRead(evidence, person)
      )
    )
      throw new HttpError(
        400,
        'Evidence must be visible to everyone who can read the source.'
      );
    const saved = (await BridgeModel.findOneAndUpdate(
      { workspaceId: workspace.id, id: artifactId, status: 'open' },
      {
        $set: {
          status: result,
          evidenceRecordId: evidence.id,
          resolutionNote: note,
          resolvedAt: new Date().toISOString(),
          resolvedById: user.id,
          resolvedByName: member.name || user.name,
        },
      },
      { new: true, runValidators: true }
    )
      .select('-_id')
      .lean()) as unknown as TimeBridgeArtifact | null;
    if (!saved)
      throw new HttpError(409, 'Someone else settled this item first.');
    return res.json({
      artifact: safeArtifact(
        saved,
        source,
        workspace,
        member,
        evidence,
        user.id
      ),
    });
  } catch (error) {
    if (error instanceof BridgeError)
      return res.status(error.statusCode).json({ error: error.message });
    return apiError(res, error);
  }
}
