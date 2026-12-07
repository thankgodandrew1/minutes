import { recordAudit } from '@/lib/minutes/audit';
import { sendNotices } from '@/lib/minutes/noticeServer';
import { reviewedAtHeadquarters, spaceAdmin, spaceHasAdmin, isHeadquarters as atHeadquarters } from '@/lib/minutes/permissions';
import { hasPresetPermission } from '@/lib/minutes/roles';
import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import RecordModel from '@/models/MinutesRecord';
import { createInSpace } from '@/lib/minutes/scopedCreation';
import {
  authenticated,
  apiError,
  HttpError,
  methodNotAllowed,
  scopedWorkspace,
} from '@/lib/minutes/server';
import {
  canCreate,
  branchAccess,
  canRead,
  editableContentFilter,
  isHeadquarters,
  readableRecordsFilter,
  recordForReader,
} from '@/lib/minutes/permissions';
import { parseContent } from '@/lib/minutes/validation';
import {
  historyEvent,
  parseVisibility,
  workflowChanges,
  WorkflowError,
} from '@/lib/minutes/workflow';
import type { MinutesRecord, RecordAction } from '@/lib/minutes/types';
import { subspaceAccess } from '@/lib/minutes/permissions';
import { hasMatchingCorrectionAudience, hasSubstantiveCorrection } from '@/lib/minutes/corrections';

function validateAssignees(actions: MinutesRecord['actions'], workspace: import('@/lib/minutes/types').Workspace, branchId: string | null, subspaceId?: string | null) {
  for (const action of actions)
    for (const id of action.assigneeIds || []) {
      const target = workspace.members.find((person) => person.userId === id);
      if (!target || (branchId && !isHeadquarters(target) && !branchAccess(target, branchId)) ||
        (subspaceId && !isHeadquarters(target) && !subspaceAccess(target, subspaceId)))
        throw new HttpError(400, 'Task assignees must have access to this record space.');
    }
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await authenticated(req, res);
    const { workspace, member } = await scopedWorkspace(
      req.method === 'GET' ? req.query.workspaceId : req.body.workspaceId,
      user.id
    );
    if (req.method === 'GET') {
      const filter = readableRecordsFilter(workspace.id, member);
      if (req.query.id !== undefined) {
        if (typeof req.query.id !== 'string' || req.query.id.length > 100)
          throw new HttpError(400, 'Invalid record.');
        const record = (await RecordModel.findOne({
          ...filter,
          id: req.query.id,
        }).lean()) as unknown as MinutesRecord | null;
        if (!record || !canRead(record, member))
          throw new HttpError(404, 'Record not found.');
        return res.json({ record: recordForReader(record, member) });
      }
      const records = (await RecordModel.find(filter)
        .sort({ updatedAt: -1 })
        .lean()) as unknown as MinutesRecord[];
      return res.json({
        records: records
          .filter((record) => canRead(record, member))
          .map((record) => recordForReader(record, member)),
      });
    }
    if (!['POST', 'PATCH'].includes(req.method || ''))
      return methodNotAllowed(res, ['GET', 'POST', 'PATCH']);
    if (req.body.offlineOwnerId !== undefined && req.body.offlineOwnerId !== user.id)
      throw new HttpError(403, 'Sign in as the original writer to replay this save.');
    if (req.body.clientRecordId !== undefined && (typeof req.body.clientRecordId !== 'string' || !/^[0-9a-f-]{36}$/i.test(req.body.clientRecordId)))
      throw new HttpError(400, 'Invalid offline record ID.');
    if (req.body.offlineMutationId !== undefined && (typeof req.body.offlineMutationId !== 'string' || !/^[0-9a-f-]{36}$/i.test(req.body.offlineMutationId)))
      throw new HttpError(400, 'Invalid offline mutation ID.');
    const now = new Date().toISOString();
    if (req.method === 'POST') {
      const branchId = req.body.branchId || null;
      const subspaceId = req.body.subspaceId || null;
      if (branchId && subspaceId) throw new HttpError(400, 'Choose one record scope.');
      if (branchId && workspace.kind !== 'organization') throw new HttpError(400, 'Only organizations have branches.');
      if (subspaceId && (workspace.kind !== 'group' || !workspace.subspaces?.some((s) => s.id === subspaceId)))
        throw new HttpError(400, 'Subspace not found.');
      if (branchId && !workspace.branches.some((b) => b.id === branchId))
        throw new HttpError(400, 'Branch not found.');
      if (!canCreate(member, branchId, subspaceId))
        throw new HttpError(403, 'You cannot create records in this branch.');
      if (req.body.clientRecordId) {
        const existing = await RecordModel.findOne({ id: req.body.clientRecordId, workspaceId: workspace.id }).lean() as unknown as MinutesRecord | null;
        if (existing) {
          if (existing.authorId !== user.id || !canRead(existing, member)) throw new HttpError(409, 'Offline record ID already exists.');
          return res.status(200).json({ record: recordForReader(existing, member) });
        }
      }
      const content = parseContent(req.body.content || {});
      validateAssignees(content.actions, workspace, branchId, subspaceId);
      const visibility = parseVisibility(
        req.body.visibility || (branchId ? 'branch' : subspaceId ? 'subspace' : 'private'),
        branchId,
        subspaceId
      );
      if (
        !isHeadquarters(member) &&
        !['private', 'branch', 'subspace'].includes(visibility)
      )
        throw new HttpError(403, 'Headquarters controls wider distribution.');
      const initial: MinutesRecord = {
        ...content,
        id: req.body.clientRecordId || randomUUID(),
        workspaceId: workspace.id,
        branchId,
        subspaceId,
        authorId: user.id,
        authorName: user.name,
        visibility,
        approval: 'draft',
        publication: 'draft',
        revision: 1,
        createdAt: now,
        updatedAt: now,
        history: [],
        reviewNote: '',
        reviewBy: 'space',
        ...(req.body.offlineMutationId ? { lastOfflineMutationId: req.body.offlineMutationId } : {}),
      };
      const document = {
        ...initial,
        history: [historyEvent(initial, user, 'Created draft', now)],
      };
      const result = branchId || subspaceId
        ? await createInSpace(workspace.id, user.id, branchId, subspaceId, async (session, current, currentMember) => {
            validateAssignees(content.actions, current, branchId, subspaceId);
            const [created] = await RecordModel.create([document], { session });
            return { created, currentMember };
          })
        : { created: await RecordModel.create(document), currentMember: member };
      await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
        action: 'record.created', summary: `created “${content.title}”`, targetType: 'record',
        targetId: result.created.id, branchId, subspaceId,
      });
      return res.status(201).json({
        record: recordForReader(
          result.created.toObject() as unknown as MinutesRecord,
          result.currentMember
        ),
      });
    }
    if (typeof req.body.id !== 'string' || req.body.id.length > 100)
      throw new HttpError(400, 'Invalid record.');
    const record = (await RecordModel.findOne({
      id: req.body.id,
      workspaceId: workspace.id,
    }).lean()) as unknown as MinutesRecord | null;
    if (!record || !canRead(record, member))
      throw new HttpError(404, 'Record not found.');
    if (req.body.offlineMutationId && (record as MinutesRecord & { lastOfflineMutationId?: string }).lastOfflineMutationId === req.body.offlineMutationId)
      return res.json({ record: recordForReader(record, member) });
    const revision = req.body.revision;
    if (!Number.isInteger(revision) || revision < 1)
      throw new HttpError(400, 'Provide the record revision you are changing.');
    // Check staleness first: a stale request is a conflict even when the newer state forbids the action.
    if (revision !== record.revision)
      throw new HttpError(
        409,
        'This record has changed. Reload before editing.'
      );
    const action = req.body.action as RecordAction;
    // Whether the record's own branch or subspace has an administrator decides who may review and publish it.
    const changes = workflowChanges(record, member, action, req.body, { spaceHasAdmin: spaceHasAdmin(workspace, record) });
    if (record.correctionOfId && (action === 'submit' || action === 'publish')) {
      const source = await RecordModel.findOne({ workspaceId: workspace.id, id: record.correctionOfId }).lean() as unknown as MinutesRecord | null;
      if (!source || source.approval !== 'approved')
        throw new HttpError(409, 'The source record is unavailable or no longer approved.');
      if (action === 'submit' && !hasSubstantiveCorrection(source, record))
        throw new HttpError(400, 'Change the copied record before submitting its correction.');
      if (action === 'publish' && !hasMatchingCorrectionAudience(source, record))
        throw new HttpError(400, 'A correction must have the same audience and space as its source before publication.');
    }
    if (action === 'save' && changes.actions)
      validateAssignees(changes.actions, workspace, record.branchId, record.subspaceId);
    const next = { ...record, ...changes };
    const updated = (await RecordModel.findOneAndUpdate(
      {
        id: record.id,
        workspaceId: workspace.id,
        revision: record.revision,
        // Approved/reviewing content stays locked even if a future code path skips canEdit.
        ...(action === 'save' ? editableContentFilter : {}),
      },
      {
        $set: { ...changes, updatedAt: now, ...(req.body.offlineMutationId ? { lastOfflineMutationId: req.body.offlineMutationId } : {}) },
        $inc: { revision: 1 },
        $push: {
          history: historyEvent(
            next,
            user,
            action,
            now,
            action === 'request_changes' ? changes.reviewNote : undefined
          ),
        },
      },
      { new: true, runValidators: true }
    ).lean()) as unknown as MinutesRecord | null;
    if (!updated)
      throw new HttpError(
        409,
        'This record has changed. Reload and try again.'
      );
    // Workflow decisions go in the activity log; routine draft saves do not.
    const verbs: Partial<Record<RecordAction, string>> = {
      submit: 'submitted for review', approve: 'approved', request_changes: 'requested changes to', publish: 'published',
      unpublish: 'unpublished', archive: 'archived', set_visibility: 'changed the audience of',
    };
    if (verbs[action])
      await recordAudit(workspace, { id: user.id, name: member.name || user.name }, {
        action: `record.${action}`,
        summary: `${verbs[action]} “${updated.title}”${action === 'set_visibility' ? ` (now ${updated.visibility})` : ''}`,
        targetType: 'record', targetId: updated.id, branchId: updated.branchId, subspaceId: updated.subspaceId || null,
      });
    // Tell the people the decision concerns: reviewers when it arrives, the author when it is decided.
    const actor = { actorId: user.id, actorName: member.name || user.name, recordId: updated.id, title: updated.title };
    if (action === 'submit') {
      const headquarters = workspace.members.filter((person) => hasPresetPermission(person.role, 'review_record')).map((person) => person.userId);
      const local = workspace.members.filter((person) => !atHeadquarters(person) && spaceAdmin(updated, person)).map((person) => person.userId);
      await sendNotices(workspace, reviewedAtHeadquarters(updated) || !local.length ? headquarters : local, { ...actor, kind: 'submitted', text: '' });
    } else if (action === 'request_changes' || action === 'approve' || action === 'publish')
      await sendNotices(workspace, [updated.authorId], {
        ...actor,
        kind: action === 'request_changes' ? 'changes_requested' : action === 'approve' ? 'approved' : 'published',
        text: action === 'request_changes' ? updated.reviewNote || '' : '',
      });
    return res.json({ record: recordForReader(updated, member) });
  } catch (error) {
    if (error instanceof WorkflowError)
      return res.status(error.status).json({ error: error.message });
    return apiError(res, error);
  }
}
