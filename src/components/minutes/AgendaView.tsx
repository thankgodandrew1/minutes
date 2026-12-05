import { useEffect, useState, type FormEvent } from 'react';
import { FiCheck, FiClipboard, FiFileText, FiPlus, FiRotateCcw, FiX } from 'react-icons/fi';
import {
  canManageAgenda,
  canProposeAgenda,
  canSeeAgenda,
  parseAgendaItem,
  type AgendaItem,
} from '@/lib/minutes/collaboration';
import type { ViewContext } from './context';
import { useDemoList } from './demoStore';
import { formatDate, request, useConfirm } from './shared';

const daysAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString();
export const seedAgenda = (): AgendaItem[] => [
  { id: 'demo-agenda-1', workspaceId: 'demo-org', branchId: 'lagos', subspaceId: null, title: 'Fix the projector before the next meeting',
    note: 'It failed twice last month and we lost twenty minutes each time.', proposerId: 'p-emeka', proposerName: 'Emeka Obi',
    createdAt: daysAgo(3), status: 'proposed', decidedByName: null, decidedAt: null },
  { id: 'demo-agenda-2', workspaceId: 'demo-org', branchId: null, subspaceId: null, title: 'Share outreach photos with every branch',
    note: '', proposerId: 'p-sarah', proposerName: 'Sarah Johnson', createdAt: daysAgo(2), status: 'proposed', decidedByName: null, decidedAt: null },
  { id: 'demo-agenda-3', workspaceId: 'demo-group', branchId: null, subspaceId: null, title: 'Agree the reunion budget',
    note: 'So we can start collecting contributions in January.', proposerId: 'p-daniel', proposerName: 'Daniel Morgan',
    createdAt: daysAgo(1), status: 'proposed', decidedByName: null, decidedAt: null },
];
/** The demo and the editor share one list of proposals. */
export const useDemoAgenda = (enabled: boolean) => useDemoList<AgendaItem>('agenda', seedAgenda, enabled);

type Tab = 'waiting' | 'decided' | 'all';

/** Items people want discussed at the next meeting of their space. */
export default function AgendaView({ ctx, onStartMeeting }: { ctx: ViewContext; onStartMeeting: (spaceId?: string) => void }) {
  const { workspace, member, demo, identity, notify } = ctx;
  const confirm = useConfirm();
  const [demoItems, setDemoItems] = useDemoAgenda(demo);
  const [loaded, setLoaded] = useState<AgendaItem[]>([]);
  const [loading, setLoading] = useState(!demo);
  const [tab, setTab] = useState<Tab>('waiting');
  const [place, setPlace] = useState(0);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (demo) return;
    let active = true;
    request(`agenda?workspaceId=${encodeURIComponent(workspace.id)}`)
      .then((data) => active && setLoaded(data.items || []))
      .catch((e) => active && notify(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [demo, workspace.id, notify]);
  const items = (demo ? demoItems.filter((item) => item.workspaceId === workspace.id) : loaded).filter((item) => canSeeAgenda(item, member));
  const spaces = [
    { branchId: null, subspaceId: null, name: workspace.kind === 'group' ? 'Whole group' : 'Headquarters / whole organization' },
    ...workspace.branches.map((branch) => ({ branchId: branch.id, subspaceId: null, name: branch.name })),
    ...(workspace.subspaces || []).map((space) => ({ branchId: null, subspaceId: space.id, name: space.name })),
  ].filter((space) => canProposeAgenda(member, workspace, space.branchId, space.subspaceId));
  const chosen = spaces[Math.min(place, spaces.length - 1)];
  const nameOf = (item: Pick<AgendaItem, 'branchId' | 'subspaceId'>) =>
    item.subspaceId
      ? workspace.subspaces?.find((space) => space.id === item.subspaceId)?.name || 'Subspace'
      : item.branchId
        ? workspace.branches.find((branch) => branch.id === item.branchId)?.name || 'Branch'
        : workspace.kind === 'group' ? 'Whole group' : 'Headquarters';
  const shown = items.filter((item) => (tab === 'all' ? true : tab === 'waiting' ? item.status === 'proposed' : item.status !== 'proposed'));
  const groups = Array.from(new Map(shown.map((item) => [`${item.branchId || ''}:${item.subspaceId || ''}`, item])).values()).map((sample) => ({
    key: `${sample.branchId || ''}:${sample.subspaceId || ''}`,
    sample,
    items: shown.filter((item) => item.branchId === sample.branchId && item.subspaceId === sample.subspaceId),
  }));

  async function propose(event: FormEvent) {
    event.preventDefault();
    if (!chosen || !member) return;
    setBusy(true);
    try {
      const fields = parseAgendaItem({ title, note });
      if (demo) {
        setDemoItems((all) => [
          { id: `demo-agenda-${crypto.randomUUID()}`, workspaceId: workspace.id, branchId: chosen.branchId, subspaceId: chosen.subspaceId, ...fields,
            proposerId: identity.id, proposerName: identity.name, createdAt: new Date().toISOString(), status: 'proposed', decidedByName: null, decidedAt: null },
          ...all,
        ]);
      } else {
        const data = await request('agenda', 'POST', { workspaceId: workspace.id, branchId: chosen.branchId, subspaceId: chosen.subspaceId, ...fields });
        setLoaded((all) => [data.item, ...all]);
      }
      setTitle('');
      setNote('');
      setTab('waiting');
      notify(`Proposed for the next ${chosen.name} meeting.`);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not propose this item.');
    } finally {
      setBusy(false);
    }
  }
  async function decide(item: AgendaItem, action: 'schedule' | 'decline' | 'reopen' | 'withdraw') {
    if (action === 'withdraw' && !(await confirm({ title: 'Withdraw your proposal?', message: `“${item.title}” is removed from the list.`, confirmLabel: 'Withdraw', danger: true })))
      return;
    try {
      if (demo) {
        setDemoItems((all) =>
          action === 'withdraw'
            ? all.filter((entry) => entry.id !== item.id)
            : all.map((entry) =>
                entry.id === item.id
                  ? { ...entry, status: action === 'schedule' ? 'scheduled' : action === 'decline' ? 'declined' : 'proposed',
                      decidedByName: action === 'reopen' ? null : identity.name, decidedAt: action === 'reopen' ? null : new Date().toISOString() }
                  : entry
              )
        );
      } else {
        const data = await request('agenda', 'PATCH', { workspaceId: workspace.id, id: item.id, action });
        setLoaded((all) => (action === 'withdraw' ? all.filter((entry) => entry.id !== item.id) : all.map((entry) => (entry.id === item.id ? data.item : entry))));
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not update this item.');
    }
  }

  return (
    <>
      <section className="mn-votes-hero">
        <div>
          <span className="mn-eyebrow">
            <FiClipboard /> Before the meeting
          </span>
          <h2>Shape the next meeting.</h2>
          <p>
            Anyone in a space can suggest what its next meeting should discuss. The people who write its minutes decide what goes on the
            agenda, and add the chosen items in one step when they start the minutes.
          </p>
        </div>
        <dl>
          <div>
            <dt>Waiting</dt>
            <dd>{items.filter((item) => item.status === 'proposed').length}</dd>
          </div>
          <div>
            <dt>On an agenda</dt>
            <dd>{items.filter((item) => item.status === 'scheduled').length}</dd>
          </div>
        </dl>
      </section>
      {spaces.length > 0 && (
        <form className="mn-panel mn-agenda-form" onSubmit={propose}>
          <label>
            For the next meeting of
            <select value={place} onChange={(e) => setPlace(Number(e.target.value))}>
              {spaces.map((space, index) => (
                <option key={`${space.branchId}-${space.subspaceId}`} value={index}>
                  {space.name}
                </option>
              ))}
            </select>
          </label>
          <label className="mn-agenda-title">
            What should be discussed?
            <input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Fix the projector before the next meeting" />
          </label>
          <label className="mn-agenda-note">
            Why <small>Optional</small>
            <input maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="A line of context helps the chair" />
          </label>
          <button className="mn-button mn-primary" disabled={busy || !title.trim()}>
            <FiPlus /> Propose
          </button>
        </form>
      )}
      <div className="mn-memory-filters">
        <div className="mn-tabs" role="tablist" aria-label="Agenda items">
          {(['waiting', 'decided', 'all'] as Tab[]).map((value) => (
            <button key={value} role="tab" aria-selected={tab === value} className={tab === value ? 'mn-active' : ''} onClick={() => setTab(value)}>
              {value === 'waiting' ? 'Waiting' : value === 'decided' ? 'Decided' : 'All'}
            </button>
          ))}
        </div>
      </div>
      {loading ? (
        <div className="mn-empty mn-loading">
          <span className="mn-loading-spinner" />
          <p>Loading proposals…</p>
        </div>
      ) : groups.length ? (
        groups.map((group) => (
          <section key={group.key} className="mn-panel mn-agenda-group">
            <header>
              <h3>{nameOf(group.sample)}</h3>
              {canManageAgenda(group.sample, member) && group.items.some((item) => item.status === 'proposed') && (
                <button className="mn-button mn-secondary" onClick={() => onStartMeeting(group.sample.subspaceId || group.sample.branchId || undefined)}>
                  <FiFileText /> Start this meeting’s minutes
                </button>
              )}
            </header>
            <ul>
              {group.items.map((item) => (
                <li key={item.id} className={`mn-agenda-item mn-agenda-${item.status}`}>
                  <div>
                    <strong>{item.title}</strong>
                    {item.note && <p>{item.note}</p>}
                    <small>
                      Proposed by {item.proposerId === identity.id ? 'you' : item.proposerName} · {formatDate(item.createdAt.slice(0, 10))}
                      {item.status !== 'proposed' && item.decidedByName
                        ? ` · ${item.status === 'scheduled' ? 'added to an agenda' : 'declined'} by ${item.decidedByName}`
                        : ''}
                    </small>
                  </div>
                  <span className={`mn-agenda-status mn-agenda-status-${item.status}`}>
                    {item.status === 'proposed' ? 'Waiting' : item.status === 'scheduled' ? 'On an agenda' : 'Declined'}
                  </span>
                  <span className="mn-agenda-actions">
                    {canManageAgenda(item, member) && item.status === 'proposed' && (
                      <>
                        <button className="mn-text-button" onClick={() => decide(item, 'schedule')}>
                          <FiCheck /> Mark as added
                        </button>
                        <button className="mn-text-button" onClick={() => decide(item, 'decline')}>
                          <FiX /> Decline
                        </button>
                      </>
                    )}
                    {canManageAgenda(item, member) && item.status !== 'proposed' && (
                      <button className="mn-text-button" onClick={() => decide(item, 'reopen')}>
                        <FiRotateCcw /> Reopen
                      </button>
                    )}
                    {item.proposerId === identity.id && item.status === 'proposed' && (
                      <button className="mn-text-button" onClick={() => decide(item, 'withdraw')}>
                        Withdraw
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : (
        <div className="mn-panel mn-empty">
          <FiClipboard />
          <h3>{tab === 'waiting' ? 'Nothing proposed yet' : 'Nothing here yet'}</h3>
          <p>Propose something above, and it appears here for the people who write the minutes.</p>
        </div>
      )}
    </>
  );
}
