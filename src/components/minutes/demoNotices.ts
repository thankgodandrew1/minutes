import type { AgendaItem, ReviewComment } from '@/lib/minutes/collaboration';
import type { MinutesNotice, NoticeKind } from '@/lib/minutes/notices';
import { canAct, membership, spaceHasAdmin } from '@/lib/minutes/permissions';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';

const RECENT_MS = 30 * 86400000;

/**
 * The demo has no server to record updates as they happen, so it reads them from the sample's own history,
 * comments and agenda: the same kinds of update a real workspace sends, for whoever the visitor is viewing as.
 */
export function demoNotices({
  identityId,
  workspaces,
  records,
  comments,
  agenda,
  now = Date.now(),
}: {
  identityId: string;
  workspaces: Workspace[];
  records: MinutesRecord[];
  comments: ReviewComment[];
  agenda: AgendaItem[];
  now?: number;
}): MinutesNotice[] {
  const notices: MinutesNotice[] = [];
  const add = (workspace: Workspace, kind: NoticeKind, at: string, actorId: string, actorName: string, title: string, recordId: string | null, text = '') => {
    if (actorId === identityId || now - Date.parse(at) > RECENT_MS) return;
    notices.push({ id: `demo-notice:${kind}:${recordId || title}:${at}`, userId: identityId, workspaceId: workspace.id, workspaceName: workspace.name,
      recordId, kind, actorId, actorName, title, text, createdAt: at, readAt: null });
  };
  for (const record of records) {
    const workspace = workspaces.find((space) => space.id === record.workspaceId);
    const me = workspace && membership(workspace, identityId);
    if (!workspace || !me || workspace.kind === 'personal') continue;
    const events = record.history.map((event) => ({ ...event, actorId: event.actorId || '' }));
    if (record.authorId === identityId)
      for (const event of events) {
        if (event.action === 'request_changes') add(workspace, 'changes_requested', event.at, event.actorId, event.by, record.title, record.id, event.note || record.reviewNote || '');
        if (event.action === 'approve') add(workspace, 'approved', event.at, event.actorId, event.by, record.title, record.id);
        if (event.action === 'publish') add(workspace, 'published', event.at, event.actorId, event.by, record.title, record.id);
      }
    if (record.approval === 'pending' && canAct(record, me, 'approve', { spaceHasAdmin: spaceHasAdmin(workspace, record) })) {
      const submitted = [...events].reverse().find((event) => event.action === 'submit');
      add(workspace, 'submitted', submitted?.at || record.updatedAt, submitted?.actorId || record.authorId, submitted?.by || record.authorName, record.title, record.id);
    }
  }
  for (const comment of comments) {
    const record = records.find((entry) => entry.id === comment.recordId);
    const workspace = record && workspaces.find((space) => space.id === record.workspaceId);
    if (!record || !workspace) continue;
    const parent = comment.parentId ? comments.find((entry) => entry.id === comment.parentId) : null;
    if (parent?.authorId === identityId) add(workspace, 'reply', comment.createdAt, comment.authorId, comment.authorName, record.title, record.id, comment.text);
    else if (record.authorId === identityId) add(workspace, comment.parentId ? 'reply' : 'comment', comment.createdAt, comment.authorId, comment.authorName, record.title, record.id, comment.text);
  }
  for (const item of agenda) {
    const workspace = workspaces.find((space) => space.id === item.workspaceId);
    if (!workspace || item.proposerId !== identityId || item.status === 'proposed' || !item.decidedAt) continue;
    add(workspace, item.status === 'scheduled' ? 'agenda_added' : 'agenda_declined', item.decidedAt, `demo-decider:${item.decidedByName}`, item.decidedByName || 'A writer', item.title, null);
  }
  return notices.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
