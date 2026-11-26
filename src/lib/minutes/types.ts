export type WorkspaceKind = 'organization' | 'group' | 'personal';
import type { RoleId } from './roles';
import type {
  APPROVAL_STATES,
  PUBLICATION_STATES,
  VISIBILITIES,
  RECORD_ACTIONS,
} from './states';
export type Role = RoleId;
export type Visibility = (typeof VISIBILITIES)[number];
export type Approval = (typeof APPROVAL_STATES)[number];
export type Publication = (typeof PUBLICATION_STATES)[number];
export interface RecordState {
  approval: Approval;
  publication: Publication;
  visibility: Visibility;
}
export interface Member {
  userId: string;
  name: string;
  email: string;
  role: Role;
  branchIds: string[];
  branchGrants?: { branchId: string; access: 'viewer' | 'editor' | 'admin' }[];
  subspaceGrants?: { subspaceId: string; access: 'viewer' | 'editor' | 'admin' }[];
}
export interface Subspace {
  id: string;
  name: string;
  createdAt: string;
}
export interface Branch {
  id: string;
  name: string;
  location: string;
  parentId: string | null;
}
export interface Workspace {
  id: string;
  name: string;
  kind: WorkspaceKind;
  members: Member[];
  branches: Branch[];
  subspaces?: Subspace[];
  subspaceRevision?: number;
  branchRevision?: number;
  createdAt: string;
}
export interface ActionItem {
  id: string;
  title: string;
  assignee: string;
  assigneeIds?: string[];
  dueDate: string;
  done: boolean;
}
export interface RecordContent {
  title: string;
  type: 'meeting' | 'event';
  date: string;
  venue: string;
  chairperson: string;
  secretary: string;
  attendees: string;
  agenda: string;
  discussion: string;
  decisions: string;
  actions: ActionItem[];
  nextMeeting: string;
}
export interface RecordVersion {
  at: string;
  by: string;
  action: string;
  content: RecordContent;
  actorId?: string;
  state?: RecordState;
  note?: string;
}
export interface MinutesRecord extends RecordContent {
  id: string;
  correctionOfId?: string;
  correctionReason?: string;
  workspaceId: string;
  branchId: string | null;
  subspaceId?: string | null;
  authorId: string;
  authorName: string;
  visibility: Visibility;
  approval: Approval;
  publication: Publication;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  history: RecordVersion[];
  historyVisible?: boolean;
}
export type RecordAction = (typeof RECORD_ACTIONS)[number];
export { roleLabels } from './roles';
export const emptyContent = (): RecordContent => ({
  title: '',
  type: 'meeting',
  date: new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' }),
  venue: '',
  chairperson: '',
  secretary: '',
  attendees: '',
  agenda: '',
  discussion: '',
  decisions: '',
  actions: [],
  nextMeeting: '',
});
export function contentOf(record: RecordContent): RecordContent {
  const {
    title,
    type,
    date,
    venue,
    chairperson,
    secretary,
    attendees,
    agenda,
    discussion,
    decisions,
    actions,
    nextMeeting,
  } = record;
  return {
    title,
    type,
    date,
    venue,
    chairperson,
    secretary,
    attendees,
    agenda,
    discussion,
    decisions,
    actions: actions.map((action) => ({ ...action })),
    nextMeeting,
  };
}
