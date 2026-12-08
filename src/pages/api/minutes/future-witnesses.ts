import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import WorkspaceModel from '@/models/MinutesWorkspace';
import RecordModel from '@/models/MinutesRecord';
import WitnessModel from '@/models/MinutesFutureWitness';
import {
  authenticated,
  apiError,
  HttpError,
  methodNotAllowed,
  scopedWorkspace,
} from '@/lib/minutes/server';
import { canCreate, canRead } from '@/lib/minutes/permissions';
import {
  brierScore,
  parseWitness,
  WitnessError,
  type FutureWitness,
  type FutureOutcome,
} from '@/lib/minutes/futureWitness';
import type { Member, MinutesRecord, Workspace } from '@/lib/minutes/types';

const validId = (value: unknown) =>
  typeof value === 'string' && /^[A-Za-z0-9-]{1,100}$/.test(value)
    ? value
    : null;
const keyOf = (workspaceId: string, recordId: string) =>
  `${workspaceId}:${recordId}`;

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'POST', 'PATCH'].includes(req.method || ''))
      return methodNotAllowed(res, ['GET', 'POST', 'PATCH']);
    if (req.method === 'GET') {
      const workspaces = (await WorkspaceModel.find({
        'members.userId': user.id,
      }).lean()) as unknown as Workspace[];
      const byId = new Map(workspaces.map((space) => [space.id, space]));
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
      const filter = {
        workspaceId: workspaceId || {
          $in: workspaces.map((space) => space.id),
        },
        ...(sourceRecordId ? { sourceRecordId } : {}),
      };
      const witnesses = (await WitnessModel.find(filter)
        .sort({ reviewAt: 1, id: 1 })
        .select('-_id')
        .lean()) as unknown as FutureWitness[];
      const recordIds = Array.from(
        new Set(
          witnesses.flatMap((item) => [
            item.sourceRecordId,
            ...(item.evidenceRecordId ? [item.evidenceRecordId] : []),
          ])
        )
      );
      const records = recordIds.length
        ? ((await RecordModel.find({
            id: { $in: recordIds },
            workspaceId: { $in: workspaces.map((space) => space.id) },
          })
            .select(
              'id workspaceId branchId subspaceId title authorId visibility approval publication createdAt -_id'
            )
            .lean()) as unknown as MinutesRecord[])
        : [];
      const recordById = new Map(
        records.map((record) => [keyOf(record.workspaceId, record.id), record])
      );
      const today = new Date().toLocaleDateString('en-CA', {
        timeZone: 'Africa/Lagos',
      });
      const visible = witnesses.flatMap((item) => {
        const space = byId.get(item.workspaceId);
        const member = space?.members.find(
          (person) => person.userId === user.id
        );
        const source = recordById.get(
          keyOf(item.workspaceId, item.sourceRecordId)
        );
        if (!space || !member || !source || !canRead(source, member)) return [];
        const evidence = item.evidenceRecordId
          ? recordById.get(keyOf(item.workspaceId, item.evidenceRecordId))
          : null;
        const {
          createdById: _creatorId,
          resolvedById: _resolverId,
          ...safe
        } = item;
        const blind =
          item.status === 'open' &&
          item.reviewAt > today &&
          item.createdById !== user.id;
        return [
          {
            ...safe,
            probability: blind ? null : item.probability,
            reasoning: blind ? '' : item.reasoning,
            alternative: blind ? '' : item.alternative,
            workspaceName: space.name,
            sourceTitle: source.title,
            evidenceTitle:
              evidence && canRead(evidence, member) ? evidence.title : null,
            evidenceRecordId:
              evidence && canRead(evidence, member)
                ? item.evidenceRecordId
                : null,
            canResolve:
              item.status === 'open' &&
              canCreate(member, source.branchId, source.subspaceId),
            score: brierScore(item.probability, item.outcome),
          },
        ];
      });
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ witnesses: visible });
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
          'Future tests need an approved, published source record.'
        );
      if (!canCreate(member, source.branchId, source.subspaceId))
        throw new HttpError(
          403,
          'You cannot add a future test to this record.'
        );
      const now = new Date();
      const input = parseWitness(req.body, now);
      const created = await WitnessModel.create({
        id: randomUUID(),
        workspaceId: workspace.id,
        sourceRecordId,
        ...input,
        createdById: user.id,
        createdByName: member.name || user.name,
        createdAt: now.toISOString(),
        status: 'open',
        outcome: null,
        evidenceRecordId: null,
        resolutionNote: '',
        resolvedById: null,
        resolvedByName: null,
        resolvedAt: null,
      });
      const {
        _id: _mongoId,
        createdById: _creatorId,
        resolvedById: _resolverId,
        ...safe
      } = created.toObject() as FutureWitness & { _id?: unknown };
      return res.status(201).json({
        witness: {
          ...safe,
          sourceTitle: source.title,
          workspaceName: workspace.name,
          canResolve: true,
          score: null,
        },
      });
    }
    const witnessId = validId(req.body.id);
    if (!witnessId) throw new HttpError(400, 'Choose a future test.');
    const current = (await WitnessModel.findOne({
      workspaceId: workspace.id,
      id: witnessId,
    }).lean()) as unknown as FutureWitness | null;
    if (!current) throw new HttpError(404, 'Future test not found.');
    const source = (await RecordModel.findOne({
      workspaceId: workspace.id,
      id: current.sourceRecordId,
    }).lean()) as unknown as MinutesRecord | null;
    if (!source || !canRead(source, member))
      throw new HttpError(404, 'Source record not found.');
    if (!canCreate(member, source.branchId, source.subspaceId))
      throw new HttpError(403, 'You cannot resolve this future test.');
    if (current.status !== 'open')
      throw new HttpError(409, 'This test has already been resolved.');
    const outcome = req.body.outcome as FutureOutcome;
    const resolutionNote =
      typeof req.body.resolutionNote === 'string'
        ? req.body.resolutionNote.trim()
        : '';
    if (
      !['yes', 'no', 'indeterminate'].includes(outcome) ||
      resolutionNote.length < 12 ||
      resolutionNote.length > 2000
    )
      throw new HttpError(
        400,
        'Choose an outcome and explain it in 12–2000 characters.'
      );
    let evidence: MinutesRecord | null = null;
    if (outcome !== 'indeterminate') {
      const evidenceRecordId = validId(req.body.evidenceRecordId);
      if (!evidenceRecordId || evidenceRecordId === source.id)
        throw new HttpError(400, 'Choose a later evidence record.');
      evidence = (await RecordModel.findOne({
        workspaceId: workspace.id,
        id: evidenceRecordId,
      }).lean()) as unknown as MinutesRecord | null;
      if (
        !evidence ||
        evidence.approval !== 'approved' ||
        evidence.publication !== 'published' ||
        !canRead(evidence, member) ||
        evidence.createdAt < current.createdAt
      )
        throw new HttpError(
          400,
          'Evidence must be a later approved, published record you can read.'
        );
      // The result is shown to every reader of the source. Its evidence must be at least as visible.
      if (canRead(source) && !canRead(evidence))
        throw new HttpError(400, 'Public source records need public evidence.');
      if (
        workspace.members.some(
          (person: Member) =>
            canRead(source, person) && !canRead(evidence!, person)
        )
      )
        throw new HttpError(
          400,
          'The evidence must be visible to everyone who can read the source.'
        );
    }
    const now = new Date().toISOString();
    const saved = (await WitnessModel.findOneAndUpdate(
      { workspaceId: workspace.id, id: witnessId, status: 'open' },
      {
        $set: {
          status: outcome === 'indeterminate' ? 'indeterminate' : 'resolved',
          outcome,
          evidenceRecordId: evidence?.id || null,
          resolutionNote,
          resolvedById: user.id,
          resolvedByName: member.name || user.name,
          resolvedAt: now,
        },
      },
      { new: true, runValidators: true }
    )
      .select('-_id')
      .lean()) as unknown as FutureWitness | null;
    if (!saved)
      throw new HttpError(409, 'Someone else resolved this test first.');
    const {
      createdById: _creatorId,
      resolvedById: _resolverId,
      ...safe
    } = saved;
    return res.json({
      witness: {
        ...safe,
        sourceTitle: source.title,
        workspaceName: workspace.name,
        evidenceTitle: evidence?.title || null,
        canResolve: false,
        score: brierScore(saved.probability, saved.outcome),
      },
    });
  } catch (error) {
    if (error instanceof WitnessError)
      return res.status(error.statusCode).json({ error: error.message });
    return apiError(res, error);
  }
}
