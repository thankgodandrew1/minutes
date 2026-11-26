import { canRead, membership } from './permissions';
import { workspaceForMember } from './spaces';
import type { MinutesRecord, Visibility, Workspace } from './types';

export interface BriefingSource {
  workspaceId: string;
  workspaceName: string;
  recordId: string;
  recordTitle: string;
  recordDate: string;
  place: string;
  visibility: Visibility;
}

export interface DecisionBrief extends BriefingSource {
  text: string;
  correctionId?: string;
  actionTotal: number;
  actionDone: number;
  actionOverdue: number;
}

export interface ActionBrief extends BriefingSource {
  actionId: string;
  title: string;
  dueDate: string;
}

export interface BriefingData {
  decisions: DecisionBrief[];
  actions: ActionBrief[];
}

type Progress = { recordId: string; actionId: string; userId: string; done: boolean };

/** A source label must not reveal a branch or subspace hidden from the viewer. */
function sourceOf(workspace: Workspace, visible: Workspace, record: MinutesRecord): BriefingSource {
  const place = record.subspaceId
    ? visible.subspaces?.find((space) => space.id === record.subspaceId)?.name || 'Another subspace'
    : record.branchId
      ? visible.branches.find((branch) => branch.id === record.branchId)?.name || 'Another branch'
      : workspace.kind === 'group' ? 'Whole group' : workspace.kind === 'personal' ? 'Personal' : 'Headquarters';
  return {
    workspaceId: workspace.id,
    workspaceName: workspace.name,
    recordId: record.id,
    recordTitle: record.title,
    recordDate: record.date,
    place,
    visibility: record.visibility,
  };
}

/**
 * Only approved, published, currently readable records enter the briefing.
 * The original record remains the source of truth for every item.
 */
export function projectBriefing(
  workspace: Workspace,
  viewerId: string,
  decisionRecords: MinutesRecord[],
  actionRecords: MinutesRecord[],
  progress: Progress[] = [],
  query = '',
  successors: MinutesRecord[] = []
): BriefingData {
  const member = membership(workspace, viewerId);
  if (!member) return { decisions: [], actions: [] };
  const visible = workspaceForMember(workspace, viewerId);
  const allowed = (record: MinutesRecord) =>
    record.workspaceId === workspace.id && record.approval === 'approved' &&
    record.publication === 'published' && canRead(record, member);
  const needle = query.trim().toLocaleLowerCase();
  const doneBy = new Set(progress.filter((item) => item.done)
    .map((item) => `${item.recordId}:${item.actionId}:${item.userId}`));
  const today = new Date().toISOString().slice(0, 10);
  const decisions: DecisionBrief[] = decisionRecords.flatMap((record) => {
    if (!allowed(record) || !record.decisions?.trim() ||
      (needle && !`${record.title} ${record.decisions}`.toLocaleLowerCase().includes(needle))) return [];
    const raw = record.decisions.trim();
    const correction = successors.find((item) => item.correctionOfId === record.id && allowed(item));
    const actions = record.actions || [];
    const isDone = (action: MinutesRecord['actions'][number]) =>
      action.done || (!!action.assigneeIds?.length && action.assigneeIds.every((id) =>
        doneBy.has(`${record.id}:${action.id}:${id}`)));
    return [{
      ...sourceOf(workspace, visible, record),
      text: raw.length > 1600 ? `${raw.slice(0, 1599)}…` : raw,
      ...(correction ? { correctionId: correction.id } : {}),
      actionTotal: actions.length,
      actionDone: actions.filter(isDone).length,
      actionOverdue: actions.filter((action) => !isDone(action) && !!action.dueDate && action.dueDate < today).length,
    }];
  });
  const completed = new Set(progress
    .filter((item) => item.userId === viewerId && item.done)
    .map((item) => `${item.recordId}:${item.actionId}`));
  const actions: ActionBrief[] = actionRecords.flatMap((record) => {
    if (!allowed(record)) return [];
    const source = sourceOf(workspace, visible, record);
    return (record.actions || [])
      .filter((action) => action.assigneeIds?.includes(viewerId) && !action.done &&
        !completed.has(`${record.id}:${action.id}`))
      .map((action) => ({ ...source, actionId: action.id, title: action.title, dueDate: action.dueDate || '' }));
  });
  return { decisions, actions };
}

export function sortBriefing(data: BriefingData): BriefingData {
  return {
    decisions: [...data.decisions].sort((a, b) => b.recordDate.localeCompare(a.recordDate)),
    actions: [...data.actions].sort((a, b) =>
      (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31') ||
      b.recordDate.localeCompare(a.recordDate)),
  };
}
