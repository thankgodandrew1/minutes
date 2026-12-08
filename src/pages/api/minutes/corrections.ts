import { recordAudit } from '@/lib/minutes/audit';
import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import RecordModel from '@/models/MinutesRecord';
import { contentOf, type MinutesRecord } from '@/lib/minutes/types';
import { canRead } from '@/lib/minutes/permissions';
import { canProposeCorrection, correctionLink } from '@/lib/minutes/corrections';
import { historyEvent } from '@/lib/minutes/workflow';
import { createInSpace } from '@/lib/minutes/scopedCreation';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';

function recordId(value: unknown) {
  if (typeof value !== 'string' || !value || value.length > 100)
    throw new HttpError(400, 'Invalid record.');
  return value;
}

function reasonText(value: unknown) {
  if (typeof value !== 'string' || value.trim().length < 10 || value.trim().length > 1000)
    throw new HttpError(400, 'Explain the correction in 10 to 1000 characters.');
  return value.trim();
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'POST'].includes(req.method || '')) return methodNotAllowed(res, ['GET', 'POST']);
    const input = req.method === 'GET' ? req.query : req.body;
    const { workspace, member } = await scopedWorkspace(input.workspaceId, user.id);
    const id = recordId(input.recordId);
    const source = await RecordModel.findOne({ workspaceId: workspace.id, id }).lean() as unknown as MinutesRecord | null;
    if (!source || !canRead(source, member)) throw new HttpError(404, 'Record not found.');

    if (req.method === 'GET') {
      const [parent, child] = await Promise.all([
        source.correctionOfId
          ? RecordModel.findOne({ workspaceId: workspace.id, id: source.correctionOfId }).lean()
          : null,
        RecordModel.findOne({ workspaceId: workspace.id, correctionOfId: source.id }).lean(),
      ]);
      const visible = (record: MinutesRecord | null) => record && canRead(record, member) ? correctionLink(record) : null;
      const trail = [correctionLink(source)];
      const visited = new Set([source.id]);
      let earlier = source;
      for (let depth = 0; earlier.correctionOfId && depth < 12; depth++) {
        const record = await RecordModel.findOne({ workspaceId: workspace.id, id: earlier.correctionOfId }).lean() as unknown as MinutesRecord | null;
        if (!record || visited.has(record.id) || !canRead(record, member)) break;
        trail.unshift(correctionLink(record));
        visited.add(record.id);
        earlier = record;
      }
      let later = source;
      for (let depth = 0; depth < 12; depth++) {
        const record = await RecordModel.findOne({ workspaceId: workspace.id, correctionOfId: later.id }).lean() as unknown as MinutesRecord | null;
        if (!record || visited.has(record.id) || !canRead(record, member)) break;
        trail.push(correctionLink(record));
        visited.add(record.id);
        later = record;
      }
      return res.json({
        source: visible(parent as MinutesRecord | null),
        correction: visible(child as MinutesRecord | null),
        trail,
      });
    }

    const reason = reasonText(input.reason);
    if (!canProposeCorrection(source, member))
      throw new HttpError(403, 'You cannot propose a correction to this record.');
    // The unique index ensures two simultaneous proposals cannot branch the provenance chain.
    await RecordModel.collection.createIndex(
      { workspaceId: 1, correctionOfId: 1 },
      { unique: true, partialFilterExpression: { correctionOfId: { $type: 'string' } } }
    );
    const now = new Date().toISOString();
    const initial: MinutesRecord = {
      ...contentOf(source),
      // Finished or in-flight tasks remain attached to the original record.
      actions: [],
      id: randomUUID(),
      correctionOfId: source.id,
      correctionReason: reason,
      workspaceId: source.workspaceId,
      branchId: source.branchId,
      subspaceId: source.subspaceId || null,
      authorId: user.id,
      authorName: user.name,
      visibility: 'private',
      approval: 'draft',
      publication: 'draft',
      revision: 1,
      createdAt: now,
      updatedAt: now,
      history: [],
      reviewNote: '',
      reviewBy: 'space',
    };
    const document = { ...initial, history: [historyEvent(initial, user, 'Proposed correction', now, reason)] };
    const create = async () => {
      const latest = await RecordModel.findOne({ workspaceId: workspace.id, id: source.id }).lean() as unknown as MinutesRecord | null;
      if (!latest || !canProposeCorrection(latest, member) ||
        latest.branchId !== source.branchId || latest.subspaceId !== source.subspaceId)
        throw new HttpError(409, 'The source or your access changed. Reload and try again.');
      // Use the collection directly: a live Next.js dev server can retain an older
      // cached Mongoose model that would strip newly added correction fields.
      await RecordModel.collection.insertOne({ ...document });
      return document as MinutesRecord;
    };
    const created = source.branchId || source.subspaceId
      ? await createInSpace(workspace.id, user.id, source.branchId, source.subspaceId || null,
        async (session, current, currentMember) => {
          const latest = await RecordModel.findOne({ workspaceId: workspace.id, id: source.id })
            .session(session).lean() as unknown as MinutesRecord | null;
          if (!latest || !canProposeCorrection(latest, currentMember) ||
            latest.branchId !== source.branchId || latest.subspaceId !== source.subspaceId)
            throw new HttpError(409, 'The source or your access changed. Reload and try again.');
          await RecordModel.collection.insertOne({ ...document }, { session });
          return document as MinutesRecord;
        })
      : await create();
    await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
      action: 'correction.proposed', summary: `proposed a correction to “${created.title}”`, targetType: 'record', targetId: created.id,
      branchId: created.branchId, subspaceId: created.subspaceId || null,
    });
    return res.status(201).json({ record: created });
  } catch (error) {
    if (typeof error === 'object' && error && 'code' in error && error.code === 11000)
      return res.status(409).json({ error: 'This record already has a correction proposal. Open that record to continue.' });
    return apiError(res, error);
  }
}
