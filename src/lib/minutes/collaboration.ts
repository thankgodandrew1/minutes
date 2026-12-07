import { branchAccess, canCreate, canRead, canReadHistory, headquartersDecides, isHeadquarters, subspaceAccess } from './permissions';
import { inVotingSpace } from './resolutions';
import { hasPresetPermission } from './roles';
import type { Member, MinutesRecord, Workspace } from './types';

/**
 * Rules for three ways people work on records together: review comments on a draft, sign-off of
 * approved minutes, and agenda items proposed before a meeting. Shared by the server and the demo.
 */
export class CollaborationError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}
const text = (value: unknown, label: string, max: number, required = true) => {
  if (value === undefined || value === null || value === '') {
    if (required) throw new CollaborationError(400, `Please add the ${label}.`);
    return '';
  }
  if (typeof value !== 'string') throw new CollaborationError(400, `Invalid ${label}.`);
  const clean = value.trim();
  if (required && !clean) throw new CollaborationError(400, `Please add the ${label}.`);
  if (clean.length > max) throw new CollaborationError(400, `The ${label} is too long (${max} characters at most).`);
  return clean;
};

// ——— Review comments ———
export const COMMENT_SECTIONS = ['general', 'details', 'attendees', 'agenda', 'discussion', 'decisions', 'actions'] as const;
export type CommentSection = (typeof COMMENT_SECTIONS)[number];
export const sectionLabels: Record<CommentSection, string> = {
  general: 'General',
  details: 'Title & details',
  attendees: 'Attendees',
  agenda: 'Agenda',
  discussion: 'Discussion',
  decisions: 'Decisions',
  actions: 'Action items',
};
export interface ReviewComment {
  id: string;
  workspaceId: string;
  recordId: string;
  parentId: string | null;
  section: CommentSection;
  quote: string;
  text: string;
  authorId: string;
  authorName: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedByName: string | null;
}
/** Review comments are working notes between writers and reviewers, never shown to ordinary readers. */
export function canSeeComments(record: MinutesRecord, member: Member | undefined, workspace: Pick<Workspace, 'kind'>) {
  return !!member && workspace.kind !== 'personal' && canReadHistory(record, member);
}
export function canResolveComment(comment: Pick<ReviewComment, 'authorId'>, record: MinutesRecord, member: Member) {
  return (
    comment.authorId === member.userId ||
    record.authorId === member.userId ||
    hasPresetPermission(member.role, 'review_record') ||
    branchAccess(member, record.branchId) === 'admin' ||
    subspaceAccess(member, record.subspaceId) === 'admin'
  );
}
export function parseComment(input: { section?: unknown; quote?: unknown; text?: unknown; parentId?: unknown }) {
  const section = (COMMENT_SECTIONS as readonly unknown[]).includes(input.section) ? (input.section as CommentSection) : 'general';
  return {
    section,
    quote: text(input.quote, 'quoted words', 300, false),
    text: text(input.text, 'comment', 2000),
    parentId: typeof input.parentId === 'string' && /^[A-Za-z0-9-]{1,100}$/.test(input.parentId) ? input.parentId : null,
  };
}

// ——— Sign-off ———
export const SIGNOFF_ROLES = ['chair', 'secretary'] as const;
export type SignoffRole = (typeof SIGNOFF_ROLES)[number];
export interface Signoff {
  id: string;
  workspaceId: string;
  recordId: string;
  /** Sign-offs belong to one approval; a re-approved record is signed again. */
  approvalAt: string;
  role: SignoffRole;
  userId: string;
  name: string;
  at: string;
}
export const latestApprovalAt = (record: Pick<MinutesRecord, 'history'>) =>
  [...(record.history || [])].reverse().find((event) => event.action === 'approve')?.at || null;
/** Writers of the record's space, its author, or headquarters for the records it runs confirm approved minutes. */
export function canSign(record: MinutesRecord, member: Member | undefined, workspace: Pick<Workspace, 'kind'>) {
  if (!member || workspace.kind === 'personal' || record.approval !== 'approved' || !latestApprovalAt(record) || !canRead(record, member)) return false;
  if (record.authorId === member.userId) return true;
  // Headquarters signs what it runs; a branch's or subspace's own minutes are signed by that space's writers.
  if (isHeadquarters(member)) return headquartersDecides(record);
  return canCreate(member, record.branchId, record.subspaceId || null);
}
export function checkSignoff(existing: Pick<Signoff, 'role' | 'userId'>[], role: unknown, userId: string): SignoffRole {
  if (!(SIGNOFF_ROLES as readonly unknown[]).includes(role)) throw new CollaborationError(400, 'Sign as chairperson or secretary.');
  if (existing.some((entry) => entry.role === role)) throw new CollaborationError(409, 'Someone has already signed in that role.');
  if (existing.some((entry) => entry.userId === userId)) throw new CollaborationError(409, 'You have already signed these minutes in the other role.');
  return role as SignoffRole;
}

// ——— Agenda proposals ———
export type AgendaStatus = 'proposed' | 'scheduled' | 'declined';
export interface AgendaItem {
  id: string;
  workspaceId: string;
  branchId: string | null;
  subspaceId: string | null;
  title: string;
  note: string;
  proposerId: string;
  proposerName: string;
  createdAt: string;
  status: AgendaStatus;
  decidedByName: string | null;
  decidedAt: string | null;
}
/** Anyone in a space can propose items for its next meeting; headquarters sees every space. */
export function canProposeAgenda(member: Member | undefined, workspace: Pick<Workspace, 'kind'>, branchId: string | null, subspaceId: string | null) {
  return !!member && workspace.kind !== 'personal' && (isHeadquarters(member) || inVotingSpace(member, branchId, subspaceId));
}
export function canSeeAgenda(item: Pick<AgendaItem, 'branchId' | 'subspaceId'>, member: Member | undefined) {
  return !!member && (isHeadquarters(member) || inVotingSpace(member, item.branchId, item.subspaceId));
}
/** Writers of the space decide which proposals go on an agenda. */
export const canManageAgenda = (item: Pick<AgendaItem, 'branchId' | 'subspaceId'>, member: Member | undefined) =>
  !!member && canCreate(member, item.branchId, item.subspaceId);
export function parseAgendaItem(input: { title?: unknown; note?: unknown }) {
  return { title: text(input.title, 'agenda item', 200), note: text(input.note, 'note', 1000, false) };
}
/** The opening line of a meeting that confirms the previous one's minutes. */
export function confirmationLine(previous: Pick<MinutesRecord, 'title' | 'date'>) {
  const date = new Date(`${previous.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return `Confirmation of the minutes of the last meeting (“${previous.title}”, ${date})`;
}
export const proposalLine = (item: Pick<AgendaItem, 'title' | 'proposerName'>) => `${item.title} (proposed by ${item.proposerName})`;
