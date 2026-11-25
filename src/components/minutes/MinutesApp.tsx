import Head from 'next/head';
import Link from 'next/link';
import SignOutButton from './SignOutButton';
import RolePresets from './RolePresets';
import { assignableRoles } from '@/lib/minutes/roles';
import {
  approvalLabels,
  publicationLabels,
  visibilityLabels,
  VISIBILITIES,
} from '@/lib/minutes/states';
import { historyEvent, workflowChanges } from '@/lib/minutes/workflow';
import { canAttach, DOCUMENT_MIME, formatMegabytes, MEDIA_MIME, typeLimit, type UploadLimits } from '@/lib/minutes/attachments';
import { canReadGoal, type MinutesGoal } from '@/lib/minutes/goals';
import SpacesView from './SpacesView';
import GoalsView from './GoalsView';
import QuotesView, { QuoteBanner, isShowing, type QuoteItem } from './QuotesView';
import MemoriesView, { type MemoryItem } from './MemoriesView';
import ProfileView from './ProfileView';
import AttachmentsPanel from './AttachmentsPanel';
import PrintDocument from './PrintDocument';
import { isMedia, type AttachmentItem } from './media';
import { accessLabels, type ViewContext } from './context';
import { clearDemoFiles, saveDemoFile } from '@/lib/minutes/demoFiles';
import { useRouter } from 'next/router';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  FiActivity,
  FiArchive,
  FiBell,
  FiBookOpen,
  FiCheck,
  FiCheckCircle,
  FiChevronDown,
  FiChevronRight,
  FiClock,
  FiDownload,
  FiEdit3,
  FiFileText,
  FiFolder,
  FiGlobe,
  FiGrid,
  FiHeart,
  FiHelpCircle,
  FiLayers,
  FiLock,
  FiLogOut,
  FiMail,
  FiMenu,
  FiMessageCircle,
  FiPaperclip,
  FiPrinter,
  FiTarget,
  FiUser,
  FiMoreHorizontal,
  FiPlus,
  FiSearch,
  FiSettings,
  FiShield,
  FiUsers,
  FiX,
} from 'react-icons/fi';
import type { MinutesPageProps } from '@/pages';
import {
  Dialog,
  fileSize,
  formatDate,
  initials,
  request,
  RequestError,
  uploadWithProgress,
} from './shared';
import {
  DEMO_STORAGE_KEY,
  DEMO_USER,
  demoInvitationsFor,
  demoState,
  type DemoAttachment,
  type DemoState,
  type DemoTaskProgress,
} from '@/lib/minutes/demo';
import {
  branchRows,
  branchTrail,
  validateBranchChange,
} from '@/lib/minutes/branches';
import { canManageMember, validateAssignment } from '@/lib/minutes/members';
import type { InvitationSummary } from '@/lib/minutes/invitations';
import {
  canAct,
  canCreate,
  canEdit,
  canRead,
  canSetVisibility,
  branchAccess,
  isHeadquarters,
  membership,
  subspaceAccess,
} from '@/lib/minutes/permissions';
import {
  contentOf,
  emptyContent,
  roleLabels,
  type MinutesRecord,
  type RecordAction,
  type RecordContent,
  type Visibility,
  type Workspace,
  type WorkspaceKind,
  type Branch,
  type Member,
  type Role,
} from '@/lib/minutes/types';

type View =
  | 'overview'
  | 'records'
  | 'drafts'
  | 'approvals'
  | 'branches'
  | 'subspaces'
  | 'members'
  | 'actions'
  | 'goals'
  | 'archive'
  | 'memories'
  | 'quotes'
  | 'profile'
  | 'settings';
const viewNames: Record<View, string> = {
  overview: 'Overview',
  records: 'All records',
  drafts: 'My drafts',
  approvals: 'Approvals',
  branches: 'Branches',
  subspaces: 'Subspaces',
  members: 'Members',
  actions: 'Action items',
  goals: 'Goals',
  archive: 'Archive',
  memories: 'Memories',
  quotes: 'Quotes',
  profile: 'Your profile',
  settings: 'Workspace settings',
};
const icons = {
  private: FiLock,
  branch: FiLayers,
  subspace: FiLayers,
  workspace: FiUsers,
  public: FiGlobe,
};
function Status({ record }: { record: MinutesRecord }) {
  return (
    <div className="mn-record-states">
      <span
        aria-label={`Approval: ${approvalLabels[record.approval]}`}
        className={`mn-status mn-status-${approvalLabels[record.approval].toLowerCase().replaceAll(' ', '-')}`}
      >
        <span />
        {approvalLabels[record.approval]}
      </span>
      <span
        aria-label={`Publication: ${publicationLabels[record.publication]}`}
        className={`mn-status mn-status-${record.publication}`}
      >
        <span />
        {publicationLabels[record.publication]}
      </span>
    </div>
  );
}
export default function MinutesApp({ user, authAvailable }: MinutesPageProps) {
  const router = useRouter();
  const handledRoute = useRef(false);
  const demo = !user;
  // The whole demo starts from one sample; saved demo changes replace it after the first render.
  const [initialDemo] = useState<DemoState | null>(() => (demo ? demoState() : null));
  const [workspaces, setWorkspaces] = useState<Workspace[]>(initialDemo?.workspaces || []);
  const [records, setRecords] = useState<MinutesRecord[]>(initialDemo?.records || []);
  const [workspaceId, setWorkspaceId] = useState(demo ? 'demo-org' : '');
  const [view, setView] = useState<View>('overview');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!demo);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [mobile, setMobile] = useState(false);
  const [workspaceMenu, setWorkspaceMenu] = useState(false);
  const [modal, setModal] = useState<
    'create' | 'workspace' | 'branch' | 'subspace' | 'invite' | 'permissions' | null
  >(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingRecord, setPendingRecord] = useState<{ workspaceId: string; recordId: string } | null>(null);
  const [taskProgress, setTaskProgress] = useState<{ actionId: string; userId: string; done: boolean }[]>([]);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [uploadLimits, setUploadLimits] = useState<(UploadLimits & { availableBytes: number }) | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [quotes, setQuotes] = useState<(QuoteItem & { workspaceId: string })[]>(
    initialDemo?.quotes.filter((quote) => quote.status === 'scheduled') || []
  );
  const [goals, setGoals] = useState<MinutesGoal[]>(initialDemo?.goals || []);
  const [demoAttachments, setDemoAttachments] = useState<DemoAttachment[]>(initialDemo?.attachments || []);
  const [demoTaskProgress, setDemoTaskProgress] = useState<DemoTaskProgress[]>(initialDemo?.taskProgress || []);
  const [demoActorId, setDemoActorId] = useState(DEMO_USER.id);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [memoriesLoading, setMemoriesLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState<RecordContent>(emptyContent);
  const [recordBranch, setRecordBranch] = useState('');
  const [recordSubspace, setRecordSubspace] = useState('');
  const [publishVisibility, setPublishVisibility] =
    useState<Visibility>('workspace');
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [newName, setNewName] = useState('');
  const [kind, setKind] = useState<WorkspaceKind>('organization');
  const [location, setLocation] = useState('');
  const [parentBranch, setParentBranch] = useState('');
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [managedMemberId, setManagedMemberId] = useState('');
  const [assignedRole, setAssignedRole] = useState<Role>('member');
  const [assignedBranches, setAssignedBranches] = useState<string[]>([]);
  const [assignedSubspaces, setAssignedSubspaces] = useState<Record<string, 'viewer' | 'editor' | 'admin'>>({});
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviteBranch, setInviteBranch] = useState('');
  const [inviteAccess, setInviteAccess] = useState<'viewer' | 'editor' | 'admin'>('viewer');
  const [inviteUrl, setInviteUrl] = useState('');
  const [invitations, setInvitations] = useState<InvitationSummary[]>([]);
  const workspace = workspaces.find((w) => w.id === workspaceId);
  // In the demo, "View as" lets visitors act as anyone in the sample workspace.
  const demoActor = demo ? workspace?.members.find((person) => person.userId === demoActorId) : undefined;
  const identity = user || (demoActor
    ? { id: demoActor.userId, name: demoActor.name, email: demoActor.email }
    : DEMO_USER);
  useEffect(() => {
    if (demo || !workspaceId) return;
    setQuotes([]);
    let active = true;
    fetch(`/api/minutes/quotes?workspaceId=${encodeURIComponent(workspaceId)}`)
      .then((response) => response.ok ? response.json() : { active: [], scheduled: [] })
      .then((data) => {
        if (!active) return;
        const all = [...(data.active || []), ...(data.scheduled || [])] as QuoteItem[];
        setQuotes(Array.from(new Map(all.map((quote) => [quote.id, { ...quote, workspaceId }])).values()));
      }).catch(() => {});
    return () => { active = false; };
  }, [demo, workspaceId]);
  useEffect(() => {
    if (demo || !workspaceId) return;
    setGoals([]);
    let active = true;
    fetch(`/api/minutes/goals?workspaceId=${encodeURIComponent(workspaceId)}`)
      .then((response) => response.ok ? response.json() : { goals: [] })
      .then((data) => { if (active) setGoals(data.goals || []); }).catch(() => {});
    return () => { active = false; };
  }, [demo, workspaceId]);
  const member = workspace ? membership(workspace, identity.id) : undefined;
  const managesInvitations =
    workspace?.kind !== undefined &&
    workspace.kind !== 'personal' &&
    !!member &&
    (isHeadquarters(member) ||
      (workspace.kind === 'organization' && workspace.branches.some((branch) => branchAccess(member, branch.id) === 'admin')) ||
      (workspace.kind === 'group' && (workspace.subspaces || []).some((space) => subspaceAccess(member, space.id) === 'admin')));
  const invitationRoles: Role[] = workspace && member
    ? isHeadquarters(member) ? assignableRoles(workspace.kind, member.role)
      : managesInvitations ? workspace.kind === 'group' ? ['member'] : ['member', 'secretary', 'branch_admin'] : []
    : [];
  const hierarchy = branchRows(workspace?.branches || []);
  const branchLabel = (id: string) =>
    branchTrail(workspace?.branches || [], id)
      .map((branch) => branch.name)
      .join(' / ') || 'Unknown branch';
  const subspaceLabel = (id: string) =>
    workspace?.subspaces?.find((space) => space.id === id)?.name || 'Subspace';
  const parentOptions = hierarchy.filter(
    ({ branch }) =>
      !editingBranchId ||
      !branchTrail(workspace?.branches || [], branch.id).some(
        (item) => item.id === editingBranchId
      )
  );
  // Demo reads apply the same permission rules as the server, for whoever the visitor is viewing as.
  const scoped = useMemo(
    () => records.filter((r) => r.workspaceId === workspaceId && (!demo || (!!member && canRead(r, member)))),
    [records, workspaceId, demo, member]
  );
  const scopedGoals = goals.filter((goal) => goal.workspaceId === workspaceId && (!demo || (!!member && canReadGoal(goal, member))));
  const scopedQuotes = quotes.filter((quote) => quote.workspaceId === workspaceId);
  const showingQuote = scopedQuotes.find((quote) => isShowing(quote));
  const active = scoped.filter((r) => r.publication !== 'archived');
  const pending = active.filter((r) => r.approval === 'pending');
  const selected = records.find((r) => r.id === selectedId);
  const recordAttachments: AttachmentItem[] = selected
    ? demo ? demoAttachments.filter((item) => item.recordId === selected.id) : attachments
    : [];
  useEffect(() => {
    setTaskProgress([]);
    setAttachments([]);
    if (!selectedId || !workspaceId) return;
    if (demo) {
      setTaskProgress(demoTaskProgress.filter((progress) => progress.recordId === selectedId));
      return;
    }
    let active = true;
    fetch(`/api/minutes/tasks?workspaceId=${encodeURIComponent(workspaceId)}&recordId=${encodeURIComponent(selectedId)}`)
      .then((response) => response.ok ? response.json() : { progress: [] })
      .then((data) => { if (active) setTaskProgress(data.progress || []); })
      .catch(() => {});
    fetch(`/api/minutes/attachments?workspaceId=${encodeURIComponent(workspaceId)}&recordId=${encodeURIComponent(selectedId)}`)
      .then((response) => response.ok ? response.json() : { attachments: [] })
      .then((data) => { if (active) { setAttachments(data.attachments || []); setUploadLimits(data.limits || null); } }).catch(() => {});
    return () => { active = false; };
    // Demo progress is read once per record; later toggles update both lists together.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, selectedId, workspaceId]);
  const tasks = active.flatMap((r) =>
    r.actions.map((a) => ({ ...a, record: r }))
  );
  const taskCompleted = (action: MinutesRecord['actions'][number]) => action.done ||
    !!action.assigneeIds?.length && action.assigneeIds.every((id) =>
      taskProgress.some((progress) => progress.actionId === action.id && progress.userId === id && progress.done));

  useEffect(() => {
    // Wait for saved demo data, so the URL can choose among the visitor's own demo workspaces.
    if (!router.isReady || loading || handledRoute.current || (demo && !ready)) return;
    handledRoute.current = true;
    if (
      typeof router.query.create === 'string' &&
      ['organization', 'group', 'personal'].includes(router.query.create)
    ) {
      setKind(router.query.create as WorkspaceKind);
      setModal('workspace');
    } else if (typeof router.query.space === 'string') {
      const found = workspaces.find((w) => w.kind === router.query.space);
      if (found) setWorkspaceId(found.id);
      else if (
        ['organization', 'group', 'personal'].includes(router.query.space)
      ) {
        setKind(router.query.space as WorkspaceKind);
        setModal('workspace');
      }
    }
    if (typeof router.query.view === 'string' && router.query.view in viewNames)
      setView(router.query.view as View);
    if (typeof router.query.workspaceId === 'string' && workspaces.some((space) => space.id === router.query.workspaceId)) {
      setWorkspaceId(router.query.workspaceId);
      if (typeof router.query.recordId === 'string')
        setPendingRecord({ workspaceId: router.query.workspaceId, recordId: router.query.recordId });
    }
  }, [router.isReady, router.query, loading, workspaces, demo, ready]);
  // Opens a record once its workspace's records have loaded (used by Memories and deep links).
  useEffect(() => {
    if (!pendingRecord || pendingRecord.workspaceId !== workspaceId) return;
    const found = records.find((record) => record.id === pendingRecord.recordId && record.workspaceId === workspaceId);
    if (found) {
      openRecord(found);
      setPendingRecord(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRecord, workspaceId, records]);

  useEffect(() => {
    if (!demo) return;
    try {
      const stored = localStorage.getItem(DEMO_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<DemoState>;
        if (Array.isArray(parsed.workspaces) && parsed.workspaces.length && Array.isArray(parsed.records)) {
          setWorkspaces(parsed.workspaces);
          setRecords(parsed.records);
          setWorkspaceId(parsed.workspaces[0].id);
          if (Array.isArray(parsed.goals)) setGoals(parsed.goals);
          if (Array.isArray(parsed.quotes)) setQuotes(parsed.quotes.filter((quote) => quote.status !== 'cancelled'));
          if (Array.isArray(parsed.attachments)) setDemoAttachments(parsed.attachments);
          if (Array.isArray(parsed.taskProgress)) setDemoTaskProgress(parsed.taskProgress);
        }
      }
      // Earlier demo formats are replaced by the richer sample.
      localStorage.removeItem('minutes-pilot-v1');
      localStorage.removeItem('minutes-demo-goals-v1');
    } catch {
      setError(
        'Saved demo data could not be loaded. You can still explore the sample workspace.'
      );
    }
    setReady(true);
  }, [demo]);
  useEffect(() => {
    if (!demo || !ready) return;
    try {
      const state: DemoState = {
        workspaces,
        records,
        goals,
        quotes: quotes.map((quote) => ({ ...quote, status: 'scheduled' })),
        attachments: demoAttachments,
        taskProgress: demoTaskProgress,
      };
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
    } catch {
      setError(
        'Your browser could not save these changes. Export important records before closing this tab.'
      );
    }
  }, [demo, ready, workspaces, records, goals, quotes, demoAttachments, demoTaskProgress]);
  // A demo persona only exists in its own workspace; fall back to the owner elsewhere.
  useEffect(() => {
    if (demo && workspace && !workspace.members.some((person) => person.userId === demoActorId))
      setDemoActorId(DEMO_USER.id);
  }, [demo, workspace, demoActorId]);
  useEffect(() => {
    if (demo) return;
    let cancelled = false;
    request('workspaces')
      .then((data) => {
        if (!cancelled) {
          setWorkspaces(data.workspaces);
          setWorkspaceId(data.workspaces[0]?.id || '');
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [demo]);
  useEffect(() => {
    if (demo || !workspaceId) return;
    let cancelled = false;
    setLoading(true);
    request(`records?workspaceId=${encodeURIComponent(workspaceId)}`)
      .then((data) => {
        if (!cancelled) setRecords(data.records);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [demo, workspaceId]);
  const invitationViews = ['members', 'branches', 'subspaces'].includes(view);
  useEffect(() => {
    setInvitations([]);
    if (!managesInvitations || !invitationViews) return;
    if (demo) {
      setInvitations(demoInvitationsFor(workspaceId).map((item) => ({
        id: `demo-invitation-${item.email}`,
        email: item.email,
        role: item.role,
        branchIds: item.branchIds,
        subspaceGrants: item.subspaceGrants,
        expiresAt: new Date(Date.now() + item.days * 86400000).toISOString(),
        createdAt: new Date(Date.now() - (7 - item.days) * 86400000).toISOString(),
        canRevoke: true,
      })));
      return;
    }
    let cancelled = false;
    request(`invitations?workspaceId=${encodeURIComponent(workspaceId)}`)
      .then((data) => {
        if (!cancelled) setInvitations(data.invitations);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [demo, managesInvitations, invitationViews, workspaceId]);
  // Memories span every workspace; the server applies each record's current read rules.
  useEffect(() => {
    if (demo || view !== 'memories') return;
    let cancelled = false;
    setMemoriesLoading(true);
    request('media')
      .then((data) => { if (!cancelled) setMemories(data.media || []); })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setMemoriesLoading(false); });
    return () => { cancelled = true; };
  }, [demo, view]);
  const demoMemories: MemoryItem[] = demo
    ? demoAttachments.filter((item) => item.shareInMemories && isMedia(item.mime)).flatMap((item) => {
        const space = workspaces.find((entry) => entry.id === item.workspaceId);
        const record = records.find((entry) => entry.id === item.recordId);
        const person = space && membership(space, identity.id);
        if (!space || !record || !person || !canRead(record, person)) return [];
        return [{ id: item.id, workspaceId: space.id, workspaceName: space.name, recordId: record.id, recordTitle: record.title,
          recordDate: record.date, filename: item.filename, mime: item.mime, caption: item.caption, src: item.src }];
      }).sort((a, b) => b.recordDate.localeCompare(a.recordDate))
    : [];
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(timeout);
  }, [notice]);

  const filtered = active
    .filter((r) => {
      if (
        view === 'drafts' &&
        (r.authorId !== identity.id || r.publication !== 'draft')
      )
        return false;
      if (view === 'approvals' && r.approval !== 'pending') return false;
      if (filter === 'published' && r.publication !== 'published') return false;
      if (filter === 'drafts' && r.publication !== 'draft') return false;
      if (filter === 'review' && r.approval !== 'pending') return false;
      return (
        (branchFilter === 'all' || r.branchId === branchFilter) &&
        `${r.title} ${r.authorName} ${r.discussion}`
          .toLowerCase()
          .includes(query.toLowerCase())
      );
    })
    .sort((a, b) => b.date.localeCompare(a.date));
  function navigate(next: View) {
    setView(next);
    setQuery('');
    setFilter('all');
    setBranchFilter('all');
    setMobile(false);
  }
  function switchWorkspace(id: string) {
    setWorkspaceId(id);
    setWorkspaceMenu(false);
    navigate('overview');
    setSelectedId(null);
  }
  function openCreate(spaceId?: string) {
    if (!workspace) {
      setModal('workspace');
      return;
    }
    if (
      !member ||
      (!isHeadquarters(member) &&
        !workspace.branches.some((branch) => canCreate(member, branch.id)) &&
        !member.subspaceGrants?.some((grant) => canCreate(member, null, grant.subspaceId)))
    ) {
      setNotice(
        'Your role can view records. Ask a workspace administrator for permission to create them.'
      );
      return;
    }
    setContent(emptyContent());
    setRecordBranch(
      member && !isHeadquarters(member) ? workspace.branches.find((branch) => canCreate(member, branch.id))?.id || '' : ''
    );
    setRecordSubspace(member && !isHeadquarters(member)
      ? member.subspaceGrants?.find((grant) => canCreate(member, null, grant.subspaceId))?.subspaceId || ''
      : '');
    // Starting from a branch or subspace pre-selects it.
    if (spaceId && workspace.branches.some((branch) => branch.id === spaceId)) {
      setRecordBranch(spaceId);
      setRecordSubspace('');
    } else if (spaceId && workspace.subspaces?.some((space) => space.id === spaceId)) {
      setRecordSubspace(spaceId);
      setRecordBranch('');
    }
    setQueuedFiles([]);
    setEditing(false);
    setModal('create');
    setError('');
  }
  function openRecord(record: MinutesRecord) {
    setSelectedId(record.id);
    setPublishVisibility(record.visibility);
    setReviewFeedback('');
    setEditing(false);
  }
  const closeDialog = useCallback(() => {
    setQueuedFiles([]);
    setModal(null);
    setSelectedId(null);
    setEditing(false);
    setInviteUrl('');
    setEditingBranchId(null);
    setReviewFeedback('');
  }, []);
  function startModal(value: 'workspace' | 'branch' | 'invite') {
    if (value === 'invite') {
      setInviteRole('member');
      // Subspace administrators can only invite into a subspace they run, so start on one.
      setInviteBranch(workspace?.kind === 'group' && member && !isHeadquarters(member)
        ? (workspace.subspaces || []).find((space) => subspaceAccess(member, space.id) === 'admin')?.id || ''
        : '');
      setInviteAccess('viewer');
      setInviteEmail('');
    }
    setNewName('');
    setLocation('');
    setParentBranch('');
    setEditingBranchId(null);
    setInviteUrl('');
    setModal(value);
    setWorkspaceMenu(false);
  }
  function editBranch(branch: Branch) {
    setEditingBranchId(branch.id);
    setNewName(branch.name);
    setLocation(branch.location);
    setParentBranch(branch.parentId || '');
    setError('');
    setModal('branch');
  }
  function editMember(target: Member) {
    setManagedMemberId(target.userId);
    setAssignedRole(target.role);
    setAssignedBranches([...target.branchIds]);
    setAssignedSubspaces(Object.fromEntries((target.subspaceGrants || []).map((grant) => [grant.subspaceId, grant.access])));
    setError('');
    setModal('permissions');
  }
  async function saveMember(event: FormEvent) {
    event.preventDefault();
    if (!workspace || !member) return;
    await run(async () => {
      const target = workspace.members.find(
        (item) => item.userId === managedMemberId
      );
      if (!target || !canManageMember(member, target, assignedRole))
        throw new Error('You cannot grant this access.');
      const assignment = validateAssignment(
        workspace,
        assignedRole,
        assignedBranches
      );
      const updated = demo
        ? { ...target, ...assignment, subspaceGrants: Object.entries(assignedSubspaces).map(([subspaceId, access]) => ({ subspaceId, access })) }
        : (
            await request('members', 'PATCH', {
              workspaceId,
              userId: target.userId,
              ...assignment,
              subspaceGrants: Object.entries(assignedSubspaces).map(([subspaceId, access]) => ({ subspaceId, access })),
            })
          ).member;
      setWorkspaces((all) =>
        all.map((item) =>
          item.id === workspaceId
            ? {
                ...item,
                members: item.members.map((entry) =>
                  entry.userId === updated.userId ? updated : entry
                ),
              }
            : item
        )
      );
      setModal(null);
      setNotice(
        'Member access updated. Parent assignments do not grant child access.'
      );
    });
  }
  async function run(operation: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await operation();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Unable to complete this action.'
      );
    } finally {
      setBusy(false);
    }
  }
  /** After a 409, show the stored version so the next attempt uses its current revision. */
  async function reloadAfterConflict(
    error: unknown,
    id: string
  ): Promise<never> {
    if (demo || !(error instanceof RequestError) || error.status !== 409)
      throw error;
    let latest: MinutesRecord;
    try {
      latest = (
        await request(
          `records?workspaceId=${encodeURIComponent(workspaceId)}&id=${encodeURIComponent(id)}`
        )
      ).record;
    } catch (reloadError) {
      if (reloadError instanceof RequestError && reloadError.status === 404) {
        setRecords((all) => all.filter((r) => r.id !== id));
        closeDialog();
        throw new Error('This record is no longer available to you.');
      }
      throw error;
    }
    setRecords((all) => all.map((r) => (r.id === id ? latest : r)));
    setPublishVisibility(latest.visibility);
    throw new Error(
      editing
        ? `Someone else saved revision ${latest.revision} while you were editing. Your text is still here. Saving again replaces their changes (both versions stay in history); close the editor first to review theirs.`
        : `This record changed and now shows revision ${latest.revision}. Review the latest version before trying again.`
    );
  }
  const allowedTypes = [...MEDIA_MIME, ...DOCUMENT_MIME];
  const limitText = `Images, PDFs, text and Word files up to 25 MB; videos up to ${
    uploadLimits ? formatMegabytes(uploadLimits.videoBytes) : demo ? '50 MB in the demo' : '150 MB'
  }.`;
  /** Uploads files to a saved record. Runs inside an existing operation (no busy guard). */
  async function uploadInto(record: MinutesRecord, files: File[], share: boolean) {
    for (const file of files) {
      if (!allowedTypes.includes(file.type))
        throw new Error(`${file.name}: choose an image, MP4/MOV/WebM video, PDF, text or Word file.`);
      const shareThis = share && isMedia(file.type);
      if (demo) {
        // Demo files stay in this browser (IndexedDB), with a smaller limit.
        if (file.size > (file.type.startsWith('video/') ? 50 : 25) * 1048576)
          throw new Error(`${file.name} is ${fileSize(file.size)} — too large for the demo. Sign in to upload larger videos.`);
        const id = crypto.randomUUID();
        await saveDemoFile(id, file);
        setDemoAttachments((all) => [...all, {
          id, recordId: record.id, workspaceId: record.workspaceId, filename: file.name, mime: file.type,
          size: file.size, createdAt: new Date().toISOString(), shareInMemories: shareThis,
        }]);
        continue;
      }
      if (uploadLimits) {
        const byType = typeLimit(file.type, uploadLimits);
        const allowed = Math.min(byType, uploadLimits.availableBytes);
        // Check here so a too-large video fails in a second, not after minutes of uploading.
        if (file.size > allowed)
          throw new Error(allowed < byType
            ? `Not enough file storage left: ${formatMegabytes(allowed)} available.`
            : `${file.name} is ${fileSize(file.size)}. The limit for ${file.type.startsWith('video/') ? 'videos' : 'this file type'} is ${formatMegabytes(byType)}.`);
      }
      const form = new FormData();
      form.append('file', file);
      setUploadProgress(0);
      try {
        const { status, data } = await uploadWithProgress(
          `/api/attachments?workspaceId=${encodeURIComponent(record.workspaceId)}&recordId=${encodeURIComponent(record.id)}&shareInMemories=${shareThis}`,
          form, setUploadProgress);
        if (status === 408)
          throw new Error('The upload took longer than the server allows (about 5 minutes). Try a shorter video or a faster connection.');
        if (status !== 201 || !data?.attachment) throw new Error(data?.error || 'Upload failed.');
        const added = data.attachment;
        setAttachments((all) => [added, ...all]);
        setUploadLimits((current) => current && { ...current, availableBytes: Math.max(0, current.availableBytes - added.size) });
      } finally {
        setUploadProgress(null);
      }
    }
  }
  function uploadFiles(record: MinutesRecord, files: File[], share: boolean) {
    run(async () => {
      await uploadInto(record, files, share);
      setNotice(files.length === 1 ? `${files[0].name} attached.` : `${files.length} files attached.`);
    });
  }
  /** Memories and the profile can open a record in another workspace. */
  function openRecordIn(targetWorkspaceId: string, recordId: string) {
    if (targetWorkspaceId !== workspaceId) {
      setWorkspaceId(targetWorkspaceId);
      setSelectedId(null);
    }
    setView('overview');
    setPendingRecord({ workspaceId: targetWorkspaceId, recordId });
  }
  async function resetDemo() {
    const fresh = demoState();
    setWorkspaces(fresh.workspaces);
    setRecords(fresh.records);
    setGoals(fresh.goals);
    setQuotes(fresh.quotes);
    setDemoAttachments(fresh.attachments);
    setDemoTaskProgress(fresh.taskProgress);
    setDemoActorId(DEMO_USER.id);
    await clearDemoFiles().catch(() => {});
    switchWorkspace('demo-org');
    setNotice('Demo reset to the original sample.');
  }
  const viewContext: ViewContext | null = workspace
    ? {
        demo,
        identity,
        workspace,
        member,
        busy,
        run,
        notify: setNotice,
        updateWorkspace: (update) => setWorkspaces((all) => all.map((item) => (item.id === workspace.id ? update(item) : item))),
      }
    : null;
  async function saveRecord(event: FormEvent) {
    event.preventDefault();
    if (!workspace || !member) return;
    await run(async () => {
      if (!content.title.trim()) throw new Error('Add a title before saving.');
      let record: MinutesRecord;
      const now = new Date().toISOString();
      if (editing && selected) {
        if (!canAct(selected, member, 'save'))
          throw new Error('This record can no longer be edited.');
        record = demo
          ? {
              ...selected,
              ...workflowChanges(selected, member, 'save', { content }),
              updatedAt: now,
              revision: selected.revision + 1,
              history: [...selected.history],
            }
          : (
              await request('records', 'PATCH', {
                workspaceId,
                id: selected.id,
                action: 'save',
                content,
                revision: selected.revision,
              }).catch((e) => reloadAfterConflict(e, selected.id))
            ).record;
        if (demo)
          record.history.push(historyEvent(record, identity, 'save', now));
        setRecords((all) => all.map((r) => (r.id === record.id ? record : r)));
      } else {
        if (!canCreate(member, recordBranch || null, recordSubspace || null))
          throw new Error('You cannot create a record in this branch.');
        record = demo
          ? {
              ...content,
              id: crypto.randomUUID(),
              workspaceId,
              branchId: recordBranch || null,
              subspaceId: recordSubspace || null,
              authorId: identity.id,
              authorName: identity.name,
              visibility: recordBranch ? 'branch' : recordSubspace ? 'subspace' : 'private',
              approval: 'draft',
              publication: 'draft',
              createdAt: now,
              updatedAt: now,
              revision: 1,
              history: [],
              reviewNote: '',
            }
          : (
              await request('records', 'POST', {
                workspaceId,
                branchId: recordBranch || null,
                subspaceId: recordSubspace || null,
                content,
              })
            ).record;
        if (demo)
          record.history.push(
            historyEvent(record, identity, 'Created draft', now)
          );
        setRecords((all) => [record, ...all]);
      }
      setModal(null);
      setEditing(false);
      setSelectedId(record.id);
      setPublishVisibility(record.visibility);
      // Files chosen in the editor are attached once the record exists.
      const files = queuedFiles;
      setQueuedFiles([]);
      if (files.length) {
        try {
          await uploadInto(record, files, true);
        } catch (uploadError) {
          throw new Error(`Your draft was saved, but a file was not attached: ${uploadError instanceof Error ? uploadError.message : 'upload failed'}`);
        }
      }
      setNotice(files.length ? `Draft saved with ${files.length} ${files.length === 1 ? 'file' : 'files'}.` : 'Your draft has been saved.');
    });
  }
  async function recordAction(action: RecordAction) {
    if (!selected || !member) return;
    await run(async () => {
      if (!canAct(selected, member, action))
        throw new Error('You cannot perform this action.');
      let record: MinutesRecord;
      if (!demo)
        record = (
          await request('records', 'PATCH', {
            workspaceId,
            id: selected.id,
            action,
            revision: selected.revision,
            ...(action === 'set_visibility'
              ? { visibility: publishVisibility }
              : {}),
            ...(action === 'request_changes' ? { note: reviewFeedback } : {}),
          }).catch((e) => reloadAfterConflict(e, selected.id))
        ).record;
      else {
        const now = new Date().toISOString();
        const changes = workflowChanges(selected, member, action, {
          visibility:
            action === 'set_visibility' ? publishVisibility : undefined,
          note: reviewFeedback,
        });
        record = {
          ...selected,
          ...changes,
          updatedAt: now,
          revision: selected.revision + 1,
          history: [...selected.history],
        };
        record.history.push(
          historyEvent(
            record,
            identity,
            action,
            now,
            action === 'request_changes' ? changes.reviewNote : undefined
          )
        );
      }
      setRecords((all) => all.map((r) => (r.id === record.id ? record : r)));
      setPublishVisibility(record.visibility);
      setReviewFeedback('');
      setNotice(
        action === 'submit'
          ? 'Sent to headquarters for review.'
          : action === 'publish'
            ? `Published · ${visibilityLabels[record.visibility]}`
            : action === 'set_visibility'
              ? 'Audience updated. Approval and publication are unchanged.'
              : 'Record updated.'
      );
    });
  }
  async function createWorkspace(event: FormEvent) {
    event.preventDefault();
    await run(async () => {
      const created: Workspace = demo
        ? {
            id: crypto.randomUUID(),
            name: newName.trim(),
            kind,
            members: [
              {
                userId: identity.id,
                name: identity.name,
                email: identity.email,
                role: 'owner',
                branchIds: [],
              },
            ],
            branches: [],
            createdAt: new Date().toISOString(),
          }
        : (await request('workspaces', 'POST', { name: newName, kind }))
            .workspace;
      setWorkspaces((all) => [...all, created]);
      switchWorkspace(created.id);
      setModal(null);
      setNotice('Your workspace is ready.');
    });
  }
  async function createBranch(event: FormEvent) {
    event.preventDefault();
    if (!workspace) return;
    await run(async () => {
      const proposed = validateBranchChange(workspace.branches, {
        id: editingBranchId || crypto.randomUUID(),
        name: newName,
        location,
        parentId: parentBranch || null,
      });
      const result = demo
        ? {
            branch: proposed,
            branchRevision: (workspace.branchRevision || 0) + 1,
          }
        : await request('branches', editingBranchId ? 'PATCH' : 'POST', {
            workspaceId,
            ...(editingBranchId ? { id: editingBranchId } : {}),
            name: newName,
            location,
            parentId: parentBranch || null,
            branchRevision: workspace.branchRevision || 0,
          });
      const { branch, branchRevision } = result;
      setWorkspaces((all) =>
        all.map((w) =>
          w.id === workspaceId
            ? {
                ...w,
                branchRevision,
                branches: editingBranchId
                  ? w.branches.map((item) =>
                      item.id === editingBranchId ? branch : item
                    )
                  : [...w.branches, branch],
              }
            : w
        )
      );
      setModal(null);
      setNotice(
        editingBranchId
          ? 'Branch updated. Membership and record access stay scoped to the same branch.'
          : 'Branch created.'
      );
      setEditingBranchId(null);
    });
  }
  async function createInvite(event: FormEvent) {
    event.preventDefault();
    await run(async () => {
      // In groups, the second choice is a subspace; in organizations, a branch.
      const subspaceGrants = workspace?.kind === 'group' && inviteBranch
        ? [{ subspaceId: inviteBranch, access: inviteAccess }] : [];
      const branchIds = workspace?.kind === 'organization' && inviteBranch ? [inviteBranch] : [];
      if (demo) {
        const email = inviteEmail.trim().toLowerCase();
        if (workspace?.members.some((person) => person.email.toLowerCase() === email))
          throw new Error('This person is already a member.');
        const name = email.split('@')[0].split(/[._-]+/).filter(Boolean)
          .map((part) => part[0].toUpperCase() + part.slice(1)).join(' ') || email;
        setWorkspaces((all) => all.map((space) => space.id !== workspaceId ? space : {
          ...space,
          members: [...space.members, {
            userId: `demo-${crypto.randomUUID()}`, name, email, role: inviteRole as Role, branchIds,
            ...(subspaceGrants.length ? { subspaceGrants } : {}),
          }],
        }));
        setModal(null);
        setNotice(`${name} joined. In a real workspace they get a private link that expires in 7 days.`);
        return;
      }
      const result = await request('invitations', 'POST', {
        workspaceId,
        email: inviteEmail,
        role: inviteRole,
        branchIds,
        ...(subspaceGrants.length ? { subspaceGrants } : {}),
      });
      setInviteUrl(result.url);
      // Reissuing replaces the person's earlier link on the server, so mirror that here.
      const created: InvitationSummary = result.invitation;
      setInvitations((all) => [
        ...all.filter((item) => item.email !== created.email),
        created,
      ]);
    });
  }
  async function revokeInvitation(invitation: InvitationSummary) {
    await run(async () => {
      await request('invitations', 'POST', {
        workspaceId,
        action: 'revoke',
        invitationId: invitation.id,
      });
      setInvitations((all) => all.filter((item) => item.id !== invitation.id));
      setNotice(
        `Invitation for ${invitation.email} revoked. Its link no longer works.`
      );
    });
  }
  function exportRecord(record: MinutesRecord) {
    const markdown = `# ${record.title}\n\n${formatDate(record.date, true)} · ${record.venue}\n\nApproval: ${approvalLabels[record.approval]} | Publication: ${publicationLabels[record.publication]} | Visibility: ${visibilityLabels[record.visibility]}\n\n## Attendees\n${record.attendees}\n\n## Agenda\n${record.agenda}\n\n## Discussion\n${record.discussion}\n\n## Decisions\n${record.decisions}\n\n## Action items\n${record.actions.map((a) => `- [${a.done ? 'x' : ' '}] ${a.title} — ${a.assignee} (${a.dueDate || 'No due date'})`).join('\n')}\n\nNext meeting: ${record.nextMeeting || 'Not scheduled'}\n`;
    const url = URL.createObjectURL(
      new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${record.title.replace(/[^a-z0-9]/gi, '-').slice(0, 80)}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  }
  const navigation: [View, typeof FiGrid][] = [
    ['overview', FiGrid],
    ['records', FiFileText],
    ['drafts', FiEdit3],
    ['approvals', FiCheckCircle],
    ['memories', FiHeart],
    ['quotes', FiMessageCircle],
  ];
  const management: [View, typeof FiGrid][] = [
    ['branches', FiLayers],
    ['subspaces', FiLayers],
    ['members', FiUsers],
    ['actions', FiCheckCircle],
    ['goals', FiTarget],
    ['archive', FiArchive],
  ];

  function recordTable(items: MinutesRecord[], overview = false) {
    return (
      <div className="mn-table-wrap">
        <table className="mn-table">
          <thead>
            <tr>
              <th>Record name</th>
              <th>Branch</th>
              <th>Date</th>
              <th>Approval / publication</th>
              <th>Visibility</th>
              <th>
                <span className="mn-sr-only">Open record</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.slice(0, overview ? 5 : items.length).map((record) => {
              const VisibilityIcon = icons[record.visibility];
              return (
                <tr key={record.id} onClick={() => openRecord(record)}>
                  <td>
                    <button
                      className="mn-record-link"
                      onClick={(e) => {
                        e.stopPropagation();
                        openRecord(record);
                      }}
                    >
                      <span
                        className={`mn-document-icon ${record.type === 'event' ? 'mn-event-icon' : ''}`}
                      >
                        {record.type === 'event' ? (
                          <FiBookOpen />
                        ) : (
                          <FiFileText />
                        )}
                      </span>
                      <span>
                        <strong>{record.title}</strong>
                        <small>
                          {record.authorName} <span>·</span>{' '}
                          {record.type === 'meeting'
                            ? 'Meeting minutes'
                            : 'Event record'}
                        </small>
                      </span>
                    </button>
                  </td>
                  <td>
                    <span className="mn-branch-tag">
                      {workspace?.branches.find((b) => b.id === record.branchId)
                        ?.name ||
                        (workspace?.kind === 'organization'
                          ? 'Headquarters'
                          : '—')}
                    </span>
                  </td>
                  <td className="mn-date-cell">{formatDate(record.date)}</td>
                  <td>
                    <Status record={record} />
                  </td>
                  <td>
                    <span className="mn-visibility">
                      <VisibilityIcon />
                      {visibilityLabels[record.visibility]}
                    </span>
                  </td>
                  <td>
                    <button
                      className="mn-icon-button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openRecord(record);
                      }}
                      aria-label={`Open ${record.title}`}
                    >
                      <FiMoreHorizontal />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!items.length && (
          <div className="mn-empty">
            <FiFolder />
            <h3>
              {query ? 'No matching records' : 'A fresh page for your records'}
            </h3>
            <p>
              {query
                ? 'Try a different title, author, or keyword.'
                : 'Create your first minutes and keep the important details together.'}
            </p>
            {!query && (
              <button className="mn-button mn-primary" onClick={() => openCreate()}>
                <FiPlus />
                Create a record
              </button>
            )}
          </div>
        )}
      </div>
    );
  }
  const editor = (
    <form onSubmit={saveRecord} className="mn-editor">
      <div className="mn-form-grid">
        <label className="mn-span-2">
          Record title
          <input
            required
            maxLength={200}
            autoFocus
            value={content.title}
            onChange={(e) => setContent({ ...content, title: e.target.value })}
            placeholder="e.g. Monthly branch meeting"
          />
        </label>
        <label>
          Record type
          <select
            value={content.type}
            onChange={(e) =>
              setContent({
                ...content,
                type: e.target.value as RecordContent['type'],
              })
            }
          >
            <option value="meeting">Meeting minutes</option>
            <option value="event">Event / historical record</option>
          </select>
        </label>
        <label>
          Date
          <input
            type="date"
            required
            value={content.date}
            onChange={(e) => setContent({ ...content, date: e.target.value })}
          />
        </label>
        {!editing && workspace?.kind === 'organization' && (
          <label>
            Branch
            <select
              value={recordBranch}
              onChange={(e) => setRecordBranch(e.target.value)}
            >
              {member && isHeadquarters(member) && (
                <option value="">Headquarters</option>
              )}
              {workspace.branches
                .filter(
                  (b) =>
                    member &&
                    !isHeadquarters(member) && canCreate(member, b.id)
                )
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {branchLabel(b.id)}
                  </option>
                ))}
            </select>
          </label>
        )}
        {!editing && workspace?.kind === 'group' && (
          <label>Record space
            <select value={recordSubspace} onChange={(e) => setRecordSubspace(e.target.value)}>
              {member && isHeadquarters(member) && <option value="">Whole group</option>}
              {(workspace.subspaces || []).filter((space) => member && canCreate(member, null, space.id)).map((space) =>
                <option key={space.id} value={space.id}>{space.name}</option>)}
            </select>
          </label>
        )}
        <label>
          Venue
          <input
            value={content.venue}
            maxLength={300}
            onChange={(e) => setContent({ ...content, venue: e.target.value })}
            placeholder="Location or meeting link"
          />
        </label>
        <label>
          Chairperson
          <input
            value={content.chairperson}
            maxLength={200}
            onChange={(e) =>
              setContent({ ...content, chairperson: e.target.value })
            }
          />
        </label>
        <label>
          Secretary
          <input
            value={content.secretary}
            maxLength={200}
            onChange={(e) =>
              setContent({ ...content, secretary: e.target.value })
            }
          />
        </label>
        <label className="mn-span-2">
          Attendees
          <input
            value={content.attendees}
            maxLength={4000}
            onChange={(e) =>
              setContent({ ...content, attendees: e.target.value })
            }
            placeholder="Separate names with commas"
          />
        </label>
        {(['agenda', 'discussion', 'decisions'] as const).map((field) => (
          <label className="mn-span-2" key={field}>
            {field === 'discussion'
              ? 'Discussion & notes'
              : field[0].toUpperCase() + field.slice(1)}
            <textarea
              rows={field === 'discussion' ? 6 : 3}
              maxLength={field === 'discussion' ? 50000 : 12000}
              value={content[field]}
              onChange={(e) =>
                setContent({ ...content, [field]: e.target.value })
              }
              placeholder={
                field === 'decisions'
                  ? 'What was agreed or resolved?'
                  : field === 'agenda'
                    ? 'What will be discussed?'
                    : 'Capture the details that matter…'
              }
            />
          </label>
        ))}
      </div>
      <div className="mn-form-section">
        <div className="mn-section-title">
          <h3>Action items</h3>
          <button
            type="button"
            className="mn-text-button"
            onClick={() =>
              setContent({
                ...content,
                actions: [
                  ...content.actions,
                  {
                    id: crypto.randomUUID(),
                    title: '',
                    assignee: '',
                    dueDate: '',
                    done: false,
                  },
                ],
              })
            }
          >
            <FiPlus />
            Add item
          </button>
        </div>
        {content.actions.map((a, index) => (
          <div className="mn-action-input" key={a.id}>
            <input
              required
              aria-label={`Action item ${index + 1}`}
              placeholder="What needs to happen?"
              value={a.title}
              onChange={(e) =>
                setContent({
                  ...content,
                  actions: content.actions.map((item, i) =>
                    i === index ? { ...item, title: e.target.value } : item
                  ),
                })
              }
            />
            <label>Assignees
              <select multiple aria-label={`Assignees ${index + 1}`} value={a.assigneeIds || []}
                onChange={(event) => {
                  const ids = Array.from(event.target.selectedOptions, (option) => option.value);
                  setContent({ ...content, actions: content.actions.map((item, i) => i === index
                    ? { ...item, assigneeIds: ids, assignee: workspace?.members.filter((person) => ids.includes(person.userId)).map((person) => person.name).join(', ') || '' }
                    : item) });
                }}>
                {workspace?.members.filter((person) => !recordBranch || isHeadquarters(person) || person.branchIds.includes(recordBranch))
                  .filter((person) => !recordSubspace || isHeadquarters(person) || person.subspaceGrants?.some((grant) => grant.subspaceId === recordSubspace))
                  .map((person) => <option key={person.userId} value={person.userId}>{person.name}</option>)}
              </select>
              {a.assignee && !a.assigneeIds?.length && <small>Earlier assignment: {a.assignee}</small>}
            </label>
            <input
              aria-label={`Due date ${index + 1}`}
              type="date"
              value={a.dueDate}
              onChange={(e) =>
                setContent({
                  ...content,
                  actions: content.actions.map((item, i) =>
                    i === index ? { ...item, dueDate: e.target.value } : item
                  ),
                })
              }
            />
            <button
              type="button"
              aria-label="Remove action item"
              className="mn-icon-button"
              onClick={() =>
                setContent({
                  ...content,
                  actions: content.actions.filter((_, i) => i !== index),
                })
              }
            >
              <FiX />
            </button>
            <label className="mn-action-complete">
              <input
                type="checkbox"
                checked={a.done}
                onChange={(e) =>
                  setContent({
                    ...content,
                    actions: content.actions.map((item, i) =>
                      i === index ? { ...item, done: e.target.checked } : item
                    ),
                  })
                }
              />
              Completed
            </label>
          </div>
        ))}
      </div>
      <label>
        Next meeting
        <input
          type="date"
          value={content.nextMeeting}
          onChange={(e) =>
            setContent({ ...content, nextMeeting: e.target.value })
          }
        />
      </label>
      <fieldset className="mn-editor-files">
        <legend><FiPaperclip /> Attachments</legend>
        <p>Photos, videos, PDFs, text or Word files. They are attached when you save; photos and videos are also shared to Memories.</p>
        <label className="mn-file-picker">
          <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,.mov,video/webm,application/pdf,text/plain,.docx"
            onChange={(event) => {
              const files = Array.from(event.target.files || []);
              event.target.value = '';
              setQueuedFiles((all) => [...all, ...files]);
            }} />
          <span><FiPaperclip /> Choose files</span>
        </label>
        {!!queuedFiles.length && (
          <ul>
            {queuedFiles.map((file, index) => (
              <li key={`${file.name}-${index}`}>
                <span>{file.name}<small>{fileSize(file.size)}</small></span>
                <button type="button" className="mn-icon-button" aria-label={`Remove ${file.name}`}
                  onClick={() => setQueuedFiles((all) => all.filter((_, position) => position !== index))}>
                  <FiX />
                </button>
              </li>
            ))}
          </ul>
        )}
      </fieldset>
      <div className="mn-dialog-footer">
        <p>
          <FiLock />
          Saved as a restricted draft
        </p>
        <button
          type="button"
          className="mn-button mn-secondary"
          onClick={closeDialog}
        >
          Cancel
        </button>
        <button className="mn-button mn-primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save draft'}
        </button>
      </div>
    </form>
  );

  return (
    <>
      <Head>
        <title>Minutes — Your shared memory</title>
        <meta
          name="description"
          content="A thoughtful home for your meetings, decisions, and shared history. Create minutes, manage branches, and publish with confidence."
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <div className="mn-app">
        <a className="mn-skip" href="#minutes-main">
          Skip to content
        </a>
        {mobile && (
          <button
            className="mn-sidebar-backdrop"
            onClick={() => setMobile(false)}
            aria-label="Close navigation"
          />
        )}
        <aside className={`mn-sidebar ${mobile ? 'mn-sidebar-open' : ''}`}>
          <button
            className="mn-brand"
            onClick={() => navigate('overview')}
            aria-label="Minutes home"
          >
            <span className="mn-logo">
              <FiBookOpen />
            </span>
            minutes<span className="mn-brand-dot">.</span>
          </button>
          <div className="mn-workspace-container">
            <button
              className="mn-workspace-select"
              onClick={() => setWorkspaceMenu(!workspaceMenu)}
              aria-expanded={workspaceMenu}
            >
              <span className="mn-workspace-avatar">
                {initials(workspace?.name || 'New workspace')}
              </span>
              <span>
                <strong>{workspace?.name || 'Your workspace'}</strong>
                <small>
                  {workspace?.kind === 'organization'
                    ? 'Organization workspace'
                    : workspace?.kind === 'group'
                      ? 'Family & group workspace'
                      : 'Personal workspace'}
                </small>
              </span>
              <FiChevronDown />
            </button>
            {workspaceMenu && (
              <div className="mn-workspace-menu">
                {workspaces.map((w) => (
                  <button key={w.id} onClick={() => switchWorkspace(w.id)}>
                    <span>{w.name}</span>
                    {w.id === workspaceId && <FiCheck />}
                  </button>
                ))}
                <button onClick={() => startModal('workspace')}>
                  <FiPlus />
                  Create workspace
                </button>
              </div>
            )}
          </div>
          <div className="mn-nav-label">WORKSPACE</div>
          <nav aria-label="Workspace navigation">
            {navigation.map(([item, Icon]) => (
              <button
                key={item}
                className={`mn-nav-item ${view === item ? 'mn-active' : ''}`}
                onClick={() => navigate(item)}
              >
                <Icon />
                <span>{viewNames[item]}</span>
                {item === 'approvals' && pending.length > 0 && (
                  <b>{pending.length}</b>
                )}
              </button>
            ))}
          </nav>
          <div className="mn-nav-label">MANAGE</div>
          <nav aria-label="Management navigation">
            {management
              .filter(
                ([item]) =>
                  (item !== 'branches' || workspace?.kind === 'organization') &&
                  (item !== 'subspaces' || workspace?.kind === 'group')
              )
              .map(([item, Icon]) => (
                <button
                  key={item}
                  className={`mn-nav-item ${view === item ? 'mn-active' : ''}`}
                  onClick={() => navigate(item)}
                >
                  <Icon />
                  <span>{viewNames[item]}</span>
                </button>
              ))}
          </nav>
          <div className="mn-sidebar-bottom">
            <div className="mn-memory-card">
              <span>
                <FiShield />A lasting record.
              </span>
              <p>
                Every decision has a story.
                <br />
                Keep yours in one place.
              </p>
              <button onClick={() => openCreate()}>
                Capture a moment <FiPlus />
              </button>
            </div>
            <button
              className={`mn-nav-item ${view === 'settings' ? 'mn-active' : ''}`}
              onClick={() => navigate('settings')}
            >
              <FiSettings />
              Workspace settings
            </button>
            <button
              className="mn-nav-item"
              onClick={() =>
                setNotice(
                  'Start with a record, save a draft, then submit it for headquarters review. Approved records can be published to your chosen audience.'
                )
              }
            >
              <FiHelpCircle />
              Quick guide
            </button>
            <div className="mn-profile">
              <button className="mn-avatar" onClick={() => navigate('profile')} aria-label="Open your profile">{initials(identity.name)}</button>
              <span>
                <strong>{identity.name}</strong>
                <small>
                  {demo && identity.id === DEMO_USER.id
                    ? 'Exploring the demo'
                    : roleLabels[member?.role || 'member']}
                </small>
              </span>
              {user ? (
                <SignOutButton className="mn-icon-button">
                  <FiLogOut />
                </SignOutButton>
              ) : (
                <span className="mn-demo-chip">DEMO</span>
              )}
            </div>
          </div>
        </aside>
        <div className="mn-main-shell">
          <header className="mn-topbar">
            <div className="mn-breadcrumb">
              <button
                className="mn-icon-button mn-mobile-toggle"
                onClick={() => setMobile(true)}
                aria-label="Open navigation"
              >
                <FiMenu />
              </button>
              <span>Workspace</span>
              <FiChevronRight />
              <strong>{viewNames[view]}</strong>
            </div>
            <div className="mn-topbar-right">
              <span className="mn-today">
                {new Date().toLocaleDateString('en-GB', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'Africa/Lagos',
                })}
              </span>
              <button
                className="mn-icon-button mn-notification"
                aria-label="View pending approvals"
                onClick={() => navigate('approvals')}
              >
                <FiBell />
                {pending.length > 0 && <span />}
              </button>
              <button className="mn-avatar mn-avatar-small" onClick={() => navigate('profile')} aria-label="Open your profile">{initials(identity.name)}</button>
            </div>
          </header>
          {demo && (
            <div className="mn-demo-banner">
              <span>
                <span className="mn-demo-indicator" />
                Demo workspace{' '}
                <span className="mn-demo-detail">
                  · Changes are saved only in this browser.
                </span>
              </span>
              {workspace && workspace.members.length > 1 && (
                <label className="mn-view-as">
                  View as
                  <select value={identity.id} onChange={(event) => { setDemoActorId(event.target.value); setSelectedId(null); }}>
                    {workspace.members.map((person) => (
                      <option key={person.userId} value={person.userId}>
                        {person.name} — {workspace.kind === 'group' && person.role === 'head_admin' ? 'Group administrator' : roleLabels[person.role]}
                        {person.branchIds.length ? ` (${person.branchIds.map(branchLabel).join(', ')})` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {authAvailable ? (
                <Link href="/login?mode=signup">Create your free account</Link>
              ) : (
                <button onClick={() => navigate('settings')}>
                  Connect your workspace <FiChevronRight />
                </button>
              )}
            </div>
          )}
          <main id="minutes-main" className="mn-main">
            <div className="mn-page-heading">
              <div>
                <span className="mn-eyebrow">
                  {['memories', 'profile'].includes(view) ? 'Across your workspaces' : workspace?.name || 'WELCOME TO MINUTES'}
                </span>
                <h1>
                  {view === 'overview'
                    ? 'A little clarity. A lasting record.'
                    : viewNames[view]}
                </h1>
                <p>
                  {view === 'overview'
                    ? 'Your meetings, decisions, and shared history. All in one place.'
                    : view === 'approvals'
                      ? 'Review branch records and decide what comes next.'
                      : view === 'branches'
                        ? 'Connected teams. One shared organizational memory.'
                        : view === 'members'
                          ? 'The people who make your workspace.'
                          : view === 'actions'
                            ? 'Turn your decisions into the next step.'
                            : view === 'settings'
                              ? 'A workspace that fits the way you work.'
                              : view === 'subspaces'
                                ? 'Smaller circles inside your group, each with its own people.'
                                : view === 'goals'
                                  ? 'Where you are headed, and how far you have come.'
                                  : view === 'memories'
                                    ? 'Photos and videos from the moments you recorded.'
                                    : view === 'quotes'
                                      ? 'Words to carry through the week.'
                                      : view === 'profile'
                                        ? 'Your work and your places in Minutes.'
                                        : 'Find the conversations and decisions that matter.'}
                </p>
              </div>
              {!['settings', 'branches', 'subspaces', 'members', 'goals', 'memories', 'quotes', 'profile'].includes(view) && (
                <button
                  className="mn-button mn-primary"
                  onClick={() => openCreate()}
                  disabled={
                    !member || !workspace ||
                    (!isHeadquarters(member) &&
                      !workspace.branches.some((branch) => canCreate(member, branch.id)) &&
                      !member.subspaceGrants?.some((grant) => canCreate(member, null, grant.subspaceId)))
                  }
                >
                  <FiPlus />
                  New record
                </button>
              )}
              {view === 'members' &&
                workspace?.kind !== 'personal' &&
                member &&
                managesInvitations && (
                  <button
                    className="mn-button mn-primary"
                    onClick={() => startModal('invite')}
                  >
                    <FiPlus />
                    Invite member
                  </button>
                )}
            </div>
            {error && (
              <div className="mn-alert" role="alert">
                <span>{error}</span>
                <button onClick={() => setError('')} aria-label="Dismiss error">
                  <FiX />
                </button>
              </div>
            )}
            {loading ? (
              <div className="mn-empty mn-loading">
                <span className="mn-loading-spinner" />
                <p>Opening your workspace…</p>
              </div>
            ) : !workspace ? (
              <div className="mn-panel mn-empty">
                <FiLayers />
                <h2>A home for your shared memory</h2>
                <p>
                  Create an organization, family group, or personal workspace to
                  get started.
                </p>
                <button
                  className="mn-button mn-primary"
                  onClick={() => startModal('workspace')}
                >
                  <FiPlus />
                  Create workspace
                </button>
              </div>
            ) : (
              <>
                {view === 'overview' && (
                  <>
                    {showingQuote && <QuoteBanner quote={showingQuote} onOpen={() => navigate('quotes')} />}
                    {!!scopedGoals.filter((goal) => goal.status === 'active').length && (
                      <section className="mn-goal-strip" aria-label="Goals in focus">
                        <div className="mn-goal-strip-heading">
                          <h2><FiTarget /> Goals in focus</h2>
                          <button className="mn-text-button" onClick={() => navigate('goals')}>All goals <FiChevronRight /></button>
                        </div>
                        <div className="mn-goal-strip-items">
                          {scopedGoals.filter((goal) => goal.status === 'active').slice(0, 3).map((goal) => {
                            const done = goal.milestones.filter((item) => item.done).length;
                            const percent = goal.milestones.length ? Math.round((done / goal.milestones.length) * 100) : 0;
                            return (
                              <button key={goal.id} className="mn-goal-mini" onClick={() => navigate('goals')}>
                                <strong>{goal.title}</strong>
                                <span className="mn-goal-progress"><div><span style={{ width: `${percent}%` }} /></div><strong>{percent}%</strong></span>
                                <small>{done} of {goal.milestones.length} milestones{goal.targetDate ? ` · target ${formatDate(goal.targetDate)}` : ''}</small>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    )}
                    <section
                      className="mn-summary-grid"
                      aria-label="Workspace summary"
                    >
                      {[
                        {
                          label: 'Total records',
                          number: active.length,
                          Icon: FiFileText,
                          text: 'Your growing shared memory',
                          color: 'purple',
                          target: 'records' as View,
                        },
                        {
                          label: 'Published records',
                          number: active.filter(
                            (r) => r.publication === 'published'
                          ).length,
                          Icon: FiCheckCircle,
                          text: 'Ready for their intended audience',
                          color: 'green',
                          target: 'records' as View,
                        },
                        {
                          label: 'Awaiting review',
                          number: pending.length,
                          Icon: FiClock,
                          text: pending.length
                            ? 'A fresh perspective needed'
                            : 'Everything is up to date',
                          color: 'amber',
                          target: 'approvals' as View,
                        },
                        {
                          label: 'Open action items',
                          number: tasks.filter((a) => !a.done).length,
                          Icon: FiActivity,
                          text: 'Small steps. Meaningful progress.',
                          color: 'blue',
                          target: 'actions' as View,
                        },
                      ].map(({ label, number, Icon, text, color, target }) => (
                        <button
                          className="mn-summary-card"
                          key={label}
                          onClick={() => {
                            navigate(target);
                            if (label === 'Published records')
                              setFilter('published');
                          }}
                        >
                          <div>
                            <span>{label}</span>
                            <span className={`mn-stat-icon mn-${color}`}>
                              <Icon />
                            </span>
                          </div>
                          <strong>{number.toString().padStart(2, '0')}</strong>
                          <p>{text}</p>
                        </button>
                      ))}
                    </section>
                    <div className="mn-spotlight-grid">
                      <section className="mn-welcome-card">
                        <div className="mn-welcome-copy">
                          <span className="mn-pill">
                            <span />
                            MAKE EVERY MEETING MATTER
                          </span>
                          <h2>
                            Good conversations.
                            <br />
                            Even better records.
                          </h2>
                          <p>
                            Capture the discussion. Keep the decisions.
                            <br />
                            Give your next meeting a head start.
                          </p>
                          <button className="mn-button" onClick={() => openCreate()}>
                            <FiPlus />
                            Create meeting minutes
                          </button>
                        </div>
                        <div className="mn-paper-scene" aria-hidden="true">
                          <div className="mn-paper mn-paper-back" />
                          <div className="mn-paper">
                            <div className="mn-paper-top">
                              <span className="mn-paper-mark">
                                <FiBookOpen />
                              </span>
                              <span>MEETING MINUTES</span>
                              <FiMoreHorizontal />
                            </div>
                            <div className="mn-paper-title">
                              Ideas into action.
                            </div>
                            <div className="mn-paper-line mn-line-long" />
                            <div className="mn-paper-line" />
                            <div className="mn-paper-divider" />
                            <span className="mn-paper-caption">
                              THE NEXT CHAPTER
                            </span>
                            <div className="mn-paper-check">
                              <span>
                                <FiCheck />
                              </span>
                              <i />
                            </div>
                            <div className="mn-paper-check">
                              <span>
                                <FiCheck />
                              </span>
                              <i />
                            </div>
                            <div className="mn-paper-check">
                              <span />
                              <i />
                            </div>
                            <div className="mn-paper-footer">
                              <span className="mn-mini-avatar">A</span>
                              <span className="mn-mini-avatar mn-mini-green">
                                T
                              </span>
                              <span className="mn-mini-avatar mn-mini-pink">
                                S
                              </span>
                              <small>Better, together.</small>
                            </div>
                          </div>
                          <div className="mn-floating-check">
                            <FiCheck />
                          </div>
                          <div className="mn-spark mn-spark-one">✦</div>
                          <div className="mn-spark mn-spark-two">✦</div>
                        </div>
                      </section>
                      <section className="mn-review-card">
                        <div className="mn-section-title">
                          <span className="mn-eyebrow">
                            NEEDS YOUR ATTENTION
                          </span>
                          <span className="mn-stat-icon mn-amber">
                            <FiClock />
                          </span>
                        </div>
                        <h2>
                          {pending.length
                            ? 'A decision starts here.'
                            : 'All caught up.'}
                        </h2>
                        <p>
                          {pending.length
                            ? `${pending.length} ${pending.length === 1 ? 'record is' : 'records are'} waiting for headquarters review. A quick look keeps everyone moving.`
                            : 'There are no records waiting for review. Your team is ready for what’s next.'}
                        </p>
                        {pending[0] ? (
                          <button
                            className="mn-review-preview"
                            onClick={() => openRecord(pending[0])}
                          >
                            <span className="mn-document-icon">
                              <FiFileText />
                            </span>
                            <span>
                              <strong>{pending[0].title}</strong>
                              <small>
                                {workspace.branches.find(
                                  (b) => b.id === pending[0].branchId
                                )?.name || 'Headquarters'}{' '}
                                <span>·</span> {formatDate(pending[0].date)}
                              </small>
                            </span>
                            <FiChevronRight />
                          </button>
                        ) : (
                          <div className="mn-all-clear">
                            <FiCheckCircle />
                            Nothing waiting on you
                          </div>
                        )}
                        <button
                          className="mn-text-button"
                          onClick={() => navigate('approvals')}
                        >
                          View review queue <FiChevronRight />
                        </button>
                      </section>
                    </div>
                    <section className="mn-panel mn-record-panel">
                      <div className="mn-section-title mn-panel-heading">
                        <div>
                          <h2>
                            Recent records{' '}
                            <span className="mn-count">{active.length}</span>
                          </h2>
                          <p>The latest pages in your shared story.</p>
                        </div>
                        <button
                          className="mn-button mn-secondary mn-small"
                          onClick={() => navigate('records')}
                        >
                          View all records <FiChevronRight />
                        </button>
                      </div>
                      {recordTable(filtered, true)}
                    </section>
                    <div className="mn-bottom-grid">
                      <section className="mn-panel mn-branch-overview">
                        <div className="mn-section-title">
                          <h2>
                            {workspace.kind === 'organization'
                              ? 'Across your branches'
                              : 'Your workspace'}
                          </h2>
                          <button
                            className="mn-text-button"
                            onClick={() =>
                              navigate(
                                workspace.kind === 'organization'
                                  ? 'branches'
                                  : 'members'
                              )
                            }
                          >
                            Manage <FiChevronRight />
                          </button>
                        </div>
                        <div className="mn-branch-mini-grid">
                          {(workspace.kind === 'organization'
                            ? workspace.branches
                            : [
                                {
                                  id: '',
                                  name: workspace.name,
                                  location:
                                    workspace.kind === 'group'
                                      ? 'Family & group'
                                      : 'Personal records',
                                },
                              ]
                          ).map((b, index) => (
                            <button
                              className="mn-branch-mini"
                              key={b.id}
                              onClick={() => {
                                navigate('records');
                                if (b.id) setBranchFilter(b.id);
                              }}
                            >
                              <span
                                className={`mn-branch-letter mn-branch-color-${index % 3}`}
                              >
                                {b.name.slice(0, 1)}
                              </span>
                              <span>
                                <strong>{b.name}</strong>
                                <small>
                                  {b.id
                                    ? scoped.filter((r) => r.branchId === b.id)
                                        .length
                                    : scoped.length}{' '}
                                  records
                                </small>
                              </span>
                              <FiChevronRight />
                            </button>
                          ))}
                          {workspace.kind === 'organization' &&
                            !workspace.branches.length && (
                              <p>
                                No branches yet. Add your first branch to get
                                started.
                              </p>
                            )}
                        </div>
                      </section>
                      <section className="mn-preserve-card">
                        <span className="mn-preserve-icon">
                          <FiShield />
                        </span>
                        <div>
                          <h3>Created today. Kept for tomorrow.</h3>
                          <p>
                            Restricted drafts. Clear approvals. A history that
                            stays.
                          </p>
                        </div>
                      </section>
                    </div>
                  </>
                )}
                {['records', 'drafts', 'approvals'].includes(view) && (
                  <section className="mn-panel">
                    <div className="mn-record-toolbar">
                      <div
                        className="mn-tabs"
                        role="group"
                        aria-label="Filter records"
                      >
                        {[
                          ['all', 'All records'],
                          ['published', 'Published'],
                          ['drafts', 'Drafts'],
                          ['review', 'In review'],
                        ].map(([key, label]) => (
                          <button
                            key={key}
                            className={filter === key ? 'mn-tab-active' : ''}
                            onClick={() => setFilter(key)}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <div className="mn-search-filters">
                        <label className="mn-search">
                          <FiSearch />
                          <input
                            aria-label="Search records"
                            placeholder="Search records…"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                          />
                        </label>
                        {workspace.kind === 'organization' && (
                          <select
                            aria-label="Filter by branch"
                            value={branchFilter}
                            onChange={(e) => setBranchFilter(e.target.value)}
                          >
                            <option value="all">All branches</option>
                            {workspace.branches.map((b) => (
                              <option key={b.id} value={b.id}>
                                {branchLabel(b.id)}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                    {recordTable(filtered)}
                    <div className="mn-table-footer">
                      {filtered.length}{' '}
                      {filtered.length === 1 ? 'record' : 'records'}{' '}
                      <span>
                        Only records you’re allowed to access appear here.
                      </span>
                    </div>
                  </section>
                )}
                {view === 'branches' && viewContext && (
                  <>
                    <SpacesView ctx={viewContext} kind="branch" records={scoped} invitations={invitations}
                      setInvitations={setInvitations} onAddBranch={() => startModal('branch')} onEditBranch={editBranch}
                      onNewRecord={(id) => openCreate(id)} onOpenRecord={openRecord}
                      onShowRecords={(id) => { navigate('records'); setBranchFilter(id); }} />
                    {!!workspace.branches.length && (
                      <section
                        className="mn-panel mn-hierarchy-panel"
                        aria-label="Organization hierarchy"
                      >
                        <div className="mn-panel-heading">
                          <h2>Organization structure</h2>
                          <p>
                            Membership applies to the exact branch assigned.
                            Parent branches do not inherit access to child
                            records.
                          </p>
                        </div>
                        <ul className="mn-hierarchy-list">
                          <li>
                            <FiLayers />
                            <strong>Headquarters</strong>
                          </li>
                          {hierarchy.map(({ branch, depth, path }) => (
                            <li
                              key={branch.id}
                              style={{
                                paddingLeft: `${24 + (depth + 1) * 22}px`,
                              }}
                            >
                              <span className="mn-tree-connector" />
                              <FiLayers />
                              <button
                                title={path}
                                onClick={() => {
                                  navigate('records');
                                  setBranchFilter(branch.id);
                                }}
                              >
                                {branch.name}
                              </button>
                              <span className="mn-branch-tag">
                                {member &&
                                (isHeadquarters(member) ||
                                  branchAccess(member, branch.id))
                                  ? 'Your scope'
                                  : 'Not assigned'}
                              </span>
                              {member && (isHeadquarters(member) || branchAccess(member, branch.id) === 'admin') && (
                                <button
                                  className="mn-icon-button"
                                  aria-label={`Edit ${path}`}
                                  onClick={() => editBranch(branch)}
                                >
                                  <FiEdit3 />
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}
                  </>
                )}
                {view === 'subspaces' && workspace.kind === 'group' && viewContext && (
                  <>
                    <SpacesView ctx={viewContext} kind="subspace" records={scoped} invitations={invitations}
                      setInvitations={setInvitations} onAddBranch={() => startModal('branch')} onEditBranch={editBranch}
                      onNewRecord={(id) => openCreate(id)} onOpenRecord={openRecord}
                      onShowRecords={(id) => { navigate('records'); setBranchFilter(id); }} />
                  </>
                )}
                {view === 'members' && (
                  <section className="mn-panel">
                    <div className="mn-panel-heading">
                      <h2>
                        Workspace members{' '}
                        <span className="mn-count">
                          {workspace.members.length}
                        </span>
                      </h2>
                    </div>
                    <div className="mn-member-list">
                      {workspace.members.map((m) => (
                        <div className="mn-member-row" key={m.userId}>
                          <span className="mn-avatar">{initials(m.name)}</span>
                          <div>
                            <strong>
                              {m.name}
                              {m.userId === identity.id ? ' (you)' : ''}
                            </strong>
                            <small>{m.email}</small>
                          </div>
                          <span className="mn-chip-row mn-member-access">
                            {isHeadquarters(m) ? (
                              <span className="mn-access-chip"><FiShield /> {workspace.kind === 'group' ? 'Sees every subspace' : 'Headquarters oversight'}</span>
                            ) : (
                              <>
                                {workspace.branches.filter((branch) => branchAccess(m, branch.id)).map((branch) => (
                                  <span key={branch.id} className="mn-access-chip">{branch.name} · {accessLabels[branchAccess(m, branch.id)!]}</span>
                                ))}
                                {(workspace.subspaces || []).filter((space) => subspaceAccess(m, space.id)).map((space) => (
                                  <span key={space.id} className="mn-access-chip">{space.name} · {accessLabels[subspaceAccess(m, space.id)!]}</span>
                                ))}
                                {!workspace.branches.some((branch) => branchAccess(m, branch.id)) &&
                                  !(workspace.subspaces || []).some((space) => subspaceAccess(m, space.id)) && (
                                  <span className="mn-access-chip mn-access-none">{workspace.kind === 'personal' ? 'Personal' : 'Published records only'}</span>
                                )}
                              </>
                            )}
                          </span>
                          <span className="mn-role">{workspace.kind === 'group' && m.role === 'head_admin' ? 'Group administrator' : roleLabels[m.role]}</span>
                          {member && canManageMember(member, m) && (
                            <button
                              className="mn-icon-button"
                              aria-label={`Manage access for ${m.name}`}
                              onClick={() => editMember(m)}
                            >
                              <FiEdit3 />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="mn-table-footer">
                      Invitations are restricted to the intended, verified email
                      address.
                    </div>
                  </section>
                )}
                {view === 'members' && managesInvitations && (
                  <section
                    className="mn-panel"
                    aria-labelledby="pending-invitations"
                  >
                    <div className="mn-panel-heading">
                      <h2 id="pending-invitations">
                        Pending invitations{' '}
                        <span className="mn-count">{invitations.length}</span>
                      </h2>
                      <p>
                        Links expire after seven days. Revoking or reissuing an
                        invitation stops its earlier link from working.
                      </p>
                    </div>
                    {invitations.length ? (
                      <div className="mn-member-list">
                        {invitations.map((invitation) => (
                          <div className="mn-member-row" key={invitation.id}>
                            <span className="mn-avatar" aria-hidden="true">
                              <FiMail />
                            </span>
                            <div>
                              <strong>{invitation.email}</strong>
                              <small>
                                Expires {formatDate(invitation.expiresAt, true)}
                              </small>
                            </div>
                            <span className="mn-branch-tag">
                              {[
                                ...invitation.branchIds.map(branchLabel),
                                ...(invitation.subspaceGrants || []).map((grant) => `${subspaceLabel(grant.subspaceId)} · ${accessLabels[grant.access]}`),
                              ].join(', ') || 'Workspace'}
                            </span>
                            <span className="mn-role">
                              {invitation.role === 'head_admin' &&
                              workspace.kind === 'group'
                                ? 'Group administrator'
                                : roleLabels[invitation.role]}
                            </span>
                            {invitation.canRevoke && (
                              <button
                                className="mn-button mn-secondary"
                                disabled={busy}
                                aria-label={`Revoke invitation for ${invitation.email}`}
                                onClick={() => revokeInvitation(invitation)}
                              >
                                Revoke
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mn-table-footer">
                        No pending invitations.
                      </div>
                    )}
                  </section>
                )}
                {view === 'actions' && (
                  <section className="mn-panel">
                    <div className="mn-panel-heading">
                      <h2>
                        Follow through{' '}
                        <span className="mn-count">
                          {tasks.filter((a) => !a.done).length} open
                        </span>
                      </h2>
                      <p>
                        Action items are maintained in their source record.
                        Approved records preserve the agreed actions.
                      </p>
                    </div>
                    {tasks.map((a, i) => (
                      <button
                        className="mn-task-row"
                        key={`${a.record.id}-${i}`}
                        onClick={() => openRecord(a.record)}
                      >
                        <span
                          className={`mn-task-check ${a.done ? 'mn-task-done' : ''}`}
                        >
                          {a.done && <FiCheck />}
                        </span>
                        <span>
                          <strong>{a.title}</strong>
                          <small>
                            {a.record.title} · {a.assignee || 'Unassigned'}
                          </small>
                        </span>
                        <span>
                          {a.dueDate ? formatDate(a.dueDate) : 'No due date'}
                        </span>
                        <FiChevronRight />
                      </button>
                    ))}
                    {!tasks.length && (
                      <div className="mn-empty">
                        <FiCheckCircle />
                        <h3>Room for your next step</h3>
                        <p>
                          Add action items when you create a meeting record.
                        </p>
                      </div>
                    )}
                  </section>
                )}
                {view === 'archive' && (
                  <section className="mn-panel">
                    <div className="mn-panel-heading"><h2>Preserved, not forgotten</h2><p>Archived records retain their content and history.</p></div>
                    {recordTable(scoped.filter((r) => r.publication === 'archived'))}
                  </section>
                )}
                {view === 'goals' && viewContext && (
                  <GoalsView ctx={viewContext} goals={scopedGoals} setGoals={setGoals} />
                )}
                {view === 'quotes' && viewContext && (
                  <QuotesView ctx={viewContext} quotes={scopedQuotes}
                    setQuotes={(update) => setQuotes((all) => [
                      ...all.filter((quote) => quote.workspaceId !== workspaceId),
                      ...update(all.filter((quote) => quote.workspaceId === workspaceId)).map((quote) => ({ ...quote, workspaceId })),
                    ])} />
                )}
                {view === 'memories' && (
                  <MemoriesView demo={demo} items={demo ? demoMemories : memories} loading={!demo && memoriesLoading}
                    onOpenRecord={openRecordIn} />
                )}
                {view === 'profile' && (
                  <ProfileView demo={demo} identity={identity} workspaces={workspaces} currentWorkspaceId={workspaceId}
                    records={demo ? records.filter((record) => { const space = workspaces.find((entry) => entry.id === record.workspaceId); const person = space && membership(space, identity.id); return !!person && canRead(record, person); }) : scoped}
                    goals={demo ? goals : scopedGoals}
                    onOpenWorkspace={(id) => { switchWorkspace(id); }}
                    onOpenRecord={(record) => openRecordIn(record.workspaceId, record.id)}
                    actions={user ? (
                      <SignOutButton className="mn-button mn-secondary"><FiLogOut /> Sign out</SignOutButton>
                    ) : (
                      <>
                        {authAvailable && <Link className="mn-button mn-primary" href="/login?mode=signup">Create your free account</Link>}
                        <button className="mn-button mn-secondary" onClick={resetDemo}>Reset the demo</button>
                      </>
                    )} />
                )}
                {view === 'settings' && (
                  <>
                    <div className="mn-settings-grid">
                      <section className="mn-panel mn-settings-card">
                        <span className="mn-stat-icon mn-purple">
                          <FiLayers />
                        </span>
                        <h2>{workspace.name}</h2>
                        <p>
                          {workspace.kind === 'organization'
                            ? 'Organization'
                            : workspace.kind === 'group'
                              ? 'Family / group'
                              : 'Personal'}{' '}
                          workspace ·{' '}
                          {member ? roleLabels[member.role] : 'Member'}
                        </p>
                        <dl>
                          <div>
                            <dt>Data storage</dt>
                            <dd>
                              {demo
                                ? 'This browser only'
                                : 'Connected MongoDB database'}
                            </dd>
                          </div>
                          <div>
                            <dt>Authentication</dt>
                            <dd>{demo ? 'Demo session' : 'Minutes account'}</dd>
                          </div>
                          <div>
                            <dt>Publishing authority</dt>
                            <dd>Owner & headquarters administrators</dd>
                          </div>
                          <div>
                            <dt>Approved records</dt>
                            <dd>Content locked; history preserved</dd>
                          </div>
                        </dl>
                        <button
                          className="mn-button mn-secondary"
                          onClick={() => startModal('workspace')}
                        >
                          <FiPlus />
                          Create another workspace
                        </button>
                      </section>
                      <section className="mn-panel mn-settings-card">
                        <span className="mn-stat-icon mn-green">
                          <FiShield />
                        </span>
                        <h2>
                          {demo
                            ? 'Ready when you are'
                            : 'Built around clear access'}
                        </h2>
                        <p>
                          {demo
                            ? 'You’re exploring a local demo. Sign in to keep shared records in your connected workspace.'
                            : 'Members see records according to workspace membership, branch access, publication status, and visibility.'}
                        </p>
                        <div className="mn-settings-note">
                          <FiLock />
                          <p>
                            Drafts begin restricted. Approval and publication
                            are separate steps. Only headquarters can publish
                            across branches or to the public.
                          </p>
                        </div>
                        {demo && authAvailable && (
                          <Link
                            className="mn-button mn-primary"
                            href="/login?returnTo=/"
                          >
                            Sign in to get started
                          </Link>
                        )}
                        {demo && (
                          <button
                            className="mn-button mn-secondary"
                            onClick={resetDemo}
                          >
                            Reset sample workspace
                          </button>
                        )}
                      </section>
                    </div>
                    <RolePresets
                      kind={workspace.kind}
                      currentRole={member?.role || 'member'}
                    />
                  </>
                )}
              </>
            )}
            <footer className="mn-footer">
              <span>
                <FiBookOpen />
                minutes. <span>A home for what matters.</span>
              </span>
              <span>Thoughtfully recorded. Safely remembered.</span>
            </footer>
          </main>
        </div>
        {notice && (
          <div className="mn-toast" role="status">
            <FiCheckCircle />
            <span>{notice}</span>
            <button
              onClick={() => setNotice('')}
              aria-label="Dismiss notification"
            >
              <FiX />
            </button>
          </div>
        )}
        {(modal === 'create' || editing) && (
          <Dialog
            title={editing ? 'Edit your draft' : 'Make room for a new record'}
            onClose={closeDialog}
            wide
          >
            {error && (
              <div className="mn-alert" role="alert">
                {error}
              </div>
            )}
            {editor}
          </Dialog>
        )}
        {modal === 'workspace' && (
          <Dialog title="Your next shared space" onClose={closeDialog}>
            <form className="mn-editor" onSubmit={createWorkspace}>
              {error && (
                <p className="mn-alert" role="alert">
                  {error}
                </p>
              )}
              <label>
                Workspace name
                <input
                  required
                  maxLength={100}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Your organization or family name"
                />
              </label>
              <div className="mn-kind-options">
                {(
                  [
                    [
                      'organization',
                      FiLayers,
                      'Organization',
                      'Branches, teams, and central oversight',
                    ],
                    [
                      'group',
                      FiUsers,
                      'Family / group',
                      'Your people and your shared history',
                    ],
                    [
                      'personal',
                      FiBookOpen,
                      'Personal',
                      'A little space for your own records',
                    ],
                  ] as const
                ).map(([value, Icon, label, text]) => (
                  <button
                    type="button"
                    aria-pressed={kind === value}
                    className={kind === value ? 'mn-kind-selected' : ''}
                    key={value}
                    onClick={() => setKind(value)}
                  >
                    <Icon />
                    <span>
                      <strong>{label}</strong>
                      <small>{text}</small>
                    </span>
                    {kind === value && <FiCheckCircle />}
                  </button>
                ))}
              </div>
              <div className="mn-dialog-footer">
                <button
                  type="button"
                  className="mn-button mn-secondary"
                  onClick={closeDialog}
                >
                  Cancel
                </button>
                <button className="mn-button mn-primary" disabled={busy}>
                  {busy ? 'Creating…' : 'Create workspace'}
                </button>
              </div>
            </form>
          </Dialog>
        )}
        {modal === 'branch' && (
          <Dialog
            title={editingBranchId ? 'Edit branch' : 'Grow your organization'}
            onClose={closeDialog}
          >
            <form className="mn-editor" onSubmit={createBranch}>
              {error && (
                <p className="mn-alert" role="alert">
                  {error}
                </p>
              )}
              <label>
                Branch name
                <input
                  required
                  maxLength={100}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Port Harcourt branch"
                />
              </label>
              <label>
                Location
                <input
                  value={location}
                  maxLength={200}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="City, state, or region"
                />
              </label>
              <label>
                Reports to
                <select
                  value={parentBranch}
                  onChange={(e) => setParentBranch(e.target.value)}
                >
                  <option value="">Headquarters</option>
                  {parentOptions.map(({ branch: b, path }) => (
                    <option key={b.id} value={b.id}>
                      {path}
                    </option>
                  ))}
                </select>
              </label>
              <div className="mn-dialog-footer">
                <button
                  type="button"
                  className="mn-button mn-secondary"
                  onClick={closeDialog}
                >
                  Cancel
                </button>
                <button className="mn-button mn-primary" disabled={busy}>
                  {busy
                    ? 'Saving…'
                    : editingBranchId
                      ? 'Save branch'
                      : 'Create branch'}
                </button>
              </div>
            </form>
          </Dialog>
        )}
        {modal === 'permissions' && (
          <Dialog title="Manage member access" onClose={closeDialog}>
            <form className="mn-editor" onSubmit={saveMember}>
              {error && (
                <p className="mn-alert" role="alert">
                  {error}
                </p>
              )}
              <p>
                {
                  workspace?.members.find(
                    (item) => item.userId === managedMemberId
                  )?.name
                }
              </p>
              <label>
                Role
                <select
                  value={assignedRole}
                  onChange={(e) => {
                    setAssignedRole(e.target.value as Role);
                    if (e.target.value === 'head_admin')
                      setAssignedBranches([]);
                  }}
                >
                  {workspace &&
                    member &&
                    assignableRoles(workspace.kind, member.role).map((role) => (
                      <option key={role} value={role}>
                        {role === 'head_admin' && workspace.kind === 'group'
                          ? 'Group administrator'
                          : roleLabels[role]}
                      </option>
                    ))}
                </select>
              </label>
              {workspace?.kind === 'organization' &&
              assignedRole !== 'head_admin' ? (
                <fieldset className="mn-branch-assignment">
                  <legend>Assigned branches</legend>
                  <p>
                    Each selection grants access to that branch only. Select
                    child branches separately.
                  </p>
                  {hierarchy.map(({ branch, path }) => (
                    <label key={branch.id}>
                      <input
                        type="checkbox"
                        checked={assignedBranches.includes(branch.id)}
                        onChange={(e) =>
                          setAssignedBranches((ids) =>
                            e.target.checked
                              ? [...ids, branch.id]
                              : ids.filter((id) => id !== branch.id)
                          )
                        }
                      />
                      <span>{path}</span>
                    </label>
                  ))}
                  {!hierarchy.length && (
                    <p>Create branches before assigning a branch role.</p>
                  )}
                </fieldset>
              ) : (
                assignedRole === 'head_admin' && (
                  <div className="mn-settings-note">
                    <FiShield />
                    <p>
                      This role has explicit oversight of every workspace
                      record, including restricted records.
                    </p>
                  </div>
                )
              )}
              {workspace?.kind === 'group' && <fieldset className="mn-branch-assignment"><legend>Subspace access</legend>
                {(workspace.subspaces || []).map((space) => <label key={space.id}>{space.name}
                  <select value={assignedSubspaces[space.id] || ''} onChange={(event) => setAssignedSubspaces((all) => {
                    const next = { ...all }; if (event.target.value) next[space.id] = event.target.value as 'viewer' | 'editor' | 'admin'; else delete next[space.id]; return next;
                  })}><option value="">No access</option><option value="viewer">View only</option><option value="editor">Editor</option><option value="admin">Admin</option></select>
                </label>)}
              </fieldset>}
              <div className="mn-dialog-footer">
                <button
                  type="button"
                  className="mn-button mn-secondary"
                  onClick={closeDialog}
                >
                  Cancel
                </button>
                <button className="mn-button mn-primary" disabled={busy}>
                  {busy ? 'Saving…' : 'Save access'}
                </button>
              </div>
            </form>
          </Dialog>
        )}
        {modal === 'invite' && (
          <Dialog title="Bring your people together" onClose={closeDialog}>
            <form className="mn-editor" onSubmit={createInvite}>
              {error && (
                <p className="mn-alert" role="alert">
                  {error}
                </p>
              )}
              {inviteUrl ? (
                <>
                  <p>
                    Share this link with {inviteEmail}. It expires in 7 days and
                    only that verified email can accept it.
                  </p>
                  <label>
                    Invitation link
                    <input
                      readOnly
                      value={inviteUrl}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <button
                    type="button"
                    className="mn-button mn-primary"
                    onClick={() =>
                      run(async () => {
                        await navigator.clipboard.writeText(inviteUrl);
                        setNotice('Invitation link copied.');
                      })
                    }
                  >
                    Copy invitation link
                  </button>
                </>
              ) : (
                <>
                  <p>
                    {demo
                      ? 'Invitations become available when you connect sign-in and the database.'
                      : 'Create a secure invitation link to share with your teammate.'}
                  </p>
                  <label>
                    Email address
                    <input
                      type="email"
                      required
                      maxLength={254}
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="teammate@example.com"
                    />
                  </label>
                  <label>
                    Role
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value)}
                    >
                      {workspace &&
                        member &&
                        invitationRoles.map(
                          (role) => (
                            <option key={role} value={role}>
                              {role === 'head_admin' &&
                              workspace.kind === 'group'
                                ? 'Group administrator'
                                : roleLabels[role]}
                            </option>
                          )
                        )}
                    </select>
                  </label>
                  {workspace?.kind === 'organization' && <label>
                    Branch
                    <select
                      value={inviteBranch}
                      onChange={(e) => setInviteBranch(e.target.value)}
                    >
                      <option value="">No branch</option>
                      {workspace?.branches.filter((b) => member && (isHeadquarters(member) || branchAccess(member, b.id) === 'admin')).map((b) => (
                        <option key={b.id} value={b.id}>
                          {branchLabel(b.id)}
                        </option>
                      ))}
                    </select>
                  </label>}
                  {workspace?.kind === 'group' && !!workspace.subspaces?.length && (
                    <>
                      <label>
                        Subspace <small>Optional</small>
                        <select value={inviteBranch} onChange={(e) => setInviteBranch(e.target.value)}>
                          {member && isHeadquarters(member) && <option value="">Whole group only</option>}
                          {(workspace.subspaces || [])
                            .filter((space) => member && (isHeadquarters(member) || subspaceAccess(member, space.id) === 'admin'))
                            .map((space) => <option key={space.id} value={space.id}>{space.name}</option>)}
                        </select>
                      </label>
                      {inviteBranch && (
                        <label>
                          Access in {subspaceLabel(inviteBranch)}
                          <select value={inviteAccess} onChange={(e) => setInviteAccess(e.target.value as 'viewer' | 'editor' | 'admin')}>
                            <option value="viewer">{accessLabels.viewer}</option>
                            <option value="editor">{accessLabels.editor}</option>
                            <option value="admin">{accessLabels.admin}</option>
                          </select>
                        </label>
                      )}
                    </>
                  )}
                  <div className="mn-dialog-footer">
                    <button
                      type="button"
                      className="mn-button mn-secondary"
                      onClick={closeDialog}
                    >
                      Cancel
                    </button>
                    <button className="mn-button mn-primary" disabled={busy}>
                      {busy ? 'Creating…' : 'Create invitation'}
                    </button>
                  </div>
                </>
              )}
            </form>
          </Dialog>
        )}
        {selected && !editing && workspace && (
          <PrintDocument
            record={selected}
            workspace={workspace}
            scopeLabel={selected.branchId ? `${branchLabel(selected.branchId)} branch` : selected.subspaceId ? subspaceLabel(selected.subspaceId) : workspace.kind === 'organization' ? 'Headquarters' : workspace.kind === 'group' ? 'Family & group' : 'Personal record'}
            memberName={(id) => workspace.members.find((person) => person.userId === id)?.name || 'Former member'}
          />
        )}
        {selected && !editing && (
          <Dialog title={selected.title} onClose={closeDialog} wide>
            <div className="mn-record-detail">
              {error && (
                <p className="mn-alert" role="alert">
                  {error}
                </p>
              )}
              <div className="mn-detail-meta">
                <span>Revision {selected.revision}</span>
                <span className="mn-detail-quick">
                  <button className="mn-text-button" onClick={() => window.print()}><FiPrinter /> Print / PDF</button>
                  <button className="mn-text-button" onClick={() => exportRecord(selected)}><FiDownload /> Export</button>
                </span>
              </div>
              <dl className="mn-workflow-state" aria-label="Record workflow">
                <div>
                  <dt>Approval</dt>
                  <dd>{approvalLabels[selected.approval]}</dd>
                </div>
                <div>
                  <dt>Publication</dt>
                  <dd>{publicationLabels[selected.publication]}</dd>
                </div>
                <div>
                  <dt>Visibility</dt>
                  <dd>{visibilityLabels[selected.visibility]}</dd>
                </div>
              </dl>
              {selected.reviewNote && (
                <div className="mn-review-feedback">
                  <strong>Requested changes</strong>
                  <p>{selected.reviewNote}</p>
                </div>
              )}
              <AttachmentsPanel
                demo={demo}
                items={recordAttachments}
                canUpload={!!member && canAttach(selected, member)}
                busy={busy}
                limitText={limitText}
                progress={uploadProgress}
                onUpload={(files, share) => uploadFiles(selected, files, share)}
              />
              {member &&
                canAct(selected, member, 'set_visibility') &&
                VISIBILITIES.some(
                  (visibility) =>
                    visibility !== selected.visibility &&
                    canSetVisibility(selected, member, visibility)
                ) && (
                  <section className="mn-audience-control">
                    <label>
                      Record audience
                      <select
                        value={publishVisibility}
                        onChange={(e) =>
                          setPublishVisibility(e.target.value as Visibility)
                        }
                      >
                        {VISIBILITIES.filter((visibility) =>
                          canSetVisibility(selected, member, visibility)
                        ).map((visibility) => (
                          <option key={visibility} value={visibility}>
                            {visibilityLabels[visibility]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      className="mn-button mn-secondary"
                      disabled={
                        busy || publishVisibility === selected.visibility
                      }
                      onClick={() => recordAction('set_visibility')}
                    >
                      Save audience
                    </button>
                    <p>
                      {selected.publication === 'published'
                        ? 'This record is published. Saving an audience change immediately changes who can read it.'
                        : 'Selecting an audience does not approve or publish this record.'}
                    </p>
                  </section>
                )}
              {member && canAct(selected, member, 'request_changes') && (
                <label className="mn-review-input">
                  Feedback for the author
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={reviewFeedback}
                    onChange={(e) => setReviewFeedback(e.target.value)}
                    placeholder="Explain what needs to change before approval."
                  />
                </label>
              )}
              <div className="mn-detail-facts">
                <div>
                  <span>Date</span>
                  <strong>{formatDate(selected.date, true)}</strong>
                </div>
                <div>
                  <span>Venue</span>
                  <strong>{selected.venue || 'Not specified'}</strong>
                </div>
                <div>
                  <span>Chairperson</span>
                  <strong>{selected.chairperson || 'Not specified'}</strong>
                </div>
                <div>
                  <span>Secretary</span>
                  <strong>{selected.secretary || selected.authorName}</strong>
                </div>
              </div>
              {(
                ['attendees', 'agenda', 'discussion', 'decisions'] as const
              ).map((field) => (
                <section className="mn-detail-section" key={field}>
                  <h3>
                    {field === 'discussion'
                      ? 'Discussion & notes'
                      : field[0].toUpperCase() + field.slice(1)}
                  </h3>
                  <p>{selected[field] || 'Nothing recorded yet.'}</p>
                </section>
              ))}
              {selected.actions.length > 0 && (
                <section className="mn-detail-section">
                  <h3>Action items</h3>
                  {selected.actions.map((a) => (
                    <div className="mn-detail-action" key={a.id}>
                      <span
                        className={`mn-task-check ${taskCompleted(a) ? 'mn-task-done' : ''}`}
                      >
                        {taskCompleted(a) && <FiCheck />}
                      </span>
                      <span>
                        <strong>{a.title}</strong>
                        <small>
                          {a.assignee || 'Unassigned'} ·{' '}
                          {a.dueDate ? formatDate(a.dueDate) : 'No due date'}
                          {!!a.assigneeIds?.length && ` · ${a.assigneeIds.filter((id) => taskProgress.some((progress) => progress.actionId === a.id && progress.userId === id && progress.done)).length}/${a.assigneeIds.length} assignees complete`}
                        </small>
                      </span>
                      {member && a.assigneeIds?.includes(member.userId) && <button
                        type="button" className="mn-button mn-secondary" disabled={busy}
                        onClick={() => run(async () => {
                          const done = !taskProgress.some((progress) => progress.actionId === a.id && progress.userId === member.userId && progress.done);
                          if (demo) {
                            setTaskProgress((all) => [...all.filter((progress) => !(progress.actionId === a.id && progress.userId === member.userId)), { actionId: a.id, userId: member.userId, done }]);
                            setDemoTaskProgress((all) => [...all.filter((progress) => !(progress.recordId === selected.id && progress.actionId === a.id && progress.userId === member.userId)), { recordId: selected.id, actionId: a.id, userId: member.userId, done }]);
                          } else {
                            const result = await request('tasks', 'PATCH', { workspaceId, recordId: selected.id, actionId: a.id, done });
                            setTaskProgress((all) => [...all.filter((progress) => !(progress.actionId === a.id && progress.userId === member.userId)), result.progress]);
                          }
                        })}>
                        {taskProgress.some((progress) => progress.actionId === a.id && progress.userId === member.userId && progress.done) ? 'Mark incomplete' : 'Mark complete'}
                      </button>}
                    </div>
                  ))}
                </section>
              )}
              {selected.nextMeeting && (
                <p className="mn-next-meeting">
                  <FiClock />
                  Next meeting · {formatDate(selected.nextMeeting, true)}
                </p>
              )}
              {selected.historyVisible !== false ? (
                <details className="mn-history">
                  <summary>
                    <FiClock />
                    Record history ({selected.history.length} events)
                  </summary>
                  {selected.history
                    .slice()
                    .reverse()
                    .map((h, i) => (
                      <div key={i} className="mn-history-event">
                        <strong>{h.action.replaceAll('_', ' ')}</strong>
                        <span>
                          {h.by} ·{' '}
                          {new Date(h.at).toLocaleString('en-GB', {
                            timeZone: 'Africa/Lagos',
                          })}
                        </span>
                        {h.state && (
                          <small>
                            Approval: {approvalLabels[h.state.approval]} ·
                            Publication:{' '}
                            {publicationLabels[h.state.publication]} ·
                            Visibility: {visibilityLabels[h.state.visibility]}
                          </small>
                        )}
                        {h.note && <p>{h.note}</p>}
                      </div>
                    ))}
                </details>
              ) : (
                <p className="mn-history-restricted">
                  <FiLock />
                  Draft history is limited to authorized writers and reviewers.
                </p>
              )}
              <div className="mn-detail-controls">
                <button
                  className="mn-button mn-secondary"
                  onClick={() => exportRecord(selected)}
                >
                  <FiDownload />
                  Export
                </button>
                <button
                  className="mn-button mn-secondary"
                  onClick={() => window.print()}
                >
                  Print / PDF
                </button>
                {member && canEdit(selected, member) && (
                  <button
                    className="mn-button mn-secondary"
                    onClick={() => {
                      setContent(contentOf(selected));
                      setRecordBranch(selected.branchId || '');
                      setRecordSubspace(selected.subspaceId || '');
                      setEditing(true);
                    }}
                  >
                    <FiEdit3 />
                    Edit draft
                  </button>
                )}
                {member && canAct(selected, member, 'submit') && (
                  <button
                    className="mn-button mn-primary"
                    disabled={busy}
                    onClick={() => recordAction('submit')}
                  >
                    Submit for review
                  </button>
                )}
                {member && canAct(selected, member, 'request_changes') && (
                  <button
                    className="mn-button mn-secondary"
                    disabled={busy || !reviewFeedback.trim()}
                    onClick={() => recordAction('request_changes')}
                    title={
                      !reviewFeedback.trim()
                        ? 'Add feedback before requesting changes.'
                        : undefined
                    }
                  >
                    Request changes
                  </button>
                )}
                {member && canAct(selected, member, 'approve') && (
                  <button
                    className="mn-button mn-primary"
                    disabled={busy}
                    onClick={() => recordAction('approve')}
                  >
                    <FiCheck />
                    Approve record
                  </button>
                )}
                {member && canAct(selected, member, 'publish') && (
                  <button
                    className="mn-button mn-primary"
                    disabled={busy || publishVisibility !== selected.visibility}
                    title={
                      publishVisibility !== selected.visibility
                        ? 'Save the selected audience first.'
                        : `Publish to ${visibilityLabels[selected.visibility].toLowerCase()}`
                    }
                    onClick={() => recordAction('publish')}
                  >
                    Publish record
                  </button>
                )}
                {selected.publication === 'published' &&
                  selected.visibility === 'public' &&
                  !demo && (
                    <a
                      className="mn-button mn-secondary"
                      target="_blank"
                      rel="noreferrer"
                      href={`/public/${selected.id}`}
                    >
                      <FiGlobe />
                      Public record
                    </a>
                  )}
                {member && canAct(selected, member, 'unpublish') && (
                  <button
                    className="mn-button mn-secondary"
                    disabled={busy}
                    onClick={() => recordAction('unpublish')}
                  >
                    Unpublish
                  </button>
                )}
                {member && canAct(selected, member, 'archive') && (
                  <button
                    className="mn-button mn-secondary"
                    disabled={busy}
                    onClick={() => recordAction('archive')}
                  >
                    <FiArchive />
                    Archive
                  </button>
                )}
              </div>
            </div>
          </Dialog>
        )}
      </div>
    </>
  );
}
