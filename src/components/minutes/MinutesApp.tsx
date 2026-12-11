import Head from 'next/head';
import Link from 'next/link';
import SupportLauncher from './SupportLauncher';
import SignOutButton from './SignOutButton';
import ThemeToggle from './ThemeToggle';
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
import MemoriesView, { type MemoryActions, type MemoryDocument, type MemoryItem } from './MemoriesView';
import FavoritesView, { type FavoriteQuote } from './FavoritesView';
import BriefingView from './BriefingView';
import VotesView from './VotesView';
import NotificationsView, { type VoteNotification } from './NotificationsView';
import HistoryLinks from './HistoryLinks';
import FutureWitnessView from './FutureWitnessView';
import TimeBridgeView from './TimeBridgeView';
import CalendarPanel from './CalendarPanel';
import EmailAlertsPanel from './EmailAlertsPanel';
import DisplayPanel from './DisplayPanel';
import OverviewInsights from './OverviewInsights';
import AgendaView from './AgendaView';
import ActivityView from './ActivityView';
import InsightsView from './InsightsView';
import ReviewComments, { seedComments } from './ReviewComments';
import { useDemoAgenda } from './AgendaView';
import { demoNotices } from './demoNotices';
import type { ReviewComment } from '@/lib/minutes/collaboration';
import SignOff from './SignOff';
import { clearDemoExtras, useDemoList } from './demoStore';
import { LOCAL_PREFS, useLocalPref } from './localPrefs';
import { DEMO_ANCHOR_KEY, lagosDay, refreshDemoDates } from '@/lib/minutes/demoTime';
import { DESCRIPTION_LIMIT } from '@/lib/minutes/printColors';
import WorkspaceSettings from './WorkspaceSettings';
import { AvatarFace } from './Avatar';
import { Badged, EarnedBadges } from './PersonBadges';
import { activeRecently, lastActivity, recognitionsFor } from '@/lib/minutes/badges';
import SearchDialog from './SearchDialog';
import { isLanguage, LANGUAGES, translate, type Language } from '@/lib/minutes/i18n';
import { loadDemoAvatars, mergeAvatars } from './avatarStore';
import { canViewActivity } from '@/lib/minutes/activity';
import { canViewInsights } from '@/lib/minutes/insights';
import { buildCalendar, collectCalendarEvents } from '@/lib/minutes/calendar';
import { buildDigest, collectReminders } from '@/lib/minutes/reminders';
import { digestEmail, digestIsEmpty, remindersEmail } from '@/lib/minutes/emailTemplates';
import { canReadResolution, resolutionView, resultSentence, settle, type MinutesResolution, type ResolutionView } from '@/lib/minutes/resolutions';
import { briefingSince, DEFAULT_BRIEFING_WINDOW, isBriefingWindow, projectBriefing, sortBriefing, type BriefingData, type BriefingWindow } from '@/lib/minutes/briefing';
import { canProposeCorrection, correctionLink, type CorrectionLink } from '@/lib/minutes/corrections';
import { summarizeLikes, type FavoriteEntry, type FavoriteKind, type LikeSummary } from '@/lib/minutes/favorites';
import ProfileView from './ProfileView';
import AttachmentsPanel from './AttachmentsPanel';
import RecordEditor from './RecordEditor';
import { clearDraft, draftKey, writeDraft } from '@/lib/minutes/drafts';
import { queueRecordSave } from '@/lib/minutes/offlineQueue';
import { kindOf } from '@/lib/minutes/recordKinds';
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
  FiBarChart2,
  FiBell,
  FiClipboard,
  FiEye,
  FiBookOpen,
  FiCheck,
  FiCheckCircle,
  FiCheckSquare,
  FiCalendar,
  FiChevronDown,
  FiChevronRight,
  FiList,
  FiClock,
  FiCompass,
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
  FiStar,
  FiUsers,
  FiX,
} from 'react-icons/fi';
import type { MinutesPageProps } from '@/pages';
import {
  ConfirmProvider,
  Dialog,
  fileSize,
  formatDate,
  initials,
  request,
  RequestError,
  uploadWithProgress,
  useConfirm,
  type ConfirmOptions,
} from './shared';
import { planSpaceDeletion, relocatedVisibility, SpaceError, withoutSpace, workspaceForMember, type SpaceKind } from '@/lib/minutes/spaces';
import { hasPresetPermission } from '@/lib/minutes/roles';
import {
  DEMO_STORAGE_KEY,
  DEMO_USER,
  demoAttachments as sampleAttachments,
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
  headquartersDecides,
  isHeadquarters,
  membership,
  onHeadquartersList,
  reviewedAtHeadquarters,
  spaceHasAdmin,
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
  | 'favorites'
  | 'briefing'
  | 'votes'
  | 'agenda'
  | 'activity'
  | 'insights'
  | 'notifications'
  | 'future'
  | 'time_bridge'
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
  favorites: 'Favorites',
  briefing: 'Your briefing',
  votes: 'Votes',
  agenda: 'Agenda',
  activity: 'Activity log',
  insights: 'Insights',
  notifications: 'Notifications',
  future: 'Future Witness',
  time_bridge: 'Time Bridge',
  profile: 'Your profile',
  settings: 'Workspace settings',
};
/** Sidebar sections. Items a role or a personal space cannot use are filtered out, and empty sections disappear. */
const NAV_GROUPS: { id: string; label: string; defaultOpen: boolean; items: [View, typeof FiGrid][] }[] = [
  { id: 'home', label: '', defaultOpen: true, items: [['overview', FiGrid], ['briefing', FiCompass], ['notifications', FiBell]] },
  { id: 'records', label: 'Records', defaultOpen: true, items: [['records', FiFileText], ['drafts', FiEdit3], ['approvals', FiCheckCircle], ['archive', FiArchive]] },
  { id: 'decisions', label: 'Decisions', defaultOpen: false, items: [['votes', FiCheckSquare], ['agenda', FiClipboard], ['actions', FiList], ['goals', FiTarget]] },
  { id: 'foresight', label: 'Foresight', defaultOpen: false, items: [['future', FiActivity], ['time_bridge', FiClock]] },
  { id: 'keepsakes', label: 'Keepsakes', defaultOpen: false, items: [['memories', FiHeart], ['quotes', FiMessageCircle], ['favorites', FiStar]] },
  { id: 'manage', label: 'Manage', defaultOpen: false, items: [['branches', FiLayers], ['subspaces', FiLayers], ['members', FiUsers], ['insights', FiBarChart2], ['activity', FiEye]] },
];
const NAV_GROUPS_KEY = 'minutes-nav-groups';
/** The workspace last used on this device, per person, so a fresh visit returns there. */
const lastWorkspaceKey = (userId: string) => `minutes-last-workspace:${userId}`;
function rememberedWorkspace(userId: string, spaces: { id: string }[]) {
  try {
    const id = localStorage.getItem(lastWorkspaceKey(userId));
    if (id && spaces.some((space) => space.id === id)) return id;
  } catch {
    /* Storage unavailable: start with the first workspace. */
  }
  return spaces[0]?.id || '';
}
const icons = {
  private: FiLock,
  branch: FiLayers,
  subspace: FiLayers,
  workspace: FiUsers,
  public: FiGlobe,
};
function Status({ record, personal = false }: { record: MinutesRecord; personal?: boolean }) {
  if (personal) {
    const state = record.publication === 'archived' ? 'Archived' : record.approval === 'approved' ? 'Finalized' : 'Draft';
    return (
      <div className="mn-record-states">
        <span aria-label={`Status: ${state}`} className={`mn-status mn-status-${state === 'Finalized' ? 'approved' : state === 'Archived' ? 'archived' : 'draft'}`}>
          <span />
          {state}
        </span>
      </div>
    );
  }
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
export default function MinutesApp(props: MinutesPageProps) {
  return (
    <ConfirmProvider>
      <MinutesWorkspace {...props} />
    </ConfirmProvider>
  );
}
function MinutesWorkspace({ user, authAvailable }: MinutesPageProps) {
  const confirm = useConfirm();
  const router = useRouter();
  const handledRoute = useRef(false);
  // Becomes true once the address has been applied, so the address is only rewritten from settled state.
  const [placeReady, setPlaceReady] = useState(false);
  const demo = !user;
  // Before anything reads the saved demo, move its dates up to today so nothing in it expires.
  useState(() => {
    if (demo && typeof window !== 'undefined')
      try {
        refreshDemoDates(window.localStorage, lagosDay(), DEMO_STORAGE_KEY);
      } catch {
        /* Storage unavailable: the fresh sample is already relative to today. */
      }
    return null;
  });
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
  const [voteNoticeCount, setVoteNoticeCount] = useState(0);
  // Bumped when updates are read, so the bell count refreshes straight away.
  const [noticeTick, setNoticeTick] = useState(0);
  const [mobile, setMobile] = useState(false);
  // Which sidebar sections are open, remembered in this browser.
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try {
      setOpenGroups(JSON.parse(localStorage.getItem(NAV_GROUPS_KEY) || '{}'));
    } catch {
      /* Unreadable: the defaults apply. */
    }
  }, []);
  // Arriving on a page opens its section, so the current page is always visible in the sidebar.
  useEffect(() => {
    const group = NAV_GROUPS.find((entry) => entry.label && entry.items.some(([item]) => item === view));
    if (group) setOpenGroups((all) => ((all[group.id] ?? group.defaultOpen) ? all : { ...all, [group.id]: true }));
  }, [view]);
  const [workspaceMenu, setWorkspaceMenu] = useState(false);
  const [modal, setModal] = useState<
    'create' | 'workspace' | 'branch' | 'subspace' | 'invite' | 'permissions' | null
  >(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [correctionLinks, setCorrectionLinks] = useState<{ source: CorrectionLink | null; correction: CorrectionLink | null; trail: CorrectionLink[] } | null>(null);
  const [correctionReason, setCorrectionReason] = useState('');
  const [showCorrectionForm, setShowCorrectionForm] = useState(false);
  const [pendingRecord, setPendingRecord] = useState<{ workspaceId: string; recordId: string } | null>(null);
  const [taskProgress, setTaskProgress] = useState<{ actionId: string; userId: string; done: boolean }[]>([]);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [uploadLimits, setUploadLimits] = useState<(UploadLimits & { availableBytes: number }) | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [queuedCaption, setQueuedCaption] = useState('');
  const [quotes, setQuotes] = useState<(QuoteItem & { workspaceId: string })[]>(
    initialDemo?.quotes.filter((quote) => quote.status === 'scheduled') || []
  );
  const [goals, setGoals] = useState<MinutesGoal[]>(initialDemo?.goals || []);
  const [demoAttachments, setDemoAttachments] = useState<DemoAttachment[]>(initialDemo?.attachments || []);
  const [demoTaskProgress, setDemoTaskProgress] = useState<DemoTaskProgress[]>(initialDemo?.taskProgress || []);
  const [demoActorId, setDemoActorId] = useState(DEMO_USER.id);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [memoryDocuments, setMemoryDocuments] = useState<MemoryDocument[]>([]);
  const [memoriesLoading, setMemoriesLoading] = useState(false);
  const [demoFavorites, setDemoFavorites] = useState<FavoriteEntry[]>(initialDemo?.favorites || []);
  const [demoVotes, setDemoVotes] = useState<MinutesResolution[]>(initialDemo?.resolutions || []);
  const [favoriteData, setFavoriteData] = useState<{ memories: MemoryItem[]; quotes: FavoriteQuote[] }>({ memories: [], quotes: [] });
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [briefingData, setBriefingData] = useState<BriefingData>({ decisions: [], actions: [] });
  const [briefingQuery, setBriefingQuery] = useState('');
  const [savedBriefingWindow, setBriefingWindow] = useLocalPref<BriefingWindow>(LOCAL_PREFS.briefingWindow, DEFAULT_BRIEFING_WINDOW);
  const briefingWindow = isBriefingWindow(savedBriefingWindow) ? savedBriefingWindow : DEFAULT_BRIEFING_WINDOW;
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingMoreLoading, setBriefingMoreLoading] = useState<'decisions' | 'actions' | null>(null);
  const [briefingPages, setBriefingPages] = useState<{
    decisions: { page: number; hasMore: boolean; nextCursor?: string | null };
    actions: { page: number; hasMore: boolean; nextCursor?: string | null };
  }>({ decisions: { page: 1, hasMore: false }, actions: { page: 1, hasMore: false } });
  const briefingGeneration = useRef(0);
  const pendingLikes = useRef(new Set<string>());
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState<RecordContent>(emptyContent);
  const [recordBranch, setRecordBranch] = useState('');
  const [recordSubspace, setRecordSubspace] = useState('');
  const [publishVisibility, setPublishVisibility] =
    useState<Visibility>('workspace');
  const [reviewFeedback, setReviewFeedback] = useState('');
  // Whether a branch or subspace record goes to headquarters for review instead of its own administrators.
  const [sendToHeadquarters, setSendToHeadquarters] = useState(false);
  // Look-ahead tools on a record: shown unless turned off in the profile, and folded until opened.
  const [showForesight] = useLocalPref(LOCAL_PREFS.foresightTools, true);
  const [foresightOpen, setForesightOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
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
  const [inviteEmailed, setInviteEmailed] = useState(false);
  const [invitations, setInvitations] = useState<InvitationSummary[]>([]);
  const fullWorkspace = workspaces.find((w) => w.id === workspaceId);
  // In the demo, "View as" lets visitors act as anyone in the sample workspace.
  const demoActor = demo ? fullWorkspace?.members.find((person) => person.userId === demoActorId) : undefined;
  const identity = user || (demoActor
    ? { id: demoActor.userId, name: demoActor.name, email: demoActor.email }
    : DEMO_USER);
  useEffect(() => {
    if (demo) {
      setVoteNoticeCount(demoVotes.filter((vote) => vote.status === 'open' && new Date(vote.closesAt).getTime() > Date.now() &&
        ((vote.eligibleIds.includes(identity.id) && !vote.ballots.some((ballot) => ballot.userId === identity.id) &&
          !(vote.proxies || []).some((grant) => grant.fromId === identity.id)) ||
          (vote.proxies || []).some((grant) => grant.toId === identity.id && !vote.ballots.some((ballot) => ballot.userId === grant.fromId)))).length);
      return;
    }
    let active = true;
    const refresh = () => request('notifications').then((data) => { if (active) setVoteNoticeCount((data.notifications?.length || 0) + (data.futureTests?.length || 0) + (data.unread || 0)); }).catch(() => undefined);
    refresh();
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [demo, demoVotes, identity.id, view, noticeTick]);
  // A Lagos member sees Lagos only: no headquarters staff, no other branches, no hidden subspaces.
  const workspace = useMemo(
    () => (demo && fullWorkspace ? workspaceForMember(fullWorkspace, identity.id) : fullWorkspace),
    [demo, fullWorkspace, identity.id]
  );
  const demoSince = briefingSince(briefingWindow);
  const [searchOpen, setSearchOpen] = useState(false);
  const [savedLanguage] = useLocalPref<Language>(LOCAL_PREFS.language, 'en');
  const language: Language = isLanguage(savedLanguage) ? savedLanguage : 'en';
  const t = (key: string, fallback: string) => translate(language, key, fallback);
  const viewLabel = (item: View) => t(`view.${item}`, viewNames[item]);
  useEffect(() => {
    document.documentElement.lang = LANGUAGES[language].html;
  }, [language]);
  // Ctrl+K or Cmd+K searches from anywhere, as in most apps.
  useEffect(() => {
    const open = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', open);
    return () => window.removeEventListener('keydown', open);
  }, []);
  // Profile pictures: the demo keeps its own; signed in, fetch the people this workspace shows.
  useEffect(() => {
    if (demo) {
      loadDemoAvatars();
      const reload = (event: Event) => {
        if (event instanceof CustomEvent && event.detail === '*') loadDemoAvatars();
      };
      window.addEventListener('minutes-demo-extra', reload);
      return () => window.removeEventListener('minutes-demo-extra', reload);
    }
    if (!user) return;
    let active = true;
    request(workspaceId ? `avatars?workspaceId=${encodeURIComponent(workspaceId)}` : 'avatars')
      .then((data) => { if (active) mergeAvatars(data.avatars || {}); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [demo, user, workspaceId]);
  const demoBriefing = useMemo<BriefingData>(() => {
    if (!demo) return { decisions: [], actions: [] };
    const pages = workspaces
      .filter((space) => !!membership(space, identity.id))
      .map((space) => projectBriefing(space, identity.id, records.filter((record) => !demoSince || record.date >= demoSince), records, demoTaskProgress, briefingQuery));
    return sortBriefing({
      decisions: pages.flatMap((page) => page.decisions),
      actions: pages.flatMap((page) => page.actions),
    });
  }, [demo, workspaces, identity.id, records, demoTaskProgress, briefingQuery, demoSince]);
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
    if (demo || !('serviceWorker' in navigator)) return;
    const received = (event: MessageEvent) => {
      if (event.data?.type === 'RECORD_SAVE_REJECTED') {
        setNotice('An offline save needs review. Open offline drafting and retry after checking your access or record revision.');
        return;
      }
      if (event.data?.type !== 'RECORD_SAVE_REPLAYED') return;
      setNotice('An offline draft was saved to Minutes.');
      if (event.data.workspaceId === workspaceId)
        request(`records?workspaceId=${encodeURIComponent(workspaceId)}`).then((data) => setRecords(data.records)).catch(() => undefined);
    };
    navigator.serviceWorker.addEventListener('message', received);
    return () => navigator.serviceWorker.removeEventListener('message', received);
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
  /** Where a record belongs. Branches outside your view are not named. */
  const placeOf = (record: MinutesRecord) =>
    record.subspaceId
      ? workspace?.subspaces?.find((space) => space.id === record.subspaceId)?.name || 'Subspace'
      : record.branchId
        ? workspace?.branches.find((branch) => branch.id === record.branchId)?.name || 'Another branch'
        : workspace?.kind === 'group' ? 'Whole group' : 'Headquarters';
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
  const demoLikes = (kind: FavoriteKind, itemId: string, itemWorkspaceId: string): LikeSummary => {
    const space = workspaces.find((entry) => entry.id === itemWorkspaceId);
    return summarizeLikes(
      demoFavorites.filter((entry) => entry.kind === kind && entry.itemId === itemId),
      identity.id,
      space ? workspaceForMember(space, identity.id).members : []
    );
  };
  const scopedQuotes = quotes
    .filter((quote) => quote.workspaceId === workspaceId)
    .map((quote) => (demo ? { ...quote, likes: demoLikes('quote', quote.id, quote.workspaceId) } : quote));
  const showingQuote = scopedQuotes.find((quote) => isShowing(quote));
  const memberHQ = !!member && isHeadquarters(member);
  const spacesExist = workspace?.kind === 'organization' ? workspace.branches.length > 0 : workspace?.kind === 'group' ? (workspace.subspaces || []).length > 0 : false;
  // Headquarters starts on its own records; a branch's internal records appear when headquarters opens that branch.
  const lensDefault = memberHQ && spacesExist ? 'main' : 'all';
  const hasLocalAdmin = (record: MinutesRecord) => !!fullWorkspace && spaceHasAdmin(fullWorkspace, record);
  // The same routing fact the server works out, so the buttons offered match what the server allows.
  const recordContext = (record: MinutesRecord) => ({ spaceHasAdmin: hasLocalAdmin(record) });
  const inLens = (r: MinutesRecord) =>
    branchFilter === 'all'
      ? true
      : branchFilter === 'main'
        ? onHeadquartersList(r) || (r.approval === 'pending' && !hasLocalAdmin(r))
        : r.branchId === branchFilter || r.subspaceId === branchFilter;
  const lensed = scoped.filter(inLens);
  const active = lensed.filter((r) => r.publication !== 'archived');
  const pending = active.filter((r) => r.approval === 'pending');
  // What this person can decide on, in the place they are looking at.
  const toReview = member ? pending.filter((r) => canAct(r, member, 'approve', recordContext(r))) : [];
  const selected = records.find((r) => r.id === selectedId);
  useEffect(() => {
    setCorrectionLinks(null);
    setShowCorrectionForm(false);
    setCorrectionReason('');
    if (!selectedId || !workspaceId) return;
    if (demo) {
      const record = records.find((item) => item.id === selectedId);
      const actor = fullWorkspace && membership(fullWorkspace, identity.id);
      const source = records.find((item) => item.id === record?.correctionOfId && actor && canRead(item, actor));
      const correction = records.find((item) => item.correctionOfId === selectedId && actor && canRead(item, actor));
      setCorrectionLinks({ source: source ? correctionLink(source) : null, correction: correction ? correctionLink(correction) : null,
        trail: [source, record, correction].filter((item): item is MinutesRecord => !!item).map(correctionLink) });
      return;
    }
    let active = true;
    request(`corrections?workspaceId=${encodeURIComponent(workspaceId)}&recordId=${encodeURIComponent(selectedId)}`)
      .then((data) => { if (active) setCorrectionLinks({ source: data.source || null, correction: data.correction || null, trail: data.trail || [] }); })
      .catch(() => { if (active) setCorrectionLinks({ source: null, correction: null, trail: [] }); });
    return () => { active = false; };
    // The selected record is already present when its ID changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, selectedId, workspaceId, demoActorId]);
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
  const isHQ = !!member && isHeadquarters(member);
  const personal = workspace?.kind === 'personal';
  const canWriteAnywhere = !!member && !!workspace && (isHQ ||
    workspace.branches.some((branch) => canCreate(member, branch.id)) ||
    (workspace.subspaces || []).some((space) => canCreate(member, null, space.id)));
  const isReviewer = !!member && !personal && !!workspace && (hasPresetPermission(member.role, 'review_record') ||
    workspace.branches.some((branch) => branchAccess(member, branch.id) === 'admin') ||
    (workspace.subspaces || []).some((space) => subspaceAccess(member, space.id) === 'admin'));
  const adminOf = (kind: SpaceKind, id: string) =>
    !!member && (kind === 'branch' ? branchAccess(member, id) : subspaceAccess(member, id)) === 'admin';
  const hasSpaces = workspace?.kind === 'organization'
    ? isHQ || workspace.branches.length > 0
    : workspace?.kind === 'group' ? isHQ || (workspace.subspaces || []).length > 0 : false;
  const allowedViews = new Set<View>([
    'overview', 'records', 'memories', 'quotes', 'favorites', 'briefing', 'future', 'time_bridge', 'actions', 'goals', 'settings', 'profile',
    ...(personal ? [] : (['notifications'] as View[])),
    ...(canWriteAnywhere || scoped.some((r) => r.authorId === identity.id && r.publication === 'draft') ? (['drafts'] as View[]) : []),
    ...(isReviewer ? (['approvals'] as View[]) : []),
    ...(workspace?.kind === 'organization' && hasSpaces ? (['branches'] as View[]) : []),
    ...(workspace?.kind === 'group' && hasSpaces ? (['subspaces'] as View[]) : []),
    ...(workspace && !personal ? (['members', 'votes', 'agenda'] as View[]) : []),
    ...(workspace && canViewActivity(member, workspace) ? (['activity'] as View[]) : []),
    ...(workspace && canViewInsights(member, workspace) ? (['insights'] as View[]) : []),
    ...(isHQ || scoped.some((r) => r.publication === 'archived') ? (['archive'] as View[]) : []),
  ]);
  const allowedKey = Array.from(allowedViews).join(',');
  const reviewerNoun = workspace?.kind === 'group' ? 'the group administrators' : 'headquarters';
  const attention = ((): { eyebrow: string; title: string; text: string; items: MinutesRecord[]; link: { label: string; view: View; filter?: string } } | null => {
    if (!member || !workspace) return null;
    if (personal) {
      const drafts = active.filter((r) => r.approval !== 'approved');
      return { eyebrow: 'YOUR DRAFTS', title: drafts.length ? 'Ready to finish?' : 'All finished.',
        text: drafts.length ? `${drafts.length} ${drafts.length === 1 ? 'draft is' : 'drafts are'} not finalized yet.` : 'Every record here is finalized.',
        items: drafts, link: { label: 'View my drafts', view: 'drafts' } };
    }
    if (isReviewer)
      return { eyebrow: 'NEEDS YOUR ATTENTION', title: toReview.length ? 'A decision starts here.' : 'All caught up.',
        text: toReview.length ? `${toReview.length} ${toReview.length === 1 ? 'record is' : 'records are'} waiting for your review.` : 'No records are waiting for review.',
        items: toReview, link: { label: 'View review queue', view: 'approvals' } };
    const publishable = active.filter((r) => r.approval === 'approved' && r.publication === 'draft' && canAct(r, member, 'publish', recordContext(r)));
    if (publishable.length)
      return { eyebrow: 'READY TO PUBLISH', title: 'Approved and waiting for you.',
        text: `${publishable.length} approved ${publishable.length === 1 ? 'record is' : 'records are'} ready to publish.`,
        items: publishable, link: { label: 'View records', view: 'records' } };
    const toFix = active.filter((r) => r.authorId === identity.id && r.approval === 'changes_requested');
    if (toFix.length)
      return { eyebrow: 'CHANGES REQUESTED', title: 'Feedback is waiting.',
        text: `${toFix.length} of your drafts ${toFix.length === 1 ? 'needs' : 'need'} changes before review.`,
        items: toFix, link: { label: 'View my drafts', view: 'drafts' } };
    const inReview = active.filter((r) => r.approval === 'pending');
    if (canWriteAnywhere && inReview.length)
      return { eyebrow: 'IN REVIEW', title: 'With the reviewers.',
        text: `${inReview.length} ${inReview.length === 1 ? 'record is' : 'records are'} waiting for review.`,
        items: inReview, link: { label: 'View records', view: 'records', filter: 'review' } };
    const mine = active.flatMap((record) => record.actions
      .filter((item) => !item.done && item.assigneeIds?.includes(identity.id))
      .map((item) => ({ ...item, record })));
    return { eyebrow: 'ASSIGNED TO YOU', title: mine.length ? 'Your next steps.' : 'All caught up.',
      text: mine.length ? `${mine.length} open ${mine.length === 1 ? 'action item is' : 'action items are'} assigned to you.` : 'Nothing is waiting on you right now.',
      items: mine.map((task) => task.record), link: { label: 'View action items', view: 'actions' } };
  })();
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
    setPlaceReady(true);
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
      // After accepting an invitation, say plainly what the person can now reach.
      const joined = workspaces.find((space) => space.id === router.query.workspaceId);
      const me = joined && membership(joined, identity.id);
      if (router.query.joined && joined && me) {
        const role = joined.kind === 'group' && me.role === 'head_admin' ? 'Group administrator' : roleLabels[me.role];
        const spaces = isHeadquarters(me) ? [] : [
          ...joined.branches.filter((branch) => branchAccess(me, branch.id))
            .map((branch) => `${branch.name} (${accessLabels[branchAccess(me, branch.id)!].toLowerCase()})`),
          ...(joined.subspaces || []).filter((space) => subspaceAccess(me, space.id))
            .map((space) => `${space.name} (${accessLabels[subspaceAccess(me, space.id)!].toLowerCase()})`),
        ];
        setNotice(`Welcome to ${joined.name}. You joined as ${role}${spaces.length ? ` with access to ${spaces.join(', ')}` : ''}.`);
      }
    }
  }, [router.isReady, router.query, loading, workspaces, demo, ready, identity.id]);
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
          // Saved demos keep the sample's description and print colour when they have none of their own.
          const sampleSpaces = demoState().workspaces;
          setWorkspaces(parsed.workspaces.map((space) => {
            const sample = sampleSpaces.find((entry) => entry.id === space.id);
            const described = sample && space.description === undefined ? { ...space, description: sample.description, printColor: space.printColor || sample.printColor } : space;
            return sample && described.aiDrafting === undefined ? { ...described, aiDrafting: !!sample.aiDrafting } : described;
          }));
          // Demos saved before review routing existed: sample records take the sample's routing, others stay in their space.
          const sample = demoState().records;
          setRecords(
            parsed.records.map((record) =>
              record.reviewBy || (!record.branchId && !record.subspaceId)
                ? record
                : { ...record, reviewBy: sample.find((entry) => entry.id === record.id)?.reviewBy || (record.approval === 'pending' ? 'headquarters' : 'space') }
            )
          );
          setWorkspaceId(rememberedWorkspace('demo', parsed.workspaces));
          if (Array.isArray(parsed.goals)) setGoals(parsed.goals);
          if (Array.isArray(parsed.quotes)) setQuotes(parsed.quotes.filter((quote) => quote.status !== 'cancelled'));
          if (Array.isArray(parsed.attachments)) {
            // Sample files added in later versions join a saved demo (the demo cannot delete files).
            const stored = parsed.attachments;
            const records = parsed.records;
            setDemoAttachments([
              ...stored,
              ...sampleAttachments().filter((sample) => !stored.some((entry) => entry.id === sample.id) && records.some((record) => record.id === sample.recordId)),
            ]);
          }
          if (Array.isArray(parsed.taskProgress)) setDemoTaskProgress(parsed.taskProgress);
          if (Array.isArray(parsed.favorites)) setDemoFavorites(parsed.favorites);
          if (Array.isArray(parsed.resolutions)) setDemoVotes(parsed.resolutions);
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
        favorites: demoFavorites,
        resolutions: demoVotes,
      };
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
    } catch {
      setError(
        'Your browser could not save these changes. Export important records before closing this tab.'
      );
    }
  }, [demo, ready, workspaces, records, goals, quotes, demoAttachments, demoTaskProgress, demoFavorites, demoVotes]);
  // A demo persona only exists in its own workspace; fall back to the owner elsewhere.
  useEffect(() => {
    if (demo && fullWorkspace && !fullWorkspace.members.some((person) => person.userId === demoActorId))
      setDemoActorId(DEMO_USER.id);
  }, [demo, fullWorkspace, demoActorId]);
  useEffect(() => {
    if (demo) return;
    let cancelled = false;
    request('workspaces')
      .then((data) => {
        if (!cancelled) {
          setWorkspaces(data.workspaces);
          setWorkspaceId(rememberedWorkspace(user?.id || 'demo', data.workspaces));
          try { localStorage.setItem('minutes-offline-context-v1', JSON.stringify({ user, workspaces: data.workspaces, savedAt: new Date().toISOString() })); }
          catch { /* Browser storage may be disabled. */ }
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
      .then((data) => {
        if (cancelled) return;
        setMemories(data.media || []);
        setMemoryDocuments(data.documents || []);
      })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setMemoriesLoading(false); });
    return () => { cancelled = true; };
  }, [demo, view]);
  useEffect(() => {
    if (demo || view !== 'favorites') return;
    let cancelled = false;
    setFavoritesLoading(true);
    request('favorites')
      .then((data) => { if (!cancelled) setFavoriteData({ memories: data.memories || [], quotes: data.quotes || [] }); })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setFavoritesLoading(false); });
    return () => { cancelled = true; };
  }, [demo, view]);
  useEffect(() => {
    if (demo || view !== 'briefing') return;
    const generation = ++briefingGeneration.current;
    let cancelled = false;
    setBriefingLoading(true);
    const timer = setTimeout(() => {
      request(`briefing?${new URLSearchParams({ q: briefingQuery, window: briefingWindow })}`)
        .then((data) => {
          if (cancelled || generation !== briefingGeneration.current) return;
          setBriefingData({ decisions: data.decisions || [], actions: data.actions || [] });
          setBriefingPages(data.pagination || { decisions: { page: 1, hasMore: false }, actions: { page: 1, hasMore: false } });
        })
        .catch((e) => { if (!cancelled) setError(e.message); })
        .finally(() => { if (!cancelled) setBriefingLoading(false); });
    }, briefingQuery ? 250 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [demo, view, briefingQuery, briefingWindow]);
  async function loadMoreBriefing(section: 'decisions' | 'actions') {
    if (demo || briefingLoading || briefingMoreLoading || !briefingPages[section].hasMore) return;
    const generation = briefingGeneration.current;
    const nextPage = briefingPages[section].page + 1;
    setBriefingMoreLoading(section);
    try {
      const params = new URLSearchParams({ q: briefingQuery, window: briefingWindow });
      if (briefingPages[section].nextCursor) params.set(section === 'decisions' ? 'decisionCursor' : 'actionCursor', briefingPages[section].nextCursor!);
      else params.set(section === 'decisions' ? 'decisionPage' : 'actionPage', String(nextPage));
      const data = await request(`briefing?${params}`);
      if (generation !== briefingGeneration.current) return;
      setBriefingData((current) => section === 'decisions'
        ? { ...current, decisions: [...current.decisions, ...(data.decisions || [])] }
        : { ...current, actions: [...current.actions, ...(data.actions || [])] });
      setBriefingPages((current) => ({ ...current, [section]: { ...data.pagination[section], page: nextPage } }));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to load more.');
    } finally {
      setBriefingMoreLoading(null);
    }
  }
  const demoMemories: MemoryItem[] = demo
    ? demoAttachments.filter((item) => item.shareInMemories && isMedia(item.mime)).flatMap((item) => {
        const space = workspaces.find((entry) => entry.id === item.workspaceId);
        const record = records.find((entry) => entry.id === item.recordId);
        const person = space && membership(space, identity.id);
        if (!space || !record || !person || !canRead(record, person)) return [];
        return [{ id: item.id, workspaceId: space.id, workspaceName: space.name, recordId: record.id, recordTitle: record.title,
          recordDate: record.date, filename: item.filename, mime: item.mime, caption: item.caption, src: item.src,
          createdAt: item.createdAt, likes: demoLikes('memory', item.id, item.workspaceId), canEditCaption: canAttach(record, person) }];
      }).sort((a, b) => b.recordDate.localeCompare(a.recordDate))
    : [];
  // Documents ride along with their record's album (same rule as the server: only records shown in Memories).
  const demoMemoryDocuments: MemoryDocument[] = demo
    ? demoAttachments
        .filter((item) => !isMedia(item.mime) && demoMemories.some((memory) => memory.workspaceId === item.workspaceId && memory.recordId === item.recordId))
        .map(({ id, workspaceId, recordId, filename, mime, size, createdAt, src }) => ({ id, workspaceId, recordId, filename, mime, size, createdAt, src }))
    : [];
  useEffect(() => {
    if (workspace && !allowedViews.has(view)) setView('overview');
    // allowedKey stands for allowedViews, which is rebuilt each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace, allowedKey, view]);
  useEffect(() => {
    setBranchFilter(lensDefault);
  }, [workspaceId, lensDefault]);
  useEffect(() => {
    setSendToHeadquarters(selected?.reviewBy === 'headquarters' && !!(selected.branchId || selected.subspaceId));
    setForesightOpen(false);
    // Only a different record resets the choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(timeout);
  }, [notice]);

  // Tabs differ by workspace kind; a tab from another kind of workspace falls back to "All records".
  const recordFilter = personal
    ? (['all', 'finalized', 'drafts'].includes(filter) ? filter : 'all')
    : filter === 'finalized' ? 'all' : filter;
  const filtered = active
    .filter((r) => {
      // In a personal space a draft is anything not yet finalized; finalizing locks without publishing.
      const isDraft = personal ? r.approval !== 'approved' : r.publication === 'draft';
      if (view === 'drafts' && (r.authorId !== identity.id || !isDraft)) return false;
      if (view === 'approvals' && !toReview.includes(r)) return false;
      if (recordFilter === 'published' && r.publication !== 'published') return false;
      if (recordFilter === 'finalized' && r.approval !== 'approved') return false;
      if (recordFilter === 'drafts' && !isDraft) return false;
      if (recordFilter === 'review' && r.approval !== 'pending') return false;
      return (
        `${r.title} ${r.authorName} ${r.discussion}`
          .toLowerCase()
          .includes(query.toLowerCase())
      );
    })
    .sort((a, b) => b.date.localeCompare(a.date));
  // Where you are lives in the address (workspace, page and open record), so a refresh returns you there.
  useEffect(() => {
    if (!placeReady || !workspaceId) return;
    const next: Record<string, string> = { workspaceId };
    if (view !== 'overview') next.view = view;
    if (selectedId && records.some((record) => record.id === selectedId && record.workspaceId === workspaceId)) next.recordId = selectedId;
    // Compare with the address bar itself: the router's copy can lag behind a pending replace.
    const current = new URLSearchParams(window.location.search);
    const same = Array.from(current.keys()).length === Object.keys(next).length && Object.entries(next).every(([key, value]) => current.get(key) === value);
    if (!same) router.replace({ pathname: router.pathname, query: next }, undefined, { shallow: true, scroll: false });
    try {
      localStorage.setItem(lastWorkspaceKey(user?.id || 'demo'), workspaceId);
    } catch {
      /* Storage unavailable: the address still keeps your place. */
    }
    // router is stable for this purpose; reacting to its query would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeReady, workspaceId, view, selectedId, records, user?.id]);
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
  function openCreate(spaceId?: string, type: RecordContent['type'] = 'meeting') {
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
    setContent({ ...emptyContent(), type });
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
    setQueuedCaption('');
    setEditing(false);
    setModal('create');
    setError('');
  }
  /** The demo's calendar file, built by the same rules as a real subscription. */
  /** What the demo visitor can see across the sample workspaces, by the same rules as the server. */
  function demoPersonalSource() {
    const spaces = workspaces.flatMap((space) => {
      const person = membership(space, identity.id);
      return person ? [{ workspace: space, member: person }] : [];
    });
    const readable = records.filter((record) => spaces.some(({ workspace: space, member: person }) => space.id === record.workspaceId && canRead(record, person)));
    const now = new Date();
    const votes = demoVotes.flatMap((vote) => {
      const entry = spaces.find(({ workspace: space }) => space.id === vote.workspaceId);
      if (!entry || !canReadResolution(vote, entry.member)) return [];
      const current = { ...vote, ...(settle(vote, entry.workspace, now) || {}) };
      return [resolutionView(current, entry.workspace, identity.id, workspaceForMember(entry.workspace, identity.id).members)];
    });
    return { spaces, readable, now, votes };
  }
  /** The demo's reminder and digest emails, built by the same rules as real ones. Nothing is sent. */
  function demoEmails() {
    const { spaces, readable, now, votes } = demoPersonalSource();
    const source = {
      userId: identity.id,
      today: now.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' }),
      now,
      spaces,
      records: readable,
      progress: demoTaskProgress.filter((entry) => entry.userId === identity.id),
      votes,
      bridges: [],
      goals: goals.filter((goal) => spaces.some(({ workspace: space, member: person }) => space.id === goal.workspaceId && canReadGoal(goal, person))),
    };
    const url = window.location.origin;
    const items = collectReminders(source);
    const digest = buildDigest(source);
    return {
      reminders: items.length ? remindersEmail({ name: identity.name, items, url }) : null,
      digest: digestIsEmpty(digest) ? null : digestEmail({ name: identity.name, digest, url }),
    };
  }
  function demoCalendar() {
    const { spaces, readable, now, votes } = demoPersonalSource();
    const events = collectCalendarEvents({
      userId: identity.id,
      origin: window.location.origin,
      today: now.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' }),
      spaces,
      records: readable,
      progress: demoTaskProgress.filter((entry) => entry.userId === identity.id),
      resolutions: votes,
      goals: goals.filter((goal) => spaces.some(({ workspace: space, member: person }) => space.id === goal.workspaceId && canReadGoal(goal, person))),
    });
    return buildCalendar(`Minutes demo — ${identity.name}`, events, now);
  }
  /** A decided vote becomes a draft record in the same space, ready for the usual review. */
  function minuteResolution(vote: ResolutionView) {
    openCreate(vote.subspaceId || vote.branchId || undefined, 'meeting');
    const day = (value: string) => new Date(value).toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
    const closed = day(vote.closedAt || vote.closesAt);
    setContent({
      ...emptyContent(),
      type: 'meeting',
      title: `Resolution: ${vote.title}`,
      date: closed,
      attendees: `${vote.cast} of ${vote.eligible} eligible people voted`,
      discussion: `Decided between meetings by ${vote.secret ? 'secret ballot' : 'recorded vote'}. Proposed by ${vote.proposer}; voting opened ${formatDate(day(vote.opensAt), true)} and closed ${formatDate(closed, true)}${vote.closedEarly ? ' (closed early)' : ''}.`,
      decisions: `${vote.motion}\n${resultSentence(vote)}`,
    });
  }
  function openRecord(record: MinutesRecord) {
    setSelectedId(record.id);
    setPublishVisibility(record.visibility);
    setReviewFeedback('');
    setEditing(false);
  }
  const closeDialog = useCallback(() => {
    setQueuedFiles([]);
    setQueuedCaption('');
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
    const person = workspace.members.find((item) => item.userId === managedMemberId);
    if (person && !(await confirm({
      title: `Update ${person.name}'s access?`,
      message: `${roleName(assignedRole)}${assignedBranches.length ? ` in ${assignedBranches.map(branchLabel).join(', ')}` : ''}. The change applies immediately.`,
      confirmLabel: 'Update access',
    }))) return;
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
  async function uploadInto(record: MinutesRecord, files: File[], share: boolean, caption = '') {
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
          caption: isMedia(file.type) ? caption.trim().slice(0, 200) : '',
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
          `/api/attachments?workspaceId=${encodeURIComponent(record.workspaceId)}&recordId=${encodeURIComponent(record.id)}&shareInMemories=${shareThis}${caption.trim() && isMedia(file.type) ? `&caption=${encodeURIComponent(caption.trim())}` : ''}`,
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
  async function uploadFiles(record: MinutesRecord, files: File[], share: boolean, caption = ''): Promise<boolean> {
    const sharing = share && files.some((file) => isMedia(file.type));
    if (!(await confirm({
      title: files.length === 1 ? `Attach “${files[0].name}”?` : `Attach ${files.length} files?`,
      message: `${files.length === 1 ? 'It' : 'They'} will be added to “${record.title}”.${sharing ? ' Photos and videos also appear in Memories for everyone who can read this record.' : ''}`,
      confirmLabel: 'Attach',
    }))) return false;
    let done = false;
    await run(async () => {
      await uploadInto(record, files, share, caption);
      done = true;
      setNotice(files.length === 1 ? `${files[0].name} attached.` : `${files.length} files attached.`);
    });
    return done;
  }
  /**
   * Hearts respond instantly: no prompt, no toast. The heart itself shows the change and
   * clicking again undoes it. A refused request puts the previous state back.
   */
  async function toggleFavorite(kind: FavoriteKind, item: { id: string; workspaceId: string; likes?: LikeSummary }) {
    if (pendingLikes.current.has(item.id)) return;
    const adding = !item.likes?.liked;
    if (demo) {
      setDemoFavorites((all) => {
        const others = all.filter((entry) => !(entry.kind === kind && entry.itemId === item.id && entry.userId === identity.id));
        return adding ? [...others, { kind, itemId: item.id, userId: identity.id, workspaceId: item.workspaceId }] : others;
      });
      return;
    }
    const previous: LikeSummary = item.likes || { count: 0, liked: false, names: [], others: 0 };
    const apply = (likes: LikeSummary, keepInFavorites: boolean) => {
      if (kind === 'memory') setMemories((all) => all.map((entry) => (entry.id === item.id ? { ...entry, likes } : entry)));
      else setQuotes((all) => all.map((entry) => (entry.id === item.id ? { ...entry, likes } : entry)));
      setFavoriteData((data) => kind === 'memory'
        ? { ...data, memories: keepInFavorites ? data.memories.map((entry) => (entry.id === item.id ? { ...entry, likes } : entry)) : data.memories.filter((entry) => entry.id !== item.id) }
        : { ...data, quotes: keepInFavorites ? data.quotes.map((entry) => (entry.id === item.id ? { ...entry, likes } : entry)) : data.quotes.filter((entry) => entry.id !== item.id) });
    };
    const removedFromFavorites = kind === 'memory'
      ? favoriteData.memories.find((entry) => entry.id === item.id)
      : favoriteData.quotes.find((entry) => entry.id === item.id);
    pendingLikes.current.add(item.id);
    apply({ ...previous, liked: adding, count: Math.max(0, previous.count + (adding ? 1 : -1)) }, adding);
    try {
      const result = await request('favorites', 'POST', { workspaceId: item.workspaceId, kind, itemId: item.id, favorite: adding });
      apply(result.likes, adding);
    } catch (likeError) {
      apply(previous, true);
      if (!adding && removedFromFavorites)
        setFavoriteData((data) => kind === 'memory'
          ? { ...data, memories: data.memories.some((entry) => entry.id === item.id) ? data.memories : [removedFromFavorites as MemoryItem, ...data.memories] }
          : { ...data, quotes: data.quotes.some((entry) => entry.id === item.id) ? data.quotes : [removedFromFavorites as FavoriteQuote, ...data.quotes] });
      setError(likeError instanceof Error ? likeError.message : 'That like could not be saved.');
    } finally {
      pendingLikes.current.delete(item.id);
    }
  }
  /** Captions are edited by anyone who may attach files to the record. */
  async function saveCaption(item: MemoryItem, caption: string): Promise<boolean> {
    const next = caption.trim();
    let saved = false;
    await run(async () => {
      if (demo) {
        setDemoAttachments((all) => all.map((entry) => (entry.id === item.id ? { ...entry, caption: next } : entry)));
      } else {
        const result = await request('attachments', 'PATCH', { workspaceId: item.workspaceId, id: item.id, caption: next });
        const stored: string = result.attachment.caption;
        setMemories((all) => all.map((entry) => (entry.id === item.id ? { ...entry, caption: stored } : entry)));
        setFavoriteData((data) => ({ ...data, memories: data.memories.map((entry) => (entry.id === item.id ? { ...entry, caption: stored } : entry)) }));
        setAttachments((all) => all.map((entry) => (entry.id === item.id ? { ...entry, caption: stored } : entry)));
      }
      saved = true;
      setNotice(next ? 'Caption saved.' : 'Caption removed.');
    });
    return saved;
  }
  const memoryActions: MemoryActions = {
    onOpenRecord: (targetWorkspaceId, recordId) => openRecordIn(targetWorkspaceId, recordId),
    onToggleLike: (item) => toggleFavorite('memory', item),
    onSaveCaption: saveCaption,
    busy,
  };
  /** Memories and the profile can open a record in another workspace. */
  function openRecordIn(targetWorkspaceId: string, recordId: string) {
    if (targetWorkspaceId !== workspaceId) {
      setWorkspaceId(targetWorkspaceId);
      setSelectedId(null);
    }
    setView('overview');
    setPendingRecord({ workspaceId: targetWorkspaceId, recordId });
  }
  async function reloadWorkspaceData() {
    const [spaces, list, goalList] = await Promise.all([
      request('workspaces'),
      request(`records?workspaceId=${encodeURIComponent(workspaceId)}`),
      request(`goals?workspaceId=${encodeURIComponent(workspaceId)}`),
    ]);
    setWorkspaces(spaces.workspaces);
    setRecords(list.records);
    setGoals(goalList.goals || []);
  }
  /**
   * Deletes a branch or subspace after the two-step confirmation in its panel. Records and goals
   * move to the chosen destination (never deleted); everyone's access to the space is removed.
   */
  async function deleteSpace(kind: SpaceKind, id: string, destination: string | null, confirmName: string): Promise<boolean> {
    if (!fullWorkspace) return false;
    const spaces = kind === 'branch' ? fullWorkspace.branches : fullWorkspace.subspaces || [];
    const destinationName = destination
      ? spaces.find((item) => item.id === destination)?.name || 'another space'
      : kind === 'branch' ? 'headquarters' : 'the whole group';
    let completed = false;
    await run(async () => {
      if (demo) {
        let plan: ReturnType<typeof planSpaceDeletion>;
        try {
          plan = planSpaceDeletion(fullWorkspace, kind, id, destination, confirmName);
        } catch (planError) {
          throw new Error(planError instanceof SpaceError ? planError.message : 'This space cannot be deleted.');
        }
        const field = kind === 'branch' ? 'branchId' : 'subspaceId';
        const now = new Date().toISOString();
        setRecords((all) => all.map((record) => {
          if (record.workspaceId !== fullWorkspace.id || record[field] !== id) return record;
          const next: MinutesRecord = {
            ...record,
            [field]: destination,
            visibility: relocatedVisibility(record.visibility, kind, destination),
            updatedAt: now,
            revision: record.revision + 1,
            history: [...record.history],
          };
          next.history.push(historyEvent(next, identity, `Moved to ${destinationName} when ${plan.space.name} was deleted`, now));
          return next;
        }));
        setGoals((all) => all.map((goal) =>
          goal.workspaceId !== fullWorkspace.id || goal[field] !== id ? goal : {
            ...goal,
            [field]: destination,
            visibility: relocatedVisibility(goal.visibility, kind, destination),
            revision: goal.revision + 1,
          }));
        setWorkspaces((all) => all.map((item) => item.id !== fullWorkspace.id ? item : {
          ...item,
          ...(kind === 'branch'
            ? { branches: item.branches.filter((branch) => branch.id !== id), branchRevision: (item.branchRevision || 0) + 1 }
            : { subspaces: (item.subspaces || []).filter((space) => space.id !== id), subspaceRevision: (item.subspaceRevision || 0) + 1 }),
          members: item.members.map((person) => withoutSpace(person, kind, id)),
        }));
      } else {
        await request(kind === 'branch' ? 'branches' : 'subspaces', 'DELETE', {
          workspaceId,
          id,
          moveTo: destination,
          confirmName,
          ...(kind === 'branch'
            ? { branchRevision: fullWorkspace.branchRevision || 0 }
            : { subspaceRevision: fullWorkspace.subspaceRevision || 0 }),
        });
        await reloadWorkspaceData();
      }
      setInvitations((all) => all.filter((invitation) => kind === 'branch'
        ? !invitation.branchIds.includes(id)
        : !invitation.subspaceGrants?.some((grant) => grant.subspaceId === id)));
      if (branchFilter === id) setBranchFilter(lensDefault);
      setNotice(kind === 'branch'
        ? `Branch deleted. Its records and goals are kept in ${destinationName} as private.`
        : `Subspace deleted. Its records are kept and now belong to ${destinationName}.`);
      completed = true;
    });
    return completed;
  }
  async function resetDemo() {
    if (!(await confirm({
      title: 'Reset the demo?',
      message: 'Every change you made in the demo, including uploaded files, is erased and the sample comes back.',
      confirmLabel: 'Reset the demo',
      danger: true,
    }))) return;
    const fresh = demoState();
    setWorkspaces(fresh.workspaces);
    setRecords(fresh.records);
    setGoals(fresh.goals);
    setQuotes(fresh.quotes);
    setDemoAttachments(fresh.attachments);
    setDemoTaskProgress(fresh.taskProgress);
    setDemoFavorites(fresh.favorites);
    setDemoVotes(fresh.resolutions);
    setDemoActorId(DEMO_USER.id);
    await clearDemoFiles().catch(() => {});
    clearDemoExtras();
    try {
      localStorage.setItem(DEMO_ANCHOR_KEY, lagosDay());
    } catch {
      /* Nothing stored. */
    }
    switchWorkspace('demo-org');
    setNotice('Demo reset to the original sample.');
  }
  // The demo's record updates, read from its own history, comments and agenda.
  const [demoCommentList] = useDemoList<ReviewComment>('comments', seedComments, demo);
  const [demoAgendaList] = useDemoAgenda(demo);
  const [demoReads, setDemoReads] = useDemoList<string>('notice-reads', () => [], demo);
  const demoUpdates = useMemo(
    () =>
      demo
        ? demoNotices({ identityId: identity.id, workspaces, records, comments: demoCommentList, agenda: demoAgendaList }).map((notice) =>
            demoReads.includes(`${identity.id}:${notice.id}`) ? { ...notice, readAt: notice.createdAt } : notice
          )
        : [],
    [demo, identity.id, workspaces, records, demoCommentList, demoAgendaList, demoReads]
  );
  const bellCount = voteNoticeCount + (demo ? demoUpdates.filter((notice) => !notice.readAt).length : 0);
  const viewContext: ViewContext | null = workspace
    ? {
        demo,
        identity,
        workspace,
        member,
        allMembers: fullWorkspace?.members || workspace.members,
        busy,
        run,
        notify: setNotice,
        updateWorkspace: (update) => setWorkspaces((all) => all.map((item) => (item.id === workspace.id ? update(item) : item))),
      }
    : null;
  async function saveDraftRequest(method: 'POST' | 'PATCH', body: Record<string, unknown>): Promise<{ record?: MinutesRecord; queued?: boolean }> {
    const offlineMutationId = crypto.randomUUID();
    const payload = { ...body, offlineOwnerId: identity.id, offlineMutationId,
      ...(method === 'POST' ? { clientRecordId: crypto.randomUUID() } : {}) };
    try { return await request('records', method, payload); }
    catch (error) {
      if (navigator.onLine && !(error instanceof TypeError)) throw error;
      if (queuedFiles.length) throw new Error('The text draft is kept on this device. Reconnect to upload its attachments before saving.');
      writeDraft(draftKey(identity.id, workspaceId, method === 'PATCH' ? String(body.id) : null),
        { content, branchId: recordBranch, subspaceId: recordSubspace, savedAt: new Date().toISOString() });
      await queueRecordSave({ id: offlineMutationId, ownerId: identity.id, method, body: payload, createdAt: new Date().toISOString() });
      return { queued: true };
    }
  }
  async function saveRecord(event: FormEvent) {
    event.preventDefault();
    if (!workspace || !member) return;
    if (!content.title.trim()) {
      setError('Add a title before saving.');
      return;
    }
    const where = recordSubspace ? subspaceLabel(recordSubspace)
      : recordBranch ? branchLabel(recordBranch)
        : personal ? 'your personal space' : workspace.kind === 'group' ? 'the whole group' : 'headquarters';
    if (!(await confirm({
      title: editing ? 'Save your changes?' : 'Save this draft?',
      message: `${editing ? 'The draft is updated.' : `A new draft is created in ${where}.`} It stays restricted until it is ${personal ? 'finalized' : 'approved and published'}.${queuedFiles.length ? ` ${queuedFiles.length} attached ${queuedFiles.length === 1 ? 'file is' : 'files are'} uploaded with it.` : ''}`,
      confirmLabel: 'Save draft',
    }))) return;
    await run(async () => {
      if (!content.title.trim()) throw new Error('Add a title before saving.');
      let record: MinutesRecord;
      const now = new Date().toISOString();
      if (editing && selected) {
        if (!canAct(selected, member, 'save', recordContext(selected)))
          throw new Error('This record can no longer be edited.');
        const saved = demo ? null : await saveDraftRequest('PATCH', {
          workspaceId, id: selected.id, action: 'save', content, revision: selected.revision,
        }).catch((e) => reloadAfterConflict(e, selected.id));
        if (saved?.queued) { setModal(null); setNotice('Draft save queued. It will sync when you reconnect.'); return; }
        record = demo
          ? {
              ...selected,
              ...workflowChanges(selected, member, 'save', { content }),
              updatedAt: now,
              revision: selected.revision + 1,
              history: [...selected.history],
            }
          : saved!.record!;
        if (demo)
          record.history.push(historyEvent(record, identity, 'save', now));
        setRecords((all) => all.map((r) => (r.id === record.id ? record : r)));
      } else {
        if (!canCreate(member, recordBranch || null, recordSubspace || null))
          throw new Error('You cannot create a record in this branch.');
        const saved = demo ? null : await saveDraftRequest('POST', {
          workspaceId, branchId: recordBranch || null, subspaceId: recordSubspace || null, content,
        });
        if (saved?.queued) { setModal(null); setNotice('Draft save queued. It will sync when you reconnect.'); return; }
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
              reviewBy: 'space',
            }
          : saved!.record!;
        if (demo)
          record.history.push(
            historyEvent(record, identity, 'Created draft', now)
          );
        setRecords((all) => [record, ...all]);
      }
      // Saved: the copy kept on this device is no longer needed.
      clearDraft(draftKey(identity.id, workspaceId, editing ? selectedId : null));
      setModal(null);
      setEditing(false);
      setSelectedId(record.id);
      setPublishVisibility(record.visibility);
      // Files chosen in the editor are attached once the record exists.
      const files = queuedFiles;
      const caption = queuedCaption;
      setQueuedFiles([]);
      setQueuedCaption('');
      if (files.length) {
        try {
          await uploadInto(record, files, true, caption);
        } catch (uploadError) {
          throw new Error(`Your draft was saved, but a file was not attached: ${uploadError instanceof Error ? uploadError.message : 'upload failed'}`);
        }
      }
      setNotice(files.length ? `Draft saved with ${files.length} ${files.length === 1 ? 'file' : 'files'}.` : 'Your draft has been saved.');
    });
  }
  /** Audience names that fit the workspace: no "workspace" or "everyone" in a personal space. */
  const audienceLabel = (visibility: Visibility) =>
    visibility === 'workspace'
      ? workspace?.kind === 'group' ? 'Whole group' : 'Whole organization'
      : visibility === 'private' && personal ? 'Only me' : visibilityLabels[visibility];
  const audienceText = (visibility: Visibility, record: MinutesRecord) =>
    visibility === 'public' ? 'anyone with the link, including people without an account'
      : visibility === 'workspace' ? `everyone in ${workspace?.name}`
        : visibility === 'branch' ? `the people in ${record.branchId ? branchLabel(record.branchId) : 'its branch'}`
          : visibility === 'subspace' ? `the people in ${record.subspaceId ? subspaceLabel(record.subspaceId) : 'its subspace'}`
            : personal ? 'only you' : 'its author and the administrators';
  const roleName = (role: Role) =>
    workspace?.kind === 'group' && role === 'head_admin' ? 'Group administrator' : roleLabels[role];
  /** Who a submission goes to, in words. */
  function reviewerFor(record: MinutesRecord, toHeadquarters: boolean) {
    const top = workspace?.kind === 'group' ? 'the group administrators' : 'headquarters';
    // A branch or subspace without an administrator of its own is reviewed by headquarters.
    if ((!record.branchId && !record.subspaceId) || toHeadquarters || !hasLocalAdmin(record)) return top;
    const place = record.subspaceId ? subspaceLabel(record.subspaceId) : `the ${branchLabel(record.branchId!)} branch`;
    return `the administrators of ${place}`;
  }
  function actionPrompt(action: RecordAction, record: MinutesRecord): ConfirmOptions {
    const name = `“${record.title}”`;
    const reviewer = reviewerFor(record, sendToHeadquarters);
    switch (action) {
      case 'submit':
        return { title: `Submit ${name} for review?`, message: `It goes to ${reviewer}. You cannot edit it while it is being reviewed.`, confirmLabel: 'Submit for review' };
      case 'approve':
        return { title: `Approve ${name}?`, message: 'Its content will be locked for good. Approving does not publish it.', confirmLabel: 'Approve' };
      case 'request_changes':
        return { title: 'Send it back for changes?', message: 'The author sees your feedback and can edit the draft again.', confirmLabel: 'Request changes' };
      case 'publish':
        return { title: `Publish ${name}?`, message: `It becomes readable by ${audienceText(record.visibility, record)}.`, confirmLabel: 'Publish' };
      case 'unpublish':
        return { title: `Unpublish ${name}?`, message: 'Readers lose access straight away. It stays approved and can be published again.', confirmLabel: 'Unpublish', danger: true };
      case 'archive':
        return { title: `Archive ${name}?`, message: 'It leaves the active lists and any public page stops working. Archived records cannot be published again.', confirmLabel: 'Archive', danger: true };
      case 'set_visibility':
        return {
          title: `Change the audience to ${audienceLabel(publishVisibility)}?`,
          message: record.publication === 'published'
            ? `This takes effect immediately: ${audienceText(publishVisibility, record)} will be able to read it.`
            : 'This does not approve or publish it.',
          confirmLabel: 'Change audience',
        };
      default:
        return { title: 'Save your changes?', confirmLabel: 'Save' };
    }
  }
  /** One workflow step, through the API or, in the demo, with the same rules applied locally. */
  async function applyAction(record: MinutesRecord, action: RecordAction): Promise<MinutesRecord> {
    if (!member || !canAct(record, member, action, recordContext(record)))
      throw new Error('You cannot perform this action.');
    if (!demo)
      return (
        await request('records', 'PATCH', {
          workspaceId,
          id: record.id,
          action,
          revision: record.revision,
          ...(action === 'set_visibility' ? { visibility: publishVisibility } : {}),
          ...(action === 'request_changes' ? { note: reviewFeedback } : {}),
          ...(action === 'submit' ? { reviewBy: sendToHeadquarters ? 'headquarters' : 'space' } : {}),
        }).catch((e) => reloadAfterConflict(e, record.id))
      ).record;
    const now = new Date().toISOString();
    const changes = workflowChanges(record, member, action, {
      visibility: action === 'set_visibility' ? publishVisibility : undefined,
      note: reviewFeedback,
      reviewBy: sendToHeadquarters ? 'headquarters' : 'space',
    }, recordContext(record));
    const next: MinutesRecord = {
      ...record,
      ...changes,
      updatedAt: now,
      revision: record.revision + 1,
      history: [...record.history],
    };
    next.history.push(
      historyEvent(next, identity, action, now, action === 'request_changes' ? changes.reviewNote : undefined)
    );
    return next;
  }
  async function recordAction(action: RecordAction) {
    if (!selected || !member) return;
    if (!(await confirm(actionPrompt(action, selected)))) return;
    await run(async () => {
      const record = await applyAction(selected, action);
      setRecords((all) => all.map((r) => (r.id === record.id ? record : r)));
      setPublishVisibility(record.visibility);
      setReviewFeedback('');
      setNotice(
        action === 'submit'
          ? `Sent to ${reviewerFor(record, reviewedAtHeadquarters(record))} for review.`
          : action === 'publish'
            ? `Published · ${audienceLabel(record.visibility)}`
            : action === 'set_visibility'
              ? 'Audience updated. Approval and publication are unchanged.'
              : 'Record updated.'
      );
    });
  }
  async function proposeCorrection() {
    if (!selected || !member || demo || !canProposeCorrection(selected, member)) return;
    const reason = correctionReason.trim();
    if (reason.length < 10 || reason.length > 1000) {
      setError('Explain the correction in 10 to 1000 characters.');
      return;
    }
    if (!(await confirm({
      title: `Create a correction draft for “${selected.title}”?`,
      message: 'The approved record will stay unchanged. The new draft will be private until it is reviewed and deliberately published.',
      confirmLabel: 'Create correction draft',
    }))) return;
    await run(async () => {
      const result = await request('corrections', 'POST', {
        workspaceId,
        recordId: selected.id,
        reason,
      });
      const record = result.record as MinutesRecord;
      setRecords((all) => [record, ...all]);
      setSelectedId(record.id);
      setNotice('Correction draft created. Edit the copied record, then submit it for review.');
    });
  }
  /** A personal space has no reviewer: finalizing submits and approves in one step, locking the content. */
  async function finalizeRecord() {
    if (!selected || !member) return;
    if (!(await confirm({
      title: `Finalize “${selected.title}”?`,
      message: 'Its content will be locked for good. You can still publish it or change who can see it.',
      confirmLabel: 'Finalize',
    }))) return;
    await run(async () => {
      const submitted = await applyAction(selected, 'submit');
      const record = await applyAction(submitted, 'approve');
      setRecords((all) => all.map((r) => (r.id === record.id ? record : r)));
      setNotice('Finalized. Its content is now locked.');
    });
  }
  async function createWorkspace(event: FormEvent) {
    event.preventDefault();
    if (!(await confirm({
      title: `Create “${newName.trim()}”?`,
      message: kind === 'organization'
        ? 'An organization with headquarters and branches. You will be its owner.'
        : kind === 'group'
          ? 'A family or group workspace with optional private subspaces. You will be its owner.'
          : 'A private space that only you can see.',
      confirmLabel: 'Create workspace',
    }))) return;
    await run(async () => {
      const created: Workspace = demo
        ? {
            id: crypto.randomUUID(),
            name: newName.trim(),
            description: newDescription.replace(/\s+/g, ' ').trim(),
            printColor: 'purple',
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
        : (await request('workspaces', 'POST', { name: newName, description: newDescription, kind }))
            .workspace;
      setWorkspaces((all) => [...all, created]);
      setNewDescription('');
      switchWorkspace(created.id);
      setModal(null);
      setNotice('Your workspace is ready.');
    });
  }
  async function createBranch(event: FormEvent) {
    event.preventDefault();
    if (!workspace) return;
    if (!(await confirm({
      title: editingBranchId ? `Save changes to ${newName.trim()}?` : `Add the branch “${newName.trim()}”?`,
      message: `${parentBranch ? `It sits under ${branchLabel(parentBranch)}.` : 'It reports directly to headquarters.'}${editingBranchId ? ' Access and records stay the same.' : ' Nobody can see it until you add people to it.'}`,
      confirmLabel: editingBranchId ? 'Save branch' : 'Add branch',
    }))) return;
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
    const place = !inviteBranch ? '' : workspace?.kind === 'group' ? subspaceLabel(inviteBranch) : branchLabel(inviteBranch);
    if (!(await confirm({
      title: `Invite ${inviteEmail.trim()}?`,
      message: `${roleName(inviteRole as Role)}${place ? ` in ${place}` : ''}. ${demo ? 'In the demo they join straight away.' : 'They get a private link that works once and expires in 7 days.'}`,
      confirmLabel: 'Invite',
    }))) return;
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
        setNotice(`${name} joined. In a real workspace they get an email with a private link that expires in 7 days.`);
        return;
      }
      const result = await request('invitations', 'POST', {
        workspaceId,
        email: inviteEmail,
        role: inviteRole,
        branchIds,
        ...(subspaceGrants.length ? { subspaceGrants } : {}),
      });
      if (result.added) {
        const joined: Member | null = result.member;
        if (joined)
          setWorkspaces((all) => all.map((space) => space.id !== workspaceId ? space : {
            ...space,
            members: space.members.some((person) => person.userId === joined.userId)
              ? space.members.map((person) => (person.userId === joined.userId ? joined : person))
              : [...space.members, joined],
          }));
        setModal(null);
        setNotice(`${joined?.name || inviteEmail} already belonged to this workspace and now has that access.`);
        return;
      }
      setInviteUrl(result.url);
      setInviteEmailed(!!result.emailed);
      // Reissuing replaces the person's earlier link on the server, so mirror that here.
      const created: InvitationSummary = result.invitation;
      setInvitations((all) => [
        ...all.filter((item) => item.email !== created.email),
        created,
      ]);
    });
  }
  async function revokeInvitation(invitation: InvitationSummary) {
    if (!(await confirm({
      title: `Revoke the invitation for ${invitation.email}?`,
      message: 'The link stops working immediately. You can invite them again later.',
      confirmLabel: 'Revoke',
      danger: true,
    }))) return;
    await run(async () => {
      if (!demo) await request('invitations', 'POST', {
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
    const kind = kindOf(record.type);
    const section = (label: string, text: string) => (text.trim() ? ['## ' + label, text, ''] : []);
    const order = record.type === 'event'
      ? (['discussion', 'decisions', 'agenda'] as const)
      : (['agenda', 'discussion', 'decisions'] as const);
    const lines = [
      '# ' + record.title,
      '',
      ...(record.correctionOfId ? [`Correction of record: ${record.correctionOfId}`, `Reason: ${record.correctionReason || 'See linked source record.'}`, ''] : []),
      ...(correctionLinks?.correction?.approval === 'approved' && correctionLinks.correction.publication === 'published'
        ? [`A later published correction exists: ${correctionLinks.correction.title} (${correctionLinks.correction.id})`, ''] : []),
      kind.noun + ' · ' + formatDate(record.date, true) + (record.venue ? ' · ' + record.venue : ''),
      '',
      'Approval: ' + approvalLabels[record.approval] + ' | Publication: ' + publicationLabels[record.publication] + ' | Visibility: ' + visibilityLabels[record.visibility],
      '',
      ...(record.chairperson ? [kind.chairperson + ': ' + record.chairperson, ''] : []),
      ...section(kind.attendees, record.attendees),
      ...order.flatMap((field) => section(kind[field], record[field])),
      ...(record.actions.length
        ? ['## ' + kind.actions, ...record.actions.map((a) => '- [' + (a.done ? 'x' : ' ') + '] ' + a.title + ' — ' + a.assignee + ' (' + (a.dueDate || 'No due date') + ')'), '']
        : []),
      ...(kind.nextMeeting && record.nextMeeting ? [kind.nextMeeting + ': ' + record.nextMeeting] : []),
    ];
    const markdown = `${lines.join('\n')}\n`;
    const url = URL.createObjectURL(
      new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${record.title.replace(/[^a-z0-9]/gi, '-').slice(0, 80)}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  }
  const navBadge = (item: View) => (item === 'approvals' ? toReview.length : item === 'notifications' ? bellCount : 0);
  const groupOpen = (group: (typeof NAV_GROUPS)[number]) => openGroups[group.id] ?? group.defaultOpen;
  function toggleGroup(id: string, open: boolean) {
    setOpenGroups((all) => {
      const next = { ...all, [id]: !open };
      try {
        localStorage.setItem(NAV_GROUPS_KEY, JSON.stringify(next));
      } catch {
        /* Storage unavailable: the choice lasts for this visit. */
      }
      return next;
    });
  }

  function recordTable(items: MinutesRecord[], overview = false) {
    return (
      <div className="mn-table-wrap">
        <table className="mn-table">
          <thead>
            <tr>
              <th>Record name</th>
              {!personal && <th>{workspace?.kind === 'group' ? 'Space' : 'Branch'}</th>}
              <th>Date</th>
              <th>{personal ? 'Status' : 'Approval / publication'}</th>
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
                          {!personal && (
                            <>
                              {record.authorName} <span>·</span>{' '}
                            </>
                          )}
                          {record.type === 'meeting'
                            ? 'Meeting minutes'
                            : 'Event record'}
                        </small>
                      </span>
                    </button>
                  </td>
                  {!personal && <td>
                    <span className="mn-branch-tag">
                      {placeOf(record)}
                    </span>
                  </td>}
                  <td className="mn-date-cell">{formatDate(record.date)}</td>
                  <td>
                    <Status record={record} personal={personal} />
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
    <RecordEditor
      content={content}
      setContent={setContent}
      editing={editing}
      workspace={workspace}
      member={member}
      recordBranch={recordBranch}
      setRecordBranch={setRecordBranch}
      recordSubspace={recordSubspace}
      setRecordSubspace={setRecordSubspace}
      branchLabel={branchLabel}
      queuedFiles={queuedFiles}
      setQueuedFiles={setQueuedFiles}
      queuedCaption={queuedCaption}
      setQueuedCaption={setQueuedCaption}
      busy={busy}
      onSubmit={saveRecord}
      onCancel={closeDialog}
      demo={demo}
      draftKey={draftKey(identity.id, workspaceId, editing ? selectedId : null)}
      records={scoped}
      progress={demo ? demoTaskProgress : undefined}
    />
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
          <nav aria-label="Workspace navigation" className="mn-nav-groups">
            {NAV_GROUPS.map((group) => {
              const items = group.items.filter(([item]) => allowedViews.has(item));
              if (!items.length) return null;
              const links = items.map(([item, Icon]) => (
                <button
                  key={item}
                  className={`mn-nav-item ${view === item ? 'mn-active' : ''}`}
                  aria-current={view === item ? 'page' : undefined}
                  onClick={() => navigate(item)}
                >
                  <Icon />
                  <span>{viewLabel(item)}</span>
                  {navBadge(item) > 0 && <b>{navBadge(item)}</b>}
                </button>
              ));
              if (!group.label) return <div key={group.id} className="mn-nav-group">{links}</div>;
              const open = groupOpen(group);
              const hidden = open ? 0 : items.reduce((sum, [item]) => sum + navBadge(item), 0);
              const holdsActive = items.some(([item]) => item === view);
              return (
                <div key={group.id} className={`mn-nav-group ${open ? 'mn-open' : ''}`}>
                  <button
                    className={`mn-nav-group-toggle ${!open && holdsActive ? 'mn-holds-active' : ''}`}
                    aria-expanded={open}
                    aria-controls={`nav-group-${group.id}`}
                    onClick={() => toggleGroup(group.id, open)}
                  >
                    <span>{t(`group.${group.id}`, group.label)}</span>
                    {hidden > 0 && <b>{hidden}</b>}
                    <FiChevronDown />
                  </button>
                  {open && <div id={`nav-group-${group.id}`}>{links}</div>}
                </div>
              );
            })}
          </nav>
          <div className="mn-sidebar-bottom">
            {canWriteAnywhere && <div className="mn-memory-card">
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
            </div>}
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
                  personal
                    ? 'Start with a record and save a draft. Finalize it when it is complete: finalized records are locked, and you can publish one publicly if you choose.'
                    : workspace?.kind === 'group'
                      ? 'Start with a record, save a draft, then submit it to the group administrators for review. Approved records can be published to your chosen audience.'
                      : 'Start with a record, save a draft, then submit it for headquarters review. Approved records can be published to your chosen audience.'
                )
              }
            >
              <FiHelpCircle />
              {t('ui.quickGuide', 'Quick guide')}
            </button>
            {user && (
              <Link href="/support" className="mn-nav-item" style={{ textDecoration: 'none' }}>
                <FiHelpCircle />
                Contact support
              </Link>
            )}
            <div className="mn-profile">
              <Badged role={member?.role} roleLabel={member && roleName(member.role)}>
                <button className="mn-avatar" onClick={() => navigate('profile')} aria-label="Open your profile"><AvatarFace userId={identity.id} name={identity.name} /></button>
              </Badged>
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
              <span>{t('ui.workspace', 'Workspace')}</span>
              <FiChevronRight />
              <strong>{viewLabel(view)}</strong>
            </div>
            <div className="mn-topbar-right">
              <button type="button" className="mn-search-trigger" onClick={() => setSearchOpen(true)} aria-label="Search your records (Ctrl+K)" aria-keyshortcuts="Control+K Meta+K">
                <FiSearch /> <span>{t('ui.search', 'Search')}</span> <kbd>Ctrl K</kbd>
              </button>
              <Link href="/offline" className="mn-icon-button" aria-label="Open offline drafting"><FiEdit3 /></Link>
              <span className="mn-today">
                {new Date().toLocaleDateString('en-GB', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'Africa/Lagos',
                })}
              </span>
              <ThemeToggle />
              {(
                <button
                  className="mn-icon-button mn-notification"
                  aria-label="Open notification centre"
                  onClick={() => navigate('notifications')}
                >
                  <FiBell />
                  {(bellCount > 0 || (isReviewer && toReview.length > 0)) && <span />}
                </button>
              )}
              <button className="mn-avatar mn-avatar-small" onClick={() => navigate('profile')} aria-label="Open your profile"><AvatarFace userId={identity.id} name={identity.name} /></button>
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
              {fullWorkspace && fullWorkspace.members.length > 1 && (
                <label className="mn-view-as">
                  View as
                  <select value={identity.id} onChange={(event) => { setDemoActorId(event.target.value); setSelectedId(null); }}>
                    {fullWorkspace.members.map((person) => (
                      <option key={person.userId} value={person.userId}>
                        {person.name} — {fullWorkspace.kind === 'group' && person.role === 'head_admin' ? 'Group administrator' : roleLabels[person.role]}
                        {(() => {
                          const places = [
                            ...person.branchIds.map((id) => fullWorkspace.branches.find((branch) => branch.id === id)?.name),
                            ...(person.subspaceGrants || []).map((grant) => fullWorkspace.subspaces?.find((space) => space.id === grant.subspaceId)?.name),
                          ].filter(Boolean);
                          return places.length ? ` (${places.join(', ')})` : '';
                        })()}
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
                  {['memories', 'profile', 'favorites', 'briefing', 'notifications', 'future', 'time_bridge'].includes(view) ? t('ui.across', 'Across your workspaces') : workspace?.name || 'WELCOME TO MINUTES'}
                </span>
                <h1>
                  {view === 'overview'
                    ? t('ui.overviewTitle', 'A little clarity. A lasting record.')
                    : viewLabel(view)}
                </h1>
                <p>
                  {view === 'overview'
                    ? workspace?.description
                      ? workspace.description
                      : personal
                      ? 'Your notes, decisions and personal history. All in one place.'
                      : 'Your meetings, decisions, and shared history. All in one place.'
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
                                      : view === 'favorites'
                                        ? 'The memories and quotes you love.'
                                        : view === 'briefing'
                                          ? 'Approved decisions, their follow-through, and your next steps.'
                                        : view === 'future'
                                          ? 'The expectations we recorded before we knew what happened.'
                                        : view === 'time_bridge'
                                          ? 'Tripwires, paths not taken, and letters to future readers.'
                                        : view === 'votes'
                                          ? 'Motions decided between meetings, by the people they affect.'
                                        : view === 'notifications'
                                          ? 'What is waiting on you, across every workspace.'
                                        : view === 'agenda'
                                          ? 'What members want the next meeting to discuss.'
                                        : view === 'activity'
                                          ? 'Who approved, published, changed access or deleted what.'
                                        : view === 'insights'
                                          ? 'Meeting frequency and follow-through, space by space.'
                                      : view === 'profile'
                                        ? 'Your work and your places in Minutes.'
                                        : 'Find the conversations and decisions that matter.'}
                </p>
              </div>
              {canWriteAnywhere && !['settings', 'branches', 'subspaces', 'members', 'goals', 'memories', 'quotes', 'favorites', 'briefing', 'votes', 'agenda', 'activity', 'insights', 'notifications', 'future', 'time_bridge', 'profile'].includes(view) && (
                <button
                  className="mn-button mn-primary"
                  onClick={() => openCreate()}
                >
                  <FiPlus />
                  {t('ui.newRecord', 'New record')}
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
            {workspace && branchFilter !== lensDefault && ['overview', 'records', 'drafts', 'approvals', 'actions', 'archive'].includes(view) && (
              <div className="mn-lens-bar" role="status">
                <FiLayers />
                <span>
                  {branchFilter === 'all' ? (
                    <>Showing records from <strong>{workspace.kind === 'group' ? 'every space' : 'every branch'}</strong> at once</>
                  ) : (
                    <>
                      Inside <strong>{workspace.subspaces?.find((space) => space.id === branchFilter)?.name || branchLabel(branchFilter)}</strong>: its own records and action items
                    </>
                  )}
                </span>
                <button className="mn-text-button" onClick={() => setBranchFilter(lensDefault)}>
                  {lensDefault === 'main' ? (workspace.kind === 'group' ? 'Back to the whole group' : 'Back to headquarters') : 'Show all my spaces'}
                </button>
              </div>
            )}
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
                    {showingQuote && <QuoteBanner quote={showingQuote} onOpen={() => navigate('quotes')} onLike={() => toggleFavorite('quote', showingQuote)} busy={busy} />}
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
                          {canWriteAnywhere ? (
                            <span className="mn-welcome-actions">
                              <button className="mn-button" onClick={() => openCreate()}>
                                <FiPlus />
                                Create meeting minutes
                              </button>
                              <button className="mn-button mn-button-ghost" onClick={() => openCreate(undefined, 'event')}>
                                <FiCalendar />
                                Record an event
                              </button>
                            </span>
                          ) : (
                            <button className="mn-button" onClick={() => navigate('records')}>
                              <FiFileText />
                              Browse records
                            </button>
                          )}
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
                      {attention && <section className="mn-review-card">
                        <div className="mn-section-title">
                          <span className="mn-eyebrow">
                            {attention.eyebrow}
                          </span>
                          <span className="mn-stat-icon mn-amber">
                            <FiClock />
                          </span>
                        </div>
                        <h2>{attention.title}</h2>
                        <p>{attention.text}</p>
                        {attention.items[0] ? (
                          <button
                            className="mn-review-preview"
                            onClick={() => openRecord(attention.items[0])}
                          >
                            <span className="mn-document-icon">
                              <FiFileText />
                            </span>
                            <span>
                              <strong>{attention.items[0].title}</strong>
                              <small>
                                {personal ? 'Personal' : placeOf(attention.items[0])}{' '}
                                <span>·</span> {formatDate(attention.items[0].date)}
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
                          onClick={() => {
                            navigate(attention.link.view);
                            if (attention.link.filter) setFilter(attention.link.filter);
                          }}
                        >
                          {attention.link.label} <FiChevronRight />
                        </button>
                      </section>}
                    </div>
                    <section
                      className="mn-summary-grid"
                      aria-label="Workspace summary"
                    >
                      {[
                        {
                          label: 'Total records',
                          number: active.length,
                          Icon: FiFileText,
                          text: personal ? 'Your growing personal record' : 'Your growing shared memory',
                          color: 'purple',
                          target: 'records' as View,
                        },
                        {
                          label: personal ? 'Finalized records' : 'Published records',
                          number: active.filter((r) =>
                            personal ? r.approval === 'approved' : r.publication === 'published'
                          ).length,
                          Icon: FiCheckCircle,
                          text: personal ? 'Locked and kept for good' : 'Ready for their intended audience',
                          color: 'green',
                          target: 'records' as View,
                        },
                        personal
                          ? {
                              label: 'Drafts',
                              number: active.filter((r) => r.approval !== 'approved').length,
                              Icon: FiClock,
                              text: 'Not finalized yet',
                              color: 'amber',
                              target: 'drafts' as View,
                            }
                          : {
                              label: 'Awaiting review',
                              number: isReviewer ? toReview.length : pending.length,
                              Icon: FiClock,
                              text: (isReviewer ? toReview.length : pending.length)
                                ? isReviewer ? 'A fresh perspective needed' : 'With the reviewers'
                                : 'Everything is up to date',
                              color: 'amber',
                              target: (isReviewer ? 'approvals' : 'records') as View,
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
                            if (label === 'Awaiting review' && !isReviewer)
                              setFilter('review');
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
                    {fullWorkspace && (
                      <OverviewInsights
                        demo={demo}
                        identity={identity}
                        workspace={workspace}
                        fullWorkspace={fullWorkspace}
                        member={member}
                        records={lensed}
                        goals={scopedGoals}
                        progress={demo ? demoTaskProgress : []}
                        demoVotes={demo ? demoVotes : undefined}
                        demoMemories={demo ? demoMemories : undefined}
                        pendingReview={isReviewer ? toReview.length : 0}
                        publishable={personal || !member ? 0 : active.filter((r) => r.approval === 'approved' && r.publication === 'draft' && canAct(r, member, 'publish', recordContext(r))).length}
                        onNavigate={(to) => navigate(to)}
                        onOpenRecord={openRecord}
                      />
                    )}
                    <section className="mn-panel mn-record-panel">
                      <div className="mn-section-title mn-panel-heading">
                        <div>
                          <h2>
                            Recent records{' '}
                            <span className="mn-count">{active.length}</span>
                          </h2>
                          <p>
                            {personal
                              ? 'The latest pages in your story.'
                              : branchFilter === 'main'
                                ? `${workspace.kind === 'group' ? 'Whole-group' : 'Headquarters'} records, and anything sent to you. Open a ${workspace.kind === 'group' ? 'space' : 'branch'} to see its own.`
                                : 'The latest pages in your shared story.'}
                          </p>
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
                              ? isHQ ? 'Across your branches' : 'Your branches'
                              : workspace.kind === 'group' ? 'Spaces in this group' : 'Your space'}
                          </h2>
                          {((workspace.kind === 'organization' && allowedViews.has('branches')) ||
                            (workspace.kind === 'group' && allowedViews.has('subspaces'))) && (
                            <button
                              className="mn-text-button"
                              onClick={() => navigate(workspace.kind === 'organization' ? 'branches' : 'subspaces')}
                            >
                              {isHQ ? 'Manage' : 'Open'} <FiChevronRight />
                            </button>
                          )}
                        </div>
                        <div className="mn-branch-mini-grid">
                          {(workspace.kind === 'organization'
                            ? workspace.branches.map((b) => ({ id: b.id, name: b.name }))
                            : workspace.kind === 'group'
                              ? [{ id: '', name: 'Whole group' }, ...(workspace.subspaces || []).map((space) => ({ id: space.id, name: space.name }))]
                              : [{ id: '', name: workspace.name }]
                          ).map((place, index) => (
                            <button
                              className="mn-branch-mini"
                              key={place.id || 'all'}
                              onClick={() => {
                                navigate('records');
                                if (place.id) setBranchFilter(place.id);
                              }}
                            >
                              <span className={`mn-branch-letter mn-branch-color-${index % 3}`}>
                                {place.name.slice(0, 1)}
                              </span>
                              <span>
                                <strong>{place.name}</strong>
                                {(() => {
                                  // How each space is doing: records, when it last met, and what waits for review.
                                  const here = place.id
                                    ? scoped.filter((r) => r.branchId === place.id || r.subspaceId === place.id)
                                    : workspace.kind === 'group' ? scoped.filter((r) => !r.subspaceId) : scoped;
                                  const lastMet = here
                                    .filter((r) => r.type === 'meeting' && r.publication !== 'archived')
                                    .map((r) => r.date)
                                    .sort()
                                    .pop();
                                  const waiting = member && isReviewer ? here.filter((r) => r.approval === 'pending' && canAct(r, member, 'approve', recordContext(r))).length : 0;
                                  return (
                                    <small>
                                      {here.length} {here.length === 1 ? 'record' : 'records'}
                                      {lastMet ? ` · last met ${formatDate(lastMet)}` : ''}
                                      {waiting ? ` · ${waiting} to review` : ''}
                                    </small>
                                  );
                                })()}
                              </span>
                              <FiChevronRight />
                            </button>
                          ))}
                          {workspace.kind === 'organization' && !workspace.branches.length && (
                            <p>
                              {isHQ
                                ? 'No branches yet. Add your first branch to get started.'
                                : 'You have not been added to a branch yet. Records shared with the whole organization still appear here.'}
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
                            {personal
                              ? 'Private drafts. Finalized records. A history that stays.'
                              : 'Restricted drafts. Clear approvals. A history that stays.'}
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
                        {(personal
                          ? [
                              ['all', 'All records'],
                              ['finalized', 'Finalized'],
                              ['drafts', 'Drafts'],
                            ]
                          : [
                              ['all', 'All records'],
                              ['published', 'Published'],
                              ['drafts', 'Drafts'],
                              ['review', 'In review'],
                            ]
                        ).map(([key, label]) => (
                          <button
                            key={key}
                            className={recordFilter === key ? 'mn-tab-active' : ''}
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
                        {((workspace.kind === 'organization' && workspace.branches.length > 0) ||
                          (workspace.kind === 'group' && (workspace.subspaces || []).length > 0)) && (
                          <select
                            aria-label={workspace.kind === 'group' ? 'Filter by subspace' : 'Filter by branch'}
                            value={branchFilter}
                            onChange={(e) => setBranchFilter(e.target.value)}
                          >
                            {lensDefault === 'main' && <option value="main">{workspace.kind === 'group' ? 'Whole group' : 'Headquarters'}</option>}
                            {lensDefault !== 'main' && <option value="all">{workspace.kind === 'group' ? 'All spaces' : 'All my branches'}</option>}
                            {workspace.kind === 'organization'
                              ? workspace.branches.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {branchLabel(b.id)}
                                  </option>
                                ))
                              : (workspace.subspaces || []).map((space) => (
                                  <option key={space.id} value={space.id}>
                                    {space.name}
                                  </option>
                                ))}
                            {lensDefault === 'main' && <option value="all">{workspace.kind === 'group' ? 'Every space at once' : 'Every branch at once'}</option>}
                          </select>
                        )}
                      </div>
                    </div>
                    {recordTable(filtered)}
                    <div className="mn-table-footer">
                      {filtered.length}{' '}
                      {filtered.length === 1 ? 'record' : 'records'}{' '}
                      <span>
                        {personal
                          ? 'Only you can see these, unless you publish one publicly.'
                          : 'Only records you’re allowed to access appear here.'}
                      </span>
                    </div>
                  </section>
                )}
                {view === 'branches' && viewContext && (
                  <>
                    <SpacesView ctx={viewContext} kind="branch" records={scoped} invitations={invitations}
                      setInvitations={setInvitations} onAddBranch={() => startModal('branch')} onEditBranch={editBranch}
                      onNewRecord={(id) => openCreate(id)} onOpenRecord={openRecord}
                      onShowRecords={(id) => { navigate('records'); setBranchFilter(id); }}
                      onDeleteSpace={deleteSpace} />
                    {isHQ && !!workspace.branches.length && (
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
                      onShowRecords={(id) => { navigate('records'); setBranchFilter(id); }}
                      onDeleteSpace={deleteSpace} />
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
                          <Badged role={m.role} roleLabel={roleName(m.role)} active={activeRecently(lastActivity(m.userId, scoped))}>
                            <span className="mn-avatar"><AvatarFace userId={m.userId} name={m.name} /></span>
                          </Badged>
                          <div>
                            <strong>
                              {m.name}
                              {m.userId === identity.id ? ' (you)' : ''}
                              <EarnedBadges items={recognitionsFor(m.userId, scoped, scopedGoals)} />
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
                    {recordTable(lensed.filter((r) => r.publication === 'archived'))}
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
                    ])}
                    onToggleLike={(quote) => toggleFavorite('quote', { ...quote, workspaceId })} />
                )}
                {view === 'memories' && (
                  <MemoriesView demo={demo} items={demo ? demoMemories : memories}
                    documents={demo ? demoMemoryDocuments : memoryDocuments} loading={!demo && memoriesLoading}
                    actions={memoryActions} />
                )}
                {view === 'favorites' && (() => {
                  const demoQuotes: FavoriteQuote[] = demo
                    ? quotes.flatMap((quote) => {
                        const space = workspaces.find((entry) => entry.id === quote.workspaceId);
                        const kept = demoFavorites.some((entry) => entry.kind === 'quote' && entry.itemId === quote.id && entry.userId === identity.id);
                        if (!space || !kept || !membership(space, identity.id)) return [];
                        return [{ ...quote, workspaceName: space.name, likes: demoLikes('quote', quote.id, quote.workspaceId) }];
                      })
                    : [];
                  return (
                    <FavoritesView
                      demo={demo}
                      memories={demo ? demoMemories.filter((item) => item.likes?.liked) : favoriteData.memories}
                      quotes={demo ? demoQuotes : favoriteData.quotes}
                      loading={!demo && favoritesLoading}
                      actions={memoryActions}
                      onToggleQuoteLike={(quote) => toggleFavorite('quote', quote)}
                    />
                  );
                })()}
                {view === 'votes' && viewContext && (
                  <VotesView
                    ctx={viewContext}
                    demoResolutions={demo ? demoVotes : undefined}
                    setDemoResolutions={demo ? setDemoVotes : undefined}
                    onMinute={minuteResolution}
                  />
                )}
                {view === 'agenda' && viewContext && <AgendaView ctx={viewContext} onStartMeeting={(spaceId) => openCreate(spaceId)} />}
                {view === 'activity' && viewContext && (
                  <ActivityView ctx={viewContext} fullWorkspace={fullWorkspace || workspace} records={scoped} demoVotes={demoVotes} />
                )}
                {view === 'insights' && viewContext && <InsightsView ctx={viewContext} records={scoped} demoProgress={demo ? demoTaskProgress : []} />}
                {view === 'notifications' && <NotificationsView demo={demo} demoItems={demoVotes.flatMap((vote): VoteNotification[] => {
                  const space = workspaces.find((item) => item.id === vote.workspaceId);
                  if (!space || vote.status !== 'open' || new Date(vote.closesAt).getTime() <= Date.now()) return [];
                  const eligible = vote.eligibleIds.includes(identity.id);
                  const own = eligible && !vote.ballots.some((ballot) => ballot.userId === identity.id) && !(vote.proxies || []).some((grant) => grant.fromId === identity.id);
                  const represented = (vote.proxies || []).filter((grant) => grant.toId === identity.id && !vote.ballots.some((ballot) => ballot.userId === grant.fromId)).length;
                  return own || represented ? [{ id: vote.id, workspaceId: space.id, workspaceName: space.name, title: vote.title, closesAt: vote.closesAt, own, represented }] : [];
                })} onOpen={(id) => { switchWorkspace(id); navigate('votes'); }}
                  onOpenFuture={(id, recordId) => openRecordIn(id, recordId)}
                  onOpenAgenda={(id) => { switchWorkspace(id); navigate('agenda'); }}
                  demoUpdates={demoUpdates}
                  onDemoRead={(ids) => setDemoReads((all) => Array.from(new Set([...all, ...ids.map((id) => `${identity.id}:${id}`)])))}
                  onUnreadChange={() => setNoticeTick((tick) => tick + 1)} />}
                {view === 'future' && <FutureWitnessView demo={demo} identityId={identity.id} workspace={workspace} member={member}
                  personalWorkspaceIds={workspaces.filter((space) => space.kind === 'personal').map((space) => space.id)}
                  records={scoped} onOpenRecord={openRecordIn} />}
                {view === 'time_bridge' && <TimeBridgeView demo={demo} identityId={identity.id} workspace={workspace} member={member}
                  records={scoped} onOpenRecord={openRecordIn} />}
                {view === 'briefing' && (
                  <BriefingView
                    data={demo ? demoBriefing : briefingData}
                    query={briefingQuery}
                    onQueryChange={setBriefingQuery}
                    range={briefingWindow}
                    onRangeChange={setBriefingWindow}
                    loading={!demo && briefingLoading}
                    hasMore={!demo && briefingPages.decisions.hasMore}
                    hasMoreActions={!demo && briefingPages.actions.hasMore}
                    loadingMore={briefingMoreLoading}
                    onLoadMore={loadMoreBriefing}
                    onOpenRecord={openRecordIn}
                  />
                )}
                {view === 'profile' && (
                  <ProfileView demo={demo} identity={identity} workspaces={workspaces} currentWorkspaceId={workspaceId} notify={setNotice}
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
                    )}>
                    <EmailAlertsPanel demo={demo} demoPreview={demo ? demoEmails : undefined} />
                    <CalendarPanel demo={demo} sample={demo ? demoCalendar : undefined} />
                    <DisplayPanel />
                  </ProfileView>
                )}
                {view === 'settings' && (
                  <>
                    <div className="mn-settings-grid">
                      <section className="mn-panel mn-settings-card">
                        <span className="mn-stat-icon mn-purple">
                          <FiLayers />
                        </span>
                        <h2>{workspace.name}</h2>
                        {workspace.description && <p className="mn-workspace-description">{workspace.description}</p>}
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
                            <dt>{personal ? 'Who can see it' : 'Publishing authority'}</dt>
                            <dd>
                              {personal
                                ? 'Only you, unless you publish a record publicly'
                                : workspace.kind === 'group'
                                  ? 'Subspace administrators for their own space; group administrators for everyone'
                                  : 'Branch administrators for their own branch; headquarters for the whole organization'}
                            </dd>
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
                            : personal
                              ? 'A personal space is yours alone. Records stay private unless you publish one publicly.'
                              : 'Members see records according to workspace membership, branch access, publication status, and visibility.'}
                        </p>
                        <div className="mn-settings-note">
                          <FiLock />
                          <p>
                            {personal
                              ? 'Drafts stay editable until you finalize them. Finalized content is locked for good.'
                              : workspace.kind === 'group'
                                ? 'Drafts begin restricted. Approval and publication are separate steps. Only group administrators can publish to the whole group or the public.'
                                : 'Drafts begin restricted. Approval and publication are separate steps. Only headquarters can publish across branches or to the public.'}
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
                    {viewContext && (
                      <WorkspaceSettings
                        ctx={viewContext}
                        records={scoped}
                        demoData={demo ? {
                          votes: demoVotes.filter((vote) => vote.workspaceId === workspace.id),
                          goals: goals.filter((goal) => goal.workspaceId === workspace.id),
                          quotes: quotes.filter((quote) => quote.workspaceId === workspace.id),
                          attachments: demoAttachments,
                        } : undefined}
                      />
                    )}
                    {!personal && (
                      <RolePresets
                        kind={workspace.kind}
                        currentRole={member?.role || 'member'}
                      />
                    )}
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
        {searchOpen && (
          <SearchDialog
            demo={demo}
            identityId={identity.id}
            workspaces={workspaces}
            demoRecords={demo ? records : []}
            onOpenRecord={openRecordIn}
            onClose={() => setSearchOpen(false)}
          />
        )}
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
            title={editing ? `Edit ${content.type === 'event' ? 'event record' : 'meeting minutes'}` : kindOf(content.type).newTitle}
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
              <label>
                <span>
                  What is it for? <small>Optional · members see this</small>
                </span>
                <textarea
                  rows={2}
                  maxLength={DESCRIPTION_LIMIT}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="e.g. Minutes and decisions of the Lagos youth association, since 2019"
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
                    {inviteEmailed
                      ? `We emailed this invitation to ${inviteEmail}. You can also share the link yourself. `
                      : `Share this link with ${inviteEmail}. `}
                    It expires in 7 days and only that verified email can accept it.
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
            laterCorrection={correctionLinks?.correction}
            demo={demo}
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
                  <dt>{personal ? 'Status' : 'Approval'}</dt>
                  <dd>{personal && selected.approval === 'approved' ? 'Finalized' : approvalLabels[selected.approval]}</dd>
                </div>
                <div>
                  <dt>Publication</dt>
                  <dd>{publicationLabels[selected.publication]}</dd>
                </div>
                <div>
                  <dt>Visibility</dt>
                  <dd>{audienceLabel(selected.visibility)}</dd>
                </div>
              </dl>
              {!demo && member && <HistoryLinks key={`${selected.workspaceId}:${selected.id}`} workspaceId={selected.workspaceId} recordId={selected.id}
                canLink={canCreate(member, selected.branchId, selected.subspaceId)}
                onOpenRecord={openRecordIn} onOpenGoal={(id) => { switchWorkspace(id); navigate('goals'); }} />}
              {member && showForesight && (
                // Optional tools, folded away until someone wants them; they load only when opened.
                <details
                  key={`foresight:${selected.id}`}
                  className="mn-foresight-fold"
                  onToggle={(event) => setForesightOpen((event.currentTarget as HTMLDetailsElement).open)}
                >
                  <summary>
                    <FiCompass />
                    <span>
                      <strong>Look ahead</strong>
                      <small>Future Witness and Time Bridge: test an expectation later, keep a path not taken, or leave a letter</small>
                    </span>
                    <em>Optional</em>
                    <FiChevronDown className="mn-foresight-chevron" />
                  </summary>
                  {foresightOpen && (
                    <>
                      <FutureWitnessView key={`future:${selected.id}`} demo={demo} identityId={identity.id} workspace={workspace} member={member}
                        records={scoped} sourceRecord={selected} onOpenRecord={openRecordIn}
                        personalWorkspaceIds={workspaces.filter((space) => space.kind === 'personal').map((space) => space.id)} />
                      <TimeBridgeView key={`time-bridge:${selected.id}`} demo={demo} identityId={identity.id} workspace={workspace} member={member}
                        records={scoped} sourceRecord={selected} onOpenRecord={openRecordIn} />
                    </>
                  )}
                </details>
              )}
              {(selected.correctionOfId || correctionLinks?.correction) && (
                <section className="mn-correction-trail" aria-label="Record correction trail">
                  <strong>History thread</strong>
                  <p>Follow the original record and its corrections. Approved content stays intact at every step.</p>
                  {correctionLinks && <ol>
                    {correctionLinks.trail.map((item, index) => {
                      const latestPublished = [...correctionLinks.trail].reverse().find((entry) =>
                        entry.approval === 'approved' && entry.publication === 'published')?.id;
                      return <li key={item.id} className={item.id === selected.id ? 'mn-current' : ''}>
                        <span>{index === 0 ? (item.isCorrection ? 'First visible version' : 'Original') : `Correction ${index}`}{item.id === latestPublished ? ' · Latest published' : ''}</span>
                        {item.id === selected.id ? <strong>{item.title}</strong> :
                          <button type="button" onClick={() => setSelectedId(item.id)}>{item.title} <FiChevronRight /></button>}
                        {index > 0 && item.correctionReason && <small>Reason: {item.correctionReason}</small>}
                        <small>{approvalLabels[item.approval]} · {publicationLabels[item.publication]}{item.createdAt ? ` · Proposed ${new Date(item.createdAt).toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos' })}` : ''}</small>
                      </li>;
                    })}
                  </ol>}
                  {selected.correctionOfId && correctionLinks?.source &&
                    selected.visibility !== correctionLinks.source.visibility &&
                    <p>Before publication, an administrator must set this correction’s audience to {audienceLabel(correctionLinks.source.visibility).toLowerCase()}.</p>}
                </section>
              )}
              {!demo && member && correctionLinks && !correctionLinks.correction &&
                canProposeCorrection(selected, member) && (
                  <section className="mn-correction-proposal">
                    {!showCorrectionForm ? (
                      <button type="button" className="mn-button mn-secondary" onClick={() => setShowCorrectionForm(true)}>
                        <FiEdit3 /> Propose a correction
                      </button>
                    ) : (
                      <>
                        <label>Why is this record being corrected?
                          <textarea value={correctionReason} maxLength={1000} rows={3}
                            onChange={(event) => setCorrectionReason(event.target.value)}
                            placeholder="Explain the error or new evidence for reviewers and future readers." />
                        </label>
                        <p>The original stays intact. The new draft starts private and needs an actual content change before review.</p>
                        <div>
                          <button type="button" className="mn-button mn-secondary" onClick={() => setShowCorrectionForm(false)}>Cancel</button>
                          <button type="button" className="mn-button mn-primary" disabled={busy || correctionReason.trim().length < 10}
                            onClick={proposeCorrection}>Create correction draft</button>
                        </div>
                      </>
                    )}
                  </section>
                )}
              {selected.reviewNote && (
                <div className="mn-review-feedback">
                  <strong>Requested changes</strong>
                  <p>{selected.reviewNote}</p>
                </div>
              )}
              {workspace && (
                <ReviewComments key={`comments:${selected.id}`} demo={demo} record={selected} workspace={workspace} member={member} identity={identity} />
              )}
              <AttachmentsPanel
                demo={demo}
                items={recordAttachments}
                canUpload={!!member && canAttach(selected, member)}
                busy={busy}
                limitText={limitText}
                progress={uploadProgress}
                onUpload={(files, share, caption) => uploadFiles(selected, files, share, caption)}
              />
              {member &&
                canAct(selected, member, 'set_visibility', recordContext(selected)) &&
                VISIBILITIES.some(
                  (visibility) =>
                    visibility !== selected.visibility &&
                    canSetVisibility(selected, member, visibility, recordContext(selected)) &&
                    (!personal || ['private', 'public'].includes(visibility))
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
                          canSetVisibility(selected, member, visibility, recordContext(selected)) &&
                          (!personal || ['private', 'public'].includes(visibility))
                        ).map((visibility) => (
                          <option key={visibility} value={visibility}>
                            {audienceLabel(visibility)}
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
              {!personal && member && canAct(selected, member, 'request_changes', recordContext(selected)) && (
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
                  <span>{kindOf(selected.type).venue}</span>
                  <strong>{selected.venue || 'Not specified'}</strong>
                </div>
                <div>
                  <span>{kindOf(selected.type).chairperson}</span>
                  <strong>{selected.chairperson || 'Not specified'}</strong>
                </div>
                <div>
                  <span>{kindOf(selected.type).secretary}</span>
                  <strong>{selected.secretary || selected.authorName}</strong>
                </div>
              </div>
              {(selected.type === 'event'
                ? (['attendees', 'discussion', 'decisions', 'agenda'] as const)
                : (['attendees', 'agenda', 'discussion', 'decisions'] as const)
              )
                // An event without a programme simply leaves that section out.
                .filter((field) => selected.type !== 'event' || field !== 'agenda' || selected.agenda)
                .map((field) => (
                <section className="mn-detail-section" key={field}>
                  <h3>{kindOf(selected.type)[field]}</h3>
                  <p>{selected[field] || 'Nothing recorded yet.'}</p>
                </section>
              ))}
              {selected.actions.length > 0 && (
                <section className="mn-detail-section">
                  <h3>{kindOf(selected.type).actions}</h3>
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
                        onClick={async () => {
                          const done = !taskProgress.some((progress) => progress.actionId === a.id && progress.userId === member.userId && progress.done);
                          run(async () => {
                          if (demo) {
                            setTaskProgress((all) => [...all.filter((progress) => !(progress.actionId === a.id && progress.userId === member.userId)), { actionId: a.id, userId: member.userId, done }]);
                            setDemoTaskProgress((all) => [...all.filter((progress) => !(progress.recordId === selected.id && progress.actionId === a.id && progress.userId === member.userId)), { recordId: selected.id, actionId: a.id, userId: member.userId, done }]);
                          } else {
                            const result = await request('tasks', 'PATCH', { workspaceId, recordId: selected.id, actionId: a.id, done });
                            setTaskProgress((all) => [...all.filter((progress) => !(progress.actionId === a.id && progress.userId === member.userId)), result.progress]);
                          }
                        }); }}>
                        {taskProgress.some((progress) => progress.actionId === a.id && progress.userId === member.userId && progress.done) ? 'Mark incomplete' : 'Mark complete'}
                      </button>}
                    </div>
                  ))}
                </section>
              )}
              {workspace && (
                <SignOff key={`signoff:${selected.id}`} demo={demo} record={selected} workspace={workspace} member={member} identity={identity} run={run} />
              )}
              {selected.nextMeeting && selected.type !== 'event' && (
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
                {member && !personal && isHeadquarters(member) && (selected.branchId || selected.subspaceId) &&
                  !headquartersDecides(selected, recordContext(selected)) && (
                  <p className="mn-record-owner-note">
                    {(() => {
                      const runBy = reviewerFor(selected, false);
                      return `Reviewed and published by ${runBy}. ${workspace?.kind === 'group' ? 'Group administrators' : 'Headquarters'} can read and comment.`;
                    })()}
                  </p>
                )}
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
                {member && !personal && canAct(selected, member, 'submit', recordContext(selected)) && (selected.branchId || selected.subspaceId) && (
                  <label className="mn-send-hq">
                    <input
                      type="checkbox"
                      checked={sendToHeadquarters || !hasLocalAdmin(selected)}
                      disabled={!hasLocalAdmin(selected)}
                      onChange={(e) => setSendToHeadquarters(e.target.checked)}
                    />
                    <span>
                      Send to {workspace?.kind === 'group' ? 'the group administrators' : 'headquarters'}
                      <small>
                        {hasLocalAdmin(selected)
                          ? `For minutes ${workspace?.kind === 'group' ? 'they' : 'headquarters'} asked for. Otherwise this ${workspace?.kind === 'group' ? 'space' : 'branch'}’s administrators review and publish it.`
                          : `This ${workspace?.kind === 'group' ? 'space' : 'branch'} has no administrator yet, so ${workspace?.kind === 'group' ? 'the group administrators review' : 'headquarters reviews'} it.`}
                      </small>
                    </span>
                  </label>
                )}
                {member && canAct(selected, member, 'submit', recordContext(selected)) && (
                  <button
                    className="mn-button mn-primary"
                    disabled={busy}
                    onClick={() => (personal ? finalizeRecord() : recordAction('submit'))}
                  >
                    {personal ? <><FiCheck /> Finalize</> : 'Submit for review'}
                  </button>
                )}
                {!personal && member && canAct(selected, member, 'request_changes', recordContext(selected)) && (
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
                {!personal && member && canAct(selected, member, 'approve', recordContext(selected)) && (
                  <button
                    className="mn-button mn-primary"
                    disabled={busy}
                    onClick={() => recordAction('approve')}
                  >
                    <FiCheck />
                    Approve record
                  </button>
                )}
                {member && canAct(selected, member, 'publish', recordContext(selected)) && (
                  <button
                    className="mn-button mn-primary"
                    disabled={busy || publishVisibility !== selected.visibility ||
                      (!!selected.correctionOfId && !!correctionLinks?.source && selected.visibility !== correctionLinks.source.visibility)}
                    title={
                      selected.correctionOfId && correctionLinks?.source && selected.visibility !== correctionLinks.source.visibility
                        ? 'Match the original record’s audience before publishing this correction.'
                        : publishVisibility !== selected.visibility
                        ? 'Save the selected audience first.'
                        : `Publish to ${audienceLabel(selected.visibility).toLowerCase()}`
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
                {member && canAct(selected, member, 'unpublish', recordContext(selected)) && (
                  <button
                    className="mn-button mn-secondary"
                    disabled={busy}
                    onClick={() => recordAction('unpublish')}
                  >
                    Unpublish
                  </button>
                )}
                {member && canAct(selected, member, 'archive', recordContext(selected)) && (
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
        {user && <SupportLauncher workspaceId={workspace?.id} workspaceName={workspace?.name} />}
      </div>
    </>
  );
}
