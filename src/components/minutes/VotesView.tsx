import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  FiCheck,
  FiCheckSquare,
  FiClock,
  FiEyeOff,
  FiFileText,
  FiLock,
  FiMinus,
  FiPlus,
  FiSlash,
  FiThumbsDown,
  FiThumbsUp,
  FiUsers,
  FiX,
} from 'react-icons/fi';
import {
  canPropose,
  canReadResolution,
  castVote,
  checkIn,
  closeEarly,
  delegateVote,
  eligibleVoters,
  majorityHelp,
  majorityLabels,
  MAJORITIES,
  outcomeLabels,
  parseResolution,
  resolutionView,
  revokeProxy,
  resultSentence,
  settle,
  withdraw,
  type Majority,
  type QuorumBasis,
  type MinutesResolution,
  type ResolutionView,
  type VoteChoice,
} from '@/lib/minutes/resolutions';
import type { Workspace } from '@/lib/minutes/types';
import { Dialog, formatDate, request, useConfirm } from './shared';
import { voteOpenedEmail } from '@/lib/minutes/voteEmails';
import EmailFrame from './EmailFrame';
import type { ViewContext } from './context';

type Tab = 'open' | 'decided' | 'all';
const choiceMeta: Record<VoteChoice, { label: string; icon: typeof FiThumbsUp }> = {
  for: { label: 'For', icon: FiThumbsUp },
  against: { label: 'Against', icon: FiThumbsDown },
  abstain: { label: 'Abstain', icon: FiMinus },
};
const QUORUMS = [0, 25, 50, 66, 75, 100];

function timeLeft(closesAt: string, now: number) {
  const minutes = Math.round((new Date(closesAt).getTime() - now) / 60000);
  if (minutes <= 0) return 'Closing now';
  if (minutes < 60) return `Closes in ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Closes in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  const days = Math.round(hours / 24);
  return `Closes in ${days} ${days === 1 ? 'day' : 'days'}`;
}
const at = (value: string) =>
  new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
/** A local date-time input value, one week from now at 18:00. */
function defaultClose() {
  const date = new Date(Date.now() + 7 * 86400000);
  date.setHours(18, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function Turnout({ view }: { view: ResolutionView }) {
  const share = view.eligible ? Math.round((view.cast / view.eligible) * 100) : 0;
  const mark = view.eligible ? Math.min(100, (view.needed / view.eligible) * 100) : 0;
  return (
    <div className="mn-vote-turnout">
      <div className="mn-vote-turnout-bar" role="img" aria-label={`${view.cast} of ${view.eligible} have voted`}>
        <span style={{ width: `${share}%` }} />
        {view.quorum > 0 && <i style={{ left: `${mark}%` }} title={`Quorum: ${view.needed} votes`} />}
      </div>
      <small>
        {view.cast} of {view.eligible} voted
        {view.quorum > 0 && ` · quorum ${view.needed}`}
      </small>
    </div>
  );
}
function StatusChip({ view, now }: { view: ResolutionView; now: number }) {
  if (view.status === 'withdrawn') return <span className="mn-vote-chip mn-vote-withdrawn"><FiSlash /> Withdrawn</span>;
  if (view.status === 'open') return <span className="mn-vote-chip mn-vote-open"><FiClock /> {timeLeft(view.closesAt, now)}</span>;
  return (
    <span className={`mn-vote-chip mn-vote-${view.outcome}`}>
      {view.outcome === 'carried' ? <FiCheck /> : <FiX />} {view.outcome ? outcomeLabels[view.outcome] : 'Closed'}
    </span>
  );
}

export default function VotesView({
  ctx,
  demoResolutions,
  setDemoResolutions,
  onMinute,
}: {
  ctx: ViewContext;
  /** The demo keeps its votes in the browser; real workspaces load them from the server. */
  demoResolutions?: MinutesResolution[];
  setDemoResolutions?: (update: (all: MinutesResolution[]) => MinutesResolution[]) => void;
  onMinute: (view: ResolutionView) => void;
}) {
  const { workspace, member, demo, identity, run, notify, busy, allMembers } = ctx;
  const confirm = useConfirm();
  const [tab, setTab] = useState<Tab>('open');
  const [loaded, setLoaded] = useState<ResolutionView[]>([]);
  const [loading, setLoading] = useState(!demo);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [emailFor, setEmailFor] = useState<ResolutionView | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  // Counting uses everyone in the workspace; names shown are limited to the people this viewer can see.
  const fullWorkspace: Workspace = useMemo(() => ({ ...workspace, members: allMembers }), [workspace, allMembers]);
  const demoViews = useMemo(
    () =>
      (demoResolutions || [])
        .filter((item) => item.workspaceId === workspace.id)
        .map((item) => ({ ...item, ...(settle(item, fullWorkspace, new Date(now)) || {}) }))
        .filter((item) => canReadResolution(item, member))
        .map((item) => resolutionView(item, fullWorkspace, identity.id, workspace.members)),
    [demoResolutions, workspace, fullWorkspace, member, identity.id, now]
  );
  useEffect(() => {
    if (demo) return;
    let active = true;
    setLoading(true);
    request(`resolutions?workspaceId=${encodeURIComponent(workspace.id)}`)
      .then((data) => active && setLoaded(data.resolutions || []))
      .catch((error) => active && notify(error.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [demo, workspace.id, notify]);
  const views = demo ? demoViews : loaded;
  const open = views.find((view) => view.id === openId);
  const waiting = views.filter((view) => view.canVote && !view.myChoice);
  const shown = views
    .filter((view) => (tab === 'all' ? true : tab === 'open' ? view.status === 'open' : view.status === 'closed'))
    .sort((a, b) =>
      a.status === 'open' && b.status === 'open'
        ? a.closesAt.localeCompare(b.closesAt)
        : (b.closedAt || b.opensAt).localeCompare(a.closedAt || a.opensAt)
    );
  const spaces = member
    ? [
        ...(canPropose(member, null, null) ? [{ branchId: null, subspaceId: null, name: workspace.kind === 'group' ? 'Whole group' : 'Whole organization' }] : []),
        ...workspace.branches.filter((branch) => canPropose(member, branch.id, null)).map((branch) => ({ branchId: branch.id, subspaceId: null, name: branch.name })),
        ...(workspace.subspaces || []).filter((space) => canPropose(member, null, space.id)).map((space) => ({ branchId: null, subspaceId: space.id, name: space.name })),
      ]
    : [];
  const placeName = (view: Pick<ResolutionView, 'branchId' | 'subspaceId' | 'deletedSpaceName'>) =>
    view.deletedSpaceName ? `Former space: ${view.deletedSpaceName}` : view.subspaceId
      ? workspace.subspaces?.find((space) => space.id === view.subspaceId)?.name || 'Subspace'
      : view.branchId
        ? workspace.branches.find((branch) => branch.id === view.branchId)?.name || 'Branch'
        : workspace.kind === 'group' ? 'Whole group' : 'Whole organization';

  function replace(view: ResolutionView) {
    setLoaded((all) => (all.some((item) => item.id === view.id) ? all.map((item) => (item.id === view.id ? view : item)) : [view, ...all]));
  }
  /** Demo and server go through the same rules; the demo stores the raw vote in this browser. */
  async function act(view: ResolutionView, action: 'vote' | 'close' | 'withdraw' | 'check_in' | 'delegate' | 'revoke_proxy', choice?: VoteChoice, targetId?: string) {
    if (demo) {
      const item = demoResolutions?.find((entry) => entry.id === view.id);
      if (!item || !member) return;
      const current = { ...item, ...(settle(item, fullWorkspace, new Date()) || {}) };
      // Rule checks may refuse the action; they run before any state changes.
      const next =
        action === 'vote'
          ? castVote(current, fullWorkspace, identity.id, choice, new Date(), targetId || identity.id)
          : action === 'check_in' ? checkIn(current, fullWorkspace, identity.id, new Date())
          : action === 'delegate' ? delegateVote(current, fullWorkspace, identity.id, targetId || '', new Date())
          : action === 'revoke_proxy' ? revokeProxy(current, identity.id, new Date())
          : action === 'close'
            ? closeEarly(current, fullWorkspace, member, new Date())
            : withdraw(current, member, new Date());
      setDemoResolutions?.((all) => all.map((entry) => (entry.id === next.id ? next : entry)));
      return;
    }
    const data = await request('resolutions', 'PATCH', { workspaceId: workspace.id, id: view.id, action, choice, forUserId: action === 'vote' ? targetId : undefined, toId: action === 'delegate' ? targetId : undefined });
    replace(data.resolution);
  }
  async function vote(view: ResolutionView, choice: VoteChoice, forUserId?: string) {
    // A ballot can be changed until voting closes, so it is cast straight away.
    await run(async () => {
      await act(view, 'vote', choice, forUserId);
    });
  }
  async function participation(view: ResolutionView, action: 'check_in' | 'delegate' | 'revoke_proxy', targetId?: string) {
    await run(async () => { await act(view, action, undefined, targetId); });
  }
  async function manage(view: ResolutionView, action: 'close' | 'withdraw') {
    const ok = await confirm(
      action === 'close'
        ? { title: 'Close voting now?', message: `${view.cast} of ${view.eligible} people have voted. The result is decided with the votes cast so far, and no one else can vote.`, confirmLabel: 'Close voting', danger: true }
        : { title: 'Withdraw this motion?', message: 'Voting stops and no result is recorded. Votes already cast are discarded from the result.', confirmLabel: 'Withdraw motion', danger: true }
    );
    if (!ok) return;
    await run(async () => {
      await act(view, action);
      notify(action === 'close' ? 'Voting closed. The result is final.' : 'The motion was withdrawn.');
    });
  }

  return (
    <>
      <section className="mn-votes-hero">
        <div>
          <span className="mn-eyebrow">
            <FiCheckSquare /> Written resolutions
          </span>
          <h2>Decide between meetings.</h2>
          <p>
            Put a motion to the people of a space. Everyone eligible votes for, against or abstains before the deadline; results stay
            hidden until voting closes, then the outcome can be minuted as a record.
          </p>
        </div>
        <dl>
          <div>
            <dt>Open</dt>
            <dd>{views.filter((view) => view.status === 'open').length}</dd>
          </div>
          <div>
            <dt>Need your vote</dt>
            <dd>{waiting.length}</dd>
          </div>
          <div>
            <dt>Decided</dt>
            <dd>{views.filter((view) => view.status === 'closed').length}</dd>
          </div>
        </dl>
      </section>
      <div className="mn-memory-filters">
        <div className="mn-tabs" role="tablist" aria-label="Votes">
          {(['open', 'decided', 'all'] as Tab[]).map((value) => (
            <button key={value} role="tab" aria-selected={tab === value} className={tab === value ? 'mn-active' : ''} onClick={() => setTab(value)}>
              {value === 'open' ? 'Open' : value === 'decided' ? 'Decided' : 'All'}
            </button>
          ))}
        </div>
        {spaces.length > 0 && workspace.kind !== 'personal' && (
          <button className="mn-button mn-primary" onClick={() => setCreating(true)}>
            <FiPlus /> Put a motion to a vote
          </button>
        )}
      </div>
      {loading ? (
        <div className="mn-empty mn-loading">
          <span className="mn-loading-spinner" />
          <p>Loading votes…</p>
        </div>
      ) : shown.length ? (
        <div className="mn-vote-list">
          {shown.map((view) => (
            <article key={view.id} className={`mn-panel mn-vote-card ${view.canVote && !view.myChoice ? 'mn-vote-needed' : ''}`}>
              <header>
                <StatusChip view={view} now={now} />
                <span className="mn-vote-place">
                  <FiUsers /> {placeName(view)}
                </span>
                {view.secret && (
                  <span className="mn-vote-place">
                    <FiEyeOff /> Secret ballot
                  </span>
                )}
              </header>
              <h3>{view.title}</h3>
              <p className="mn-vote-motion-excerpt">{view.motion}</p>
              <footer>
                {view.status === 'closed' && view.results ? (
                  <span className="mn-vote-mini-result">
                    <b>{view.results.for}</b> for · <b>{view.results.against}</b> against · <b>{view.results.abstain}</b> abstained
                  </span>
                ) : (
                  <Turnout view={view} />
                )}
                <span className="mn-vote-mine">
                  {view.myChoice
                    ? `You voted ${choiceMeta[view.myChoice].label.toLowerCase()}`
                    : view.canVote
                      ? 'Your vote is needed'
                      : view.status === 'open'
                        ? `${placeName(view)} votes on this`
                        : ''}
                </span>
                <button className={`mn-button ${view.canVote && !view.myChoice ? 'mn-primary' : 'mn-secondary'}`} onClick={() => setOpenId(view.id)}>
                  {view.canVote && !view.myChoice ? 'Vote' : view.status === 'open' ? 'View' : 'See result'}
                </button>
              </footer>
            </article>
          ))}
        </div>
      ) : (
        <div className="mn-panel mn-empty">
          <FiCheckSquare />
          <h3>{tab === 'open' ? 'No open votes' : tab === 'decided' ? 'Nothing decided yet' : 'No votes yet'}</h3>
          <p>
            {spaces.length
              ? 'When a decision cannot wait for the next meeting, put a motion to a vote. Everyone eligible in that space can vote.'
              : 'When someone puts a motion to your space, it appears here for you to vote on.'}
          </p>
        </div>
      )}
      {open && (
        <Dialog title={open.title} onClose={() => setOpenId(null)} wide eyebrow={`VOTE · ${placeName(open).toUpperCase()}`}>
          <div className="mn-vote-detail">
            <blockquote className="mn-vote-motion">{open.motion}</blockquote>
            <dl className="mn-vote-rules">
              <div>
                <dt>Decided by</dt>
                <dd>
                  {majorityLabels[open.majority]}
                  <small>{majorityHelp[open.majority]}</small>
                </dd>
              </div>
              <div>
                <dt>Quorum</dt>
                <dd>
                  {open.quorum ? `${open.quorum}% · ${open.needed} of ${open.eligible} required` : 'None'}
                  <small>{open.quorumBasis === 'attendance' ? 'Based on check-ins, including represented proxy voters.' : open.quorumBasis === 'both' ? 'Both ballots and check-ins must reach quorum.' : 'Based on ballots, including abstentions.'} {open.attendance} checked in.</small>
                </dd>
              </div>
              <div>
                <dt>Ballot</dt>
                <dd>
                  {open.secret ? 'Secret' : 'Recorded'}
                  <small>{open.secret ? 'Only totals are shown, never who chose what.' : 'After closing, people see who voted which way.'}</small>
                </dd>
              </div>
              <div>
                <dt>{open.status === 'open' ? 'Closes' : 'Closed'}</dt>
                <dd>
                  {at(open.status === 'open' ? open.closesAt : open.closedAt || open.closesAt)}
                  <small>
                    Proposed by {open.proposer} · {formatDate(open.opensAt, true)}
                    {open.closedEarly ? ' · closed early' : ''}
                  </small>
                </dd>
              </div>
            </dl>
            {open.status === 'open' && (
              <>
                <Turnout view={open} />
                {open.proxyCandidates.length > 0 && <div className="mn-vote-participation">
                  {!open.checkedIn && <button className="mn-button mn-secondary" disabled={busy} onClick={() => participation(open, 'check_in')}>Check in as attending</button>}
                  {open.checkedIn && <small>Attendance recorded</small>}
                  {open.myProxy ? <button className="mn-button mn-secondary" disabled={busy} onClick={() => participation(open, 'revoke_proxy')}>Revoke proxy for {open.myProxy.name}</button> : !open.myChoice && <label>Appoint a proxy
                    <select disabled={busy} value="" onChange={(event) => { if (event.target.value) void participation(open, 'delegate', event.target.value); }}>
                      <option value="">Choose an eligible member</option>
                      {open.proxyCandidates.map((person) => <option key={person.userId} value={person.userId}>{person.name}</option>)}
                    </select>
                  </label>}
                </div>}
                {open.canVote ? (
                  <div className="mn-vote-choices" role="group" aria-label="Your vote">
                    {(Object.keys(choiceMeta) as VoteChoice[]).map((choice) => {
                      const Icon = choiceMeta[choice].icon;
                      return (
                        <button
                          key={choice}
                          className={`mn-vote-choice mn-vote-choice-${choice} ${open.myChoice === choice ? 'mn-selected' : ''}`}
                          aria-pressed={open.myChoice === choice}
                          disabled={busy}
                          onClick={() => vote(open, choice)}
                        >
                          <Icon /> {choiceMeta[choice].label}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mn-vote-note">
                    <FiLock /> Only the people of {placeName(open)} who were members when the vote opened can vote on this motion.
                  </p>
                )}
                <p className="mn-vote-note">
                  {open.myChoice
                    ? 'You can change your vote until voting closes.'
                    : 'Results stay hidden until voting closes, so early votes cannot sway later ones.'}
                </p>
                {open.proxyFor.map((person) => <div key={person.userId} className="mn-vote-proxy">
                  <strong>Vote for {person.name} as proxy</strong>
                  <div className="mn-vote-choices">{(Object.keys(choiceMeta) as VoteChoice[]).map((choice) => <button key={choice} className="mn-vote-choice" disabled={busy} onClick={() => vote(open, choice, person.userId)}>{choiceMeta[choice].label}</button>)}</div>
                </div>)}
              </>
            )}
            {open.status === 'closed' && open.results && (
              <section className={`mn-vote-result mn-vote-result-${open.outcome}`}>
                <h3>{open.outcome ? outcomeLabels[open.outcome] : 'Closed'}</h3>
                <p>{resultSentence(open)}</p>
                <div className="mn-vote-bars">
                  {(Object.keys(choiceMeta) as VoteChoice[]).map((choice) => {
                    const count = open.results![choice];
                    const total = Math.max(1, open.cast);
                    return (
                      <div key={choice} className={`mn-vote-bar mn-vote-bar-${choice}`}>
                        <span>{choiceMeta[choice].label}</span>
                        <div>
                          <i style={{ width: `${(count / total) * 100}%` }} />
                        </div>
                        <b>{count}</b>
                        {open.voters && open.voters[choice].length > 0 && <small>{open.voters[choice].join(', ')}</small>}
                      </div>
                    );
                  })}
                </div>
                {open.unnamedVoters > 0 && (
                  <p className="mn-vote-note">{open.unnamedVoters} {open.unnamedVoters === 1 ? 'vote' : 'votes'} came from people outside your view.</p>
                )}
              </section>
            )}
            {open.status === 'withdrawn' && <p className="mn-vote-note">This motion was withdrawn before voting closed. No result was recorded.</p>}
            <div className="mn-dialog-footer">
              {open.canManage && (
                <>
                  <button className="mn-button mn-secondary" onClick={() => setEmailFor(open)}>
                    Preview the email
                  </button>
                  <button className="mn-button mn-secondary" disabled={busy} onClick={() => manage(open, 'withdraw')}>
                    Withdraw
                  </button>
                  <button className="mn-button mn-secondary" disabled={busy} onClick={() => manage(open, 'close')}>
                    Close voting now
                  </button>
                </>
              )}
              {open.status === 'closed' && !open.deletedSpaceName && member && canPropose(member, open.branchId, open.subspaceId) && (
                <button
                  className="mn-button mn-primary"
                  onClick={() => {
                    setOpenId(null);
                    onMinute(open);
                  }}
                >
                  <FiFileText /> Minute this result
                </button>
              )}
              <button className="mn-button mn-secondary" onClick={() => setOpenId(null)}>
                Close
              </button>
            </div>
          </div>
        </Dialog>
      )}
      {emailFor && (() => {
        // The same wording the server sends; the demo shows it without sending anything.
        const email = voteOpenedEmail({
          recipientName: 'Ada',
          workspaceName: workspace.name,
          placeName: emailFor.subspaceId || emailFor.branchId ? placeName(emailFor) : workspace.kind === 'group' ? 'the whole group' : 'the whole organization',
          title: emailFor.title,
          motion: emailFor.motion,
          closesAt: emailFor.closesAt,
          url: `${window.location.origin}/?workspaceId=${encodeURIComponent(workspace.id)}&view=votes`,
          proposerName: emailFor.proposer,
        });
        return (
          <Dialog title="The email voters receive" onClose={() => setEmailFor(null)} wide eyebrow="VOTE EMAIL">
            <div className="mn-email-preview">
              <p className="mn-vote-note">
                {demo
                  ? 'The demo never sends email. In a real workspace, everyone who can vote gets this when the vote opens, except the proposer and anyone who turned vote emails off in their profile.'
                  : 'Sent when the vote opened to everyone who can vote, except the proposer and anyone who turned vote emails off in their profile. Each person sees their own name.'}
              </p>
              <dl>
                <dt>Subject</dt>
                <dd>{email.subject}</dd>
              </dl>
              <EmailFrame html={email.html} title={`Vote email: ${email.subject}`} />
              <details className="mn-email-plain">
                <summary>Plain-text version</summary>
                <pre>{email.text}</pre>
              </details>
              <div className="mn-dialog-footer">
                <button className="mn-button mn-secondary" onClick={() => setEmailFor(null)}>
                  Close
                </button>
              </div>
            </div>
          </Dialog>
        );
      })()}
      {creating && member && (
        <NewMotion
          spaces={spaces}
          workspace={fullWorkspace}
          busy={busy}
          onCancel={() => setCreating(false)}
          onCreate={async (input, place) => {
            const voters = eligibleVoters(fullWorkspace, place.branchId, place.subspaceId).length;
            if (voters < 2) {
              notify('A vote needs at least two people in this space.');
              return;
            }
            try {
              parseResolution(input, new Date());
            } catch (error) {
              notify(error instanceof Error ? error.message : 'Please check the motion.');
              return;
            }
            const ok = await confirm({
              title: 'Open this vote?',
              message: `${voters} people in ${place.name} can vote. The motion cannot be edited once voting starts.`,
              confirmLabel: 'Open the vote',
            });
            if (!ok) return;
            const others = eligibleVoters(fullWorkspace, place.branchId, place.subspaceId).filter((id) => id !== identity.id).length;
            const people = (count: number) => `${count} ${count === 1 ? 'person' : 'people'}`;
            await run(async () => {
              let message = '';
              if (demo) {
                message = `Voting is open. In a real workspace, ${people(others)} would get an email about it; the demo never sends email.`;
                const fields = parseResolution(input, new Date());
                const stamp = new Date().toISOString();
                const created: MinutesResolution = {
                  id: `demo-vote-${crypto.randomUUID()}`, workspaceId: workspace.id, branchId: place.branchId, subspaceId: place.subspaceId,
                  proposerId: identity.id, proposerName: identity.name, ...fields,
                  eligibleIds: eligibleVoters(fullWorkspace, place.branchId, place.subspaceId), ballots: [], opensAt: stamp,
                  status: 'open', outcome: null, closedAt: null, closedEarlyBy: null, revision: 1, createdAt: stamp, updatedAt: stamp,
                };
                setDemoResolutions?.((all) => [created, ...all]);
              } else {
                const data = await request('resolutions', 'POST', { workspaceId: workspace.id, ...input, branchId: place.branchId, subspaceId: place.subspaceId });
                replace(data.resolution);
                message = data.emailed
                  ? `Voting is open. ${people(data.emailed)} ${data.emailed === 1 ? 'was' : 'were'} emailed, and it appears in their notifications.`
                  : 'Voting is open. It appears in voters’ notifications.';
              }
              setCreating(false);
              setTab('open');
              notify(message);
            });
          }}
        />
      )}
    </>
  );
}

function NewMotion({
  spaces,
  workspace,
  busy,
  onCancel,
  onCreate,
}: {
  spaces: { branchId: string | null; subspaceId: string | null; name: string }[];
  workspace: Workspace;
  busy: boolean;
  onCancel: () => void;
  onCreate: (
    input: { title: string; motion: string; majority: Majority; quorum: number; quorumBasis: QuorumBasis; secret: boolean; closesAt: string },
    place: { branchId: string | null; subspaceId: string | null; name: string }
  ) => Promise<void>;
}) {
  const [place, setPlace] = useState(0);
  const [title, setTitle] = useState('');
  const [motion, setMotion] = useState('');
  const [majority, setMajority] = useState<Majority>('simple');
  const [quorum, setQuorum] = useState(50);
  const [quorumBasis, setQuorumBasis] = useState<QuorumBasis>('ballots');
  const [secret, setSecret] = useState(false);
  const [closes, setCloses] = useState(defaultClose);
  const chosen = spaces[place];
  const voters = chosen ? eligibleVoters(workspace, chosen.branchId, chosen.subspaceId).length : 0;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!chosen) return;
    await onCreate({ title, motion, majority, quorum, quorumBasis, secret, closesAt: new Date(closes).toISOString() }, chosen);
  }
  return (
    <Dialog title="Put a motion to a vote" onClose={onCancel} wide eyebrow="NEW VOTE">
      <form className="mn-editor mn-vote-form" onSubmit={submit}>
        <div className="mn-form-grid">
          <label className="mn-span-2">
            Title
            <input required autoFocus maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Move the monthly meeting to Saturdays" />
          </label>
          <label className="mn-span-2">
            The motion
            <textarea
              required
              rows={4}
              maxLength={4000}
              value={motion}
              onChange={(e) => setMotion(e.target.value)}
              placeholder="That the Lagos branch holds its monthly meeting on the first Saturday of each month, starting in January."
            />
          </label>
          <label>
            Who votes
            <select value={place} onChange={(e) => setPlace(Number(e.target.value))}>
              {spaces.map((space, index) => (
                <option key={`${space.branchId}-${space.subspaceId}`} value={index}>
                  {space.name}
                </option>
              ))}
            </select>
            <small className="mn-vote-voters">{voters} {voters === 1 ? 'person' : 'people'} can vote</small>
          </label>
          <label>
            Voting closes
            <input type="datetime-local" required value={closes} onChange={(e) => setCloses(e.target.value)} />
          </label>
        </div>
        <fieldset className="mn-vote-majority">
          <legend>How it is decided</legend>
          {MAJORITIES.map((value) => (
            <label key={value} className={majority === value ? 'mn-selected' : ''}>
              <input type="radio" name="majority" checked={majority === value} onChange={() => setMajority(value)} />
              <strong>{majorityLabels[value]}</strong>
              <small>{majorityHelp[value]}</small>
            </label>
          ))}
        </fieldset>
        <div className="mn-form-grid">
          <label>
            Quorum
            <select value={quorum} onChange={(e) => setQuorum(Number(e.target.value))}>
              {QUORUMS.map((value) => (
                <option key={value} value={value}>
                  {value === 66 ? 'Two-thirds of eligible people must vote' : value ? `${value}% of eligible people must vote` : 'No quorum'}
                </option>
              ))}
            </select>
          </label>
          <label>
            Ballot
            <select value={secret ? 'secret' : 'recorded'} onChange={(e) => setSecret(e.target.value === 'secret')}>
              <option value="recorded">Recorded: names shown after closing</option>
              <option value="secret">Secret: totals only</option>
            </select>
          </label>
          <label>Quorum measured by
            <select value={quorumBasis} onChange={(event) => setQuorumBasis(event.target.value as QuorumBasis)}>
              <option value="ballots">Ballots cast</option>
              <option value="attendance">Attendance check-ins</option>
              <option value="both">Both ballots and attendance</option>
            </select>
          </label>
        </div>
        <div className="mn-dialog-footer">
          <p>
            <FiClock /> Voting closes early once everyone has voted.
          </p>
          <button type="button" className="mn-button mn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button className="mn-button mn-primary" disabled={busy || !chosen}>
            Open the vote
          </button>
        </div>
      </form>
    </Dialog>
  );
}
