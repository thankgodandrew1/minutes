import { useEffect, useMemo, useState } from 'react';
import {
  FiAlertCircle,
  FiCalendar,
  FiCheck,
  FiCheckSquare,
  FiChevronRight,
  FiClock,
  FiEdit3,
  FiFileText,
  FiGlobe,
  FiHeart,
  FiTarget,
  FiTrendingUp,
} from 'react-icons/fi';
import { collectCalendarEvents, type CalendarEvent } from '@/lib/minutes/calendar';
import { canReadResolution, resolutionView, settle, type MinutesResolution, type ResolutionView } from '@/lib/minutes/resolutions';
import type { MinutesGoal } from '@/lib/minutes/goals';
import type { ActionItem, Member, MinutesRecord, Workspace } from '@/lib/minutes/types';
import type { MemoryItem } from './MemoriesView';
import type { Identity } from './context';
import { Media } from './media';
import { formatDate, request } from './shared';

type Destination = 'votes' | 'approvals' | 'actions' | 'drafts' | 'records' | 'goals' | 'memories';
type Progress = { recordId: string; actionId: string; userId: string; done: boolean };
const DAY_MS = 86400000;
const lagosDay = (date = new Date()) => date.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
const shift = (day: string, days: number) => lagosDay(new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY_MS));

/**
 * The parts of the overview that answer "what needs me, what is next, and are we following through?"
 * Everything here comes from data the viewer can already read; nothing new is exposed.
 */
export default function OverviewInsights({
  demo,
  identity,
  workspace,
  fullWorkspace,
  member,
  records,
  goals,
  progress,
  demoVotes,
  demoMemories,
  pendingReview,
  publishable,
  onNavigate,
  onOpenRecord,
}: {
  demo: boolean;
  identity: Identity;
  /** The workspace as this viewer sees it (names they may see). */
  workspace: Workspace;
  /** Everyone in the workspace, for counting votes the same way the server does. */
  fullWorkspace: Workspace;
  member: Member | undefined;
  records: MinutesRecord[];
  goals: MinutesGoal[];
  progress: Progress[];
  demoVotes?: MinutesResolution[];
  demoMemories?: MemoryItem[];
  pendingReview: number;
  publishable: number;
  onNavigate: (view: Destination, filter?: string) => void;
  onOpenRecord: (record: MinutesRecord) => void;
}) {
  const personal = workspace.kind === 'personal';
  const today = lagosDay();
  const [loadedVotes, setLoadedVotes] = useState<ResolutionView[]>([]);
  const [loadedMemories, setLoadedMemories] = useState<MemoryItem[]>([]);
  useEffect(() => {
    if (demo) return;
    let active = true;
    if (!personal)
      request(`resolutions?workspaceId=${encodeURIComponent(workspace.id)}`)
        .then((data) => active && setLoadedVotes(data.resolutions || []))
        .catch(() => {});
    request('media')
      .then((data) => active && setLoadedMemories((data.media || []).filter((item: MemoryItem) => item.workspaceId === workspace.id)))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [demo, personal, workspace.id]);
  const votes = useMemo(() => {
    if (!demo) return loadedVotes;
    const now = new Date();
    return (demoVotes || [])
      .filter((vote) => vote.workspaceId === workspace.id && canReadResolution(vote, member))
      .map((vote) => resolutionView({ ...vote, ...(settle(vote, fullWorkspace, now) || {}) }, fullWorkspace, identity.id, workspace.members));
  }, [demo, loadedVotes, demoVotes, workspace, fullWorkspace, member, identity.id]);
  const memories = (demo ? (demoMemories || []).filter((item) => item.workspaceId === workspace.id) : loadedMemories).slice(0, 4);

  const done = (record: MinutesRecord, action: ActionItem) =>
    action.done ||
    (!!action.assigneeIds?.length &&
      action.assigneeIds.every((id) =>
        progress.some((entry) => entry.recordId === record.id && entry.actionId === action.id && entry.userId === id && entry.done)
      ));
  const decided = records.filter((record) => record.approval === 'approved' && record.publication !== 'archived');
  const agreed = decided.flatMap((record) => record.actions.filter((action) => action.title.trim()).map((action) => ({ record, action })));
  const finished = agreed.filter(({ record, action }) => done(record, action));
  const overdueAll = agreed.filter(({ record, action }) => !done(record, action) && action.dueDate && action.dueDate < today);
  const mineOverdue = overdueAll.filter(({ action }) => action.assigneeIds?.includes(identity.id));
  const recentDecisions = decided.filter((record) => record.date >= shift(today, -30) && record.date <= today).length;
  const recentVotes = votes.filter((vote) => vote.status === 'closed' && vote.closedAt && vote.closedAt.slice(0, 10) >= shift(today, -30)).length;
  const percent = agreed.length ? Math.round((finished.length / agreed.length) * 100) : 0;

  const needBallot = votes.filter((vote) => vote.status === 'open' && vote.canVote && !vote.myChoice && !vote.myProxy).length;
  const asProxy = votes.filter((vote) => vote.status === 'open' && vote.proxyFor.length > 0).length;
  const changes = records.filter((record) => record.authorId === identity.id && record.approval === 'changes_requested').length;
  const drafts = records.filter((record) =>
    record.authorId === identity.id && (personal ? record.approval !== 'approved' : record.approval === 'draft' && record.publication === 'draft')
  ).length;
  type Need = { count: number; text: string; to: Destination; Icon: typeof FiCheck; tone: string };
  const allNeeds: Need[] = [
    { count: needBallot, text: needBallot === 1 ? 'vote needs your ballot' : 'votes need your ballot', to: 'votes', Icon: FiCheckSquare, tone: 'purple' },
    { count: asProxy, text: asProxy === 1 ? 'vote where someone asked you to vote for them' : 'votes where people asked you to vote for them', to: 'votes', Icon: FiCheckSquare, tone: 'purple' },
    { count: pendingReview, text: pendingReview === 1 ? 'record is waiting for your review' : 'records are waiting for your review', to: 'approvals', Icon: FiFileText, tone: 'amber' },
    { count: changes, text: changes === 1 ? 'of your drafts has changes requested' : 'of your drafts have changes requested', to: 'drafts', Icon: FiEdit3, tone: 'amber' },
    { count: publishable, text: publishable === 1 ? 'approved record is ready to publish' : 'approved records are ready to publish', to: 'records', Icon: FiGlobe, tone: 'green' },
    { count: mineOverdue.length, text: mineOverdue.length === 1 ? 'of your actions is overdue' : 'of your actions are overdue', to: 'actions', Icon: FiAlertCircle, tone: 'red' },
    { count: drafts, text: personal ? (drafts === 1 ? 'draft to finalize' : 'drafts to finalize') : drafts === 1 ? 'draft not yet submitted' : 'drafts not yet submitted', to: 'drafts', Icon: FiEdit3, tone: 'blue' },
  ];
  const needs = allNeeds.filter((entry) => entry.count > 0);

  const upcoming = useMemo(() => {
    if (!member) return [] as CalendarEvent[];
    return collectCalendarEvents({
      userId: identity.id,
      origin: typeof window === 'undefined' ? '' : window.location.origin,
      today,
      spaces: [{ workspace: fullWorkspace, member }],
      records,
      progress: progress.filter((entry) => entry.userId === identity.id),
      resolutions: votes,
      goals,
    })
      .filter((event) => event.date >= today && event.date <= shift(today, 21))
      .slice(0, 6);
  }, [member, identity.id, today, fullWorkspace, records, progress, votes, goals]);
  function openEvent(event: CalendarEvent) {
    const recordId = new URL(event.url, 'https://minutes.invalid').searchParams.get('recordId');
    const record = recordId && records.find((entry) => entry.id === recordId);
    if (record) onOpenRecord(record);
    else onNavigate(event.category === 'Vote' ? 'votes' : event.category === 'Goal' ? 'goals' : 'actions');
  }
  const when = (date: string) => {
    const days = Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / DAY_MS);
    return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
  };
  const categoryIcon = { Action: FiCheck, Meeting: FiCalendar, Vote: FiCheckSquare, Goal: FiTarget };

  return (
    <>
      <div className="mn-insights-grid">
        <section className="mn-panel mn-insight-panel" aria-labelledby="needs-you">
          <div className="mn-insight-heading">
            <h2 id="needs-you">
              <FiAlertCircle /> Needs you
            </h2>
          </div>
          {needs.length ? (
            <ul className="mn-needs-list">
              {needs.map(({ count, text, to, Icon, tone }) => (
                <li key={text}>
                  <button onClick={() => onNavigate(to)}>
                    <span className={`mn-needs-icon mn-tone-${tone}`}>
                      <Icon />
                    </span>
                    <span>
                      <b>{count}</b> {text}
                    </span>
                    <FiChevronRight />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mn-insight-empty">
              <FiCheck /> Nothing needs you right now.
            </p>
          )}
        </section>
        <section className="mn-panel mn-insight-panel" aria-labelledby="coming-up">
          <div className="mn-insight-heading">
            <h2 id="coming-up">
              <FiClock /> Coming up
            </h2>
            <small>Next three weeks</small>
          </div>
          {upcoming.length ? (
            <ul className="mn-upcoming-list">
              {upcoming.map((event) => {
                const Icon = categoryIcon[event.category];
                return (
                  <li key={event.uid}>
                    <button onClick={() => openEvent(event)}>
                      <span className="mn-upcoming-date">
                        <b>{new Date(`${event.date}T12:00:00`).getDate()}</b>
                        <small>{new Date(`${event.date}T12:00:00`).toLocaleDateString('en-GB', { month: 'short' })}</small>
                      </span>
                      <span className="mn-upcoming-text">
                        <strong>{event.title}</strong>
                        <small>
                          <Icon /> {when(event.date)} · {event.description}
                        </small>
                      </span>
                      <FiChevronRight />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mn-insight-empty">
              <FiCalendar /> Nothing dated for you in the next three weeks.
            </p>
          )}
        </section>
      </div>
      <div className={`mn-insights-grid ${memories.length ? '' : 'mn-insights-single'}`}>
        <section className="mn-panel mn-insight-panel mn-follow-through" aria-labelledby="follow-through">
          <div className="mn-insight-heading">
            <h2 id="follow-through">
              <FiTrendingUp /> Follow-through
            </h2>
            <button className="mn-text-button" onClick={() => onNavigate('actions')}>
              Action items <FiChevronRight />
            </button>
          </div>
          {agreed.length ? (
            <>
              <div className="mn-follow-figure">
                <strong>{percent}%</strong>
                <span>
                  of the actions agreed in approved records are done
                  <small>
                    {finished.length} of {agreed.length}
                  </small>
                </span>
              </div>
              <div className="mn-follow-bar" role="img" aria-label={`${percent}% of agreed actions are done`}>
                <span style={{ width: `${percent}%` }} />
                {!!overdueAll.length && <i style={{ width: `${Math.round((overdueAll.length / agreed.length) * 100)}%` }} />}
              </div>
            </>
          ) : (
            <p className="mn-insight-empty">No actions agreed in approved records yet.</p>
          )}
          <dl className="mn-follow-facts">
            <div>
              <dt>Overdue</dt>
              <dd className={overdueAll.length ? 'mn-follow-alert' : ''}>{overdueAll.length}</dd>
            </div>
            <div>
              <dt>{personal ? 'Finalized, last 30 days' : 'Decisions, last 30 days'}</dt>
              <dd>{recentDecisions}</dd>
            </div>
            {!personal && (
              <div>
                <dt>Votes decided, last 30 days</dt>
                <dd>{recentVotes}</dd>
              </div>
            )}
            <div>
              <dt>Active goals</dt>
              <dd>{goals.filter((goal) => goal.status === 'active').length}</dd>
            </div>
          </dl>
        </section>
        {!!memories.length && (
          <section className="mn-panel mn-insight-panel" aria-labelledby="recent-moments">
            <div className="mn-insight-heading">
              <h2 id="recent-moments">
                <FiHeart /> Recent moments
              </h2>
              <button className="mn-text-button" onClick={() => onNavigate('memories')}>
                All memories <FiChevronRight />
              </button>
            </div>
            <div className="mn-moments-strip">
              {memories.map((item) => (
                <button key={item.id} onClick={() => onNavigate('memories')} title={item.caption || item.recordTitle}>
                  <Media item={item} demo={demo} />
                  <span>
                    {item.caption || item.recordTitle}
                    <small>{formatDate(item.recordDate)}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
