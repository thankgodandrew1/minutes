import { canAct, canSetVisibility, type RecordContext } from './permissions';
import { parseContent, stringField } from './validation';
import { RECORD_ACTIONS, VISIBILITIES } from './states';
import { contentOf } from './types';
import type {
  Member,
  MinutesRecord,
  RecordAction,
  RecordState,
  RecordVersion,
  Visibility,
} from './types';

export class WorkflowError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export function recordState(record: RecordState): RecordState {
  return {
    approval: record.approval,
    publication: record.publication,
    visibility: record.visibility,
  };
}
export function parseVisibility(
  value: unknown,
  branchId: string | null,
  subspaceId?: string | null
): Visibility {
  if (
    typeof value !== 'string' ||
    !(VISIBILITIES as readonly string[]).includes(value) ||
    (value === 'branch' && !branchId) ||
    (value === 'subspace' && !subspaceId) ||
    (!!subspaceId && !['private', 'subspace'].includes(value))
  )
    throw new WorkflowError(
      400,
      'Select a valid audience. Branch visibility needs a branch.'
    );
  return value as Visibility;
}
/** Each action changes one state dimension; content changes never write workflow fields. */
export function workflowChanges(
  record: MinutesRecord,
  member: Member,
  action: unknown,
  input: { content?: unknown; visibility?: unknown; note?: unknown; reviewBy?: unknown } = {},
  /** Worked out from the workspace by the caller; never read from the request. */
  context?: RecordContext
): Partial<MinutesRecord> {
  if (
    typeof action !== 'string' ||
    !(RECORD_ACTIONS as readonly string[]).includes(action)
  )
    throw new WorkflowError(400, 'Unknown record action.');
  if (!canAct(record, member, action as RecordAction, context))
    throw new WorkflowError(
      403,
      'Your role or the current record state does not allow this action.'
    );
  switch (action as RecordAction) {
    case 'save':
      if (
        !input.content ||
        typeof input.content !== 'object' ||
        Array.isArray(input.content)
      )
        throw new WorkflowError(400, 'Provide record content.');
      return parseContent(input.content as Record<string, unknown>);
    case 'submit':
      // A space's own administrators review its records unless the writer sends them to headquarters.
      return {
        approval: 'pending',
        reviewNote: '',
        reviewBy: (!record.branchId && !record.subspaceId) || input.reviewBy === 'headquarters' ? 'headquarters' : 'space',
      };
    case 'approve':
      return { approval: 'approved', reviewNote: '' };
    case 'request_changes':
      return {
        approval: 'changes_requested',
        reviewNote: stringField(input.note, 'review feedback', 2000, true),
      };
    case 'set_visibility': {
      const visibility = parseVisibility(input.visibility, record.branchId, record.subspaceId);
      if (!canSetVisibility(record, member, visibility, context))
        throw new WorkflowError(
          403,
          'Only authorized administrators can widen the audience.'
        );
      if (visibility === record.visibility)
        throw new WorkflowError(400, 'This audience is already selected.');
      return { visibility };
    }
    case 'publish': {
      if (
        input.visibility !== undefined &&
        input.visibility !== record.visibility
      ) {
        const proposed = parseVisibility(input.visibility, record.branchId, record.subspaceId);
        if (!canSetVisibility(record, member, proposed, context))
          throw new WorkflowError(
            403,
            'Only headquarters can widen publication.'
          );
        throw new WorkflowError(
          400,
          'Save the audience separately before publishing.'
        );
      }
      return { publication: 'published' };
    }
    case 'unpublish':
      return { publication: 'draft' };
    case 'archive':
      return { publication: 'archived' };
  }
}
export function historyEvent(
  record: MinutesRecord,
  actor: { id: string; name: string },
  action: string,
  at: string,
  note?: string
): RecordVersion {
  return {
    at,
    by: actor.name,
    actorId: actor.id,
    action,
    content: contentOf(record),
    state: recordState(record),
    ...(note ? { note } : {}),
  };
}
