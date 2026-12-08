import { kindOf } from './recordKinds';
import { approvalLabels, publicationLabels, visibilityLabels } from './states';
import type { MinutesRecord, Workspace } from './types';
import { safeName } from './zip';

/** What a workspace export contains, shared by the server and the demo so both produce the same archive. */
export const exportFileName = (workspace: Pick<Workspace, 'name'>, at: string) => `${safeName(workspace.name, 'Workspace')} - Minutes export ${at.slice(0, 10)}.zip`;
export const recordFolder = (record: Pick<MinutesRecord, 'date' | 'title' | 'id'>) =>
  `${record.date || 'undated'} ${safeName(record.title, 'Untitled')} ${record.id.slice(0, 6)}`;

/** A record as plain, readable text, laid out like the printed minutes. */
export function recordMarkdown(record: MinutesRecord, placeName: string) {
  const kind = kindOf(record.type);
  const section = (title: string, body: string) => (body.trim() ? [`## ${title}`, '', body.trim(), ''] : []);
  const actions = record.actions.filter((action) => action.title.trim());
  return [
    `# ${record.title || 'Untitled'}`,
    '',
    `${kind.noun} · ${record.date || 'No date'} · ${placeName}`,
    '',
    `- ${kind.venue}: ${record.venue || 'Not recorded'}`,
    `- ${kind.chairperson}: ${record.chairperson || 'Not recorded'}`,
    `- ${kind.secretary}: ${record.secretary || record.authorName}`,
    `- Approval: ${approvalLabels[record.approval]} · Publication: ${publicationLabels[record.publication]} · Audience: ${visibilityLabels[record.visibility]}`,
    `- Written by ${record.authorName} · revision ${record.revision}`,
    '',
    ...section(kind.attendees, record.attendees),
    ...section(kind.agenda, record.agenda),
    ...section(kind.discussion, record.discussion),
    ...section(kind.decisions, record.decisions),
    ...(actions.length
      ? [
          `## ${kind.actions}`,
          '',
          ...actions.map((action) => `- [${action.done ? 'x' : ' '}] ${action.title} · ${action.assignee || 'Unassigned'}${action.dueDate ? ` · due ${action.dueDate}` : ''}`),
          '',
        ]
      : []),
    ...(record.nextMeeting && kind.nextMeeting ? [`${kind.nextMeeting}: ${record.nextMeeting}`, ''] : []),
    ...(record.history.length
      ? ['## History', '', ...record.history.map((event) => `- ${event.at} · ${event.action.replaceAll('_', ' ')} · ${event.by}${event.note ? ` · “${event.note}”` : ''}`), '']
      : []),
  ].join('\n');
}

export function exportReadme(input: { workspace: Workspace; byName: string; at: string; counts: Record<string, number>; demo?: boolean }) {
  const { workspace, counts } = input;
  return [
    `${workspace.name} — Minutes export`,
    '',
    `Exported ${input.at} by ${input.byName}.${input.demo ? ' This export comes from the Minutes demo in a browser; the people and records are samples.' : ''}`,
    ...(workspace.description ? ['', workspace.description] : []),
    '',
    'What is inside',
    '- records/: every record as readable text (.md opens in any text editor).',
    '- files/: photos, videos and documents attached to records, in a folder per record.',
    '- data/: the same information as JSON, for moving to another system: records, votes, goals, quotes, agenda proposals, review comments, sign-offs, attachments and the activity log.',
    '- workspace.json: the workspace, its branches or subspaces, and its members.',
    '',
    'Counts',
    ...Object.entries(counts).map(([name, count]) => `- ${name}: ${count}`),
    '',
    'Approved records keep their full history. A printed or PDF copy can be verified at the address printed beside its QR code.',
    '',
  ].join('\n');
}

/** Where a record belongs, in words. */
export function placeOf(record: Pick<MinutesRecord, 'branchId' | 'subspaceId'>, workspace: Workspace) {
  if (record.subspaceId) return workspace.subspaces?.find((space) => space.id === record.subspaceId)?.name || 'Subspace';
  if (record.branchId) return `${workspace.branches.find((branch) => branch.id === record.branchId)?.name || 'Branch'} branch`;
  return workspace.kind === 'organization' ? 'Headquarters' : workspace.kind === 'group' ? 'Whole group' : 'Personal';
}
