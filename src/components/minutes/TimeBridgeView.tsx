import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  FiArrowRight,
  FiClock,
  FiGitBranch,
  FiMail,
  FiPlus,
  FiRadio,
} from 'react-icons/fi';
import {
  bridgeVisible,
  parseBridge,
  type BridgeKind,
  type BridgeStatus,
  type TimeBridgeArtifact,
} from '@/lib/minutes/timeBridge';
import { canCreate, canRead, isHeadquarters } from '@/lib/minutes/permissions';
import type { Member, MinutesRecord, Workspace } from '@/lib/minutes/types';
import { request } from './shared';

type BridgeView = Omit<TimeBridgeArtifact, 'createdById' | 'resolvedById'> & {
  sourceTitle: string;
  workspaceName: string;
  evidenceTitle: string | null;
  isAuthor: boolean;
  canResolve: boolean;
};
const today = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
const futureDate = () =>
  new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);
const demoKey = (identityId: string) =>
  `minutes-demo-time-bridge-v1:${identityId}`;
const kinds: { id: BridgeKind; title: string; description: string }[] = [
  {
    id: 'tripwire',
    title: 'Tripwire',
    description:
      'Name the signal that should change your course, and the response you commit to now.',
  },
  {
    id: 'alternative',
    title: 'Path Not Taken',
    description:
      'Keep the unchosen option and the reason it was set aside visible to future reviewers.',
  },
  {
    id: 'letter',
    title: 'Future Letter',
    description:
      'Leave a dated handoff to the people who can read this record when the day arrives.',
  },
];
const icons = { tripwire: FiRadio, alternative: FiGitBranch, letter: FiMail };
const resultLabels: Record<BridgeStatus, string> = {
  open: 'Open',
  triggered: 'Signal appeared',
  dismissed: 'Signal did not appear',
  revisited: 'Path revisited',
  retired: 'Path retired',
};

export default function TimeBridgeView({
  demo,
  identityId,
  workspace,
  member,
  records,
  sourceRecord,
  onOpenRecord,
}: {
  demo: boolean;
  identityId: string;
  workspace?: Workspace;
  member?: Member;
  records: MinutesRecord[];
  sourceRecord?: MinutesRecord;
  onOpenRecord: (workspaceId: string, recordId: string) => void;
}) {
  const [items, setItems] = useState<BridgeView[]>([]);
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [kind, setKind] = useState<BridgeKind>('tripwire');
  const [filter, setFilter] = useState<BridgeKind | 'all'>('all');
  const [sourceId, setSourceId] = useState(sourceRecord?.id || '');
  const [heading, setHeading] = useState('');
  const [body, setBody] = useState('');
  const [reviewAt, setReviewAt] = useState(futureDate);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [result, setResult] = useState<BridgeStatus>('triggered');
  const [evidenceId, setEvidenceId] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const writable = useMemo(
    () =>
      records.filter(
        (record) =>
          record.workspaceId === workspace?.id &&
          record.approval === 'approved' &&
          record.publication === 'published' &&
          !!member &&
          canRead(record, member) &&
          canCreate(member, record.branchId, record.subspaceId)
      ),
    [records, workspace?.id, member]
  );
  useEffect(() => {
    if (sourceRecord) setSourceId(sourceRecord.id);
  }, [sourceRecord]);
  useEffect(() => {
    let active = true;
    if (demo) {
      try {
        const saved = JSON.parse(
          localStorage.getItem(demoKey(identityId)) || 'null'
        );
        if (Array.isArray(saved)) {
          setItems(saved);
          setLoading(false);
          return;
        }
      } catch {
        /* Build samples below. */
      }
      const source = records.find(
        (record) =>
          record.approval === 'approved' && record.publication === 'published'
      );
      if (source && workspace && active) {
        const base = {
          workspaceId: source.workspaceId,
          sourceRecordId: source.id,
          createdAt: source.createdAt,
          createdByName: 'Minutes demo',
          status: 'open' as const,
          evidenceRecordId: null,
          evidenceTitle: null,
          resolutionNote: '',
          resolvedAt: null,
          resolvedByName: null,
          sourceTitle: source.title,
          workspaceName: workspace.name,
          isAuthor: true,
          canResolve: true,
        };
        setItems([
          {
            ...base,
            id: `demo-tripwire-${source.id}`,
            kind: 'tripwire',
            heading: 'If the archive misses its first review, revisit the plan',
            body: 'Bring the delay to the next meeting and assign a new owner before more work is lost.',
            reviewAt: futureDate(),
          },
          {
            ...base,
            id: `demo-alternative-${source.id}`,
            kind: 'alternative',
            heading: 'Use a smaller volunteer-led archive first',
            body: 'The team chose the full catalogue for completeness. Revisit this lighter path if staffing falls short.',
            reviewAt: futureDate(),
          },
          {
            ...base,
            id: `demo-letter-${source.id}`,
            kind: 'letter',
            heading: 'A note to the next custodians of this decision',
            body: 'Remember why this record mattered to the people who created it. Keep its evidence linked when you revise the work.',
            reviewAt: today(),
          },
        ]);
      }
      setLoading(false);
      return () => {
        active = false;
      };
    }
    setLoading(true);
    const params = sourceRecord
      ? `?workspaceId=${encodeURIComponent(sourceRecord.workspaceId)}&sourceRecordId=${encodeURIComponent(sourceRecord.id)}`
      : '';
    request(`time-bridge${params}`)
      .then((data) => {
        if (active) setItems(data.artifacts || []);
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [demo, identityId, records, sourceRecord, workspace]);
  const todayKey = today();
  const visibleItems = items.filter(
    (item) =>
      (!sourceRecord || item.sourceRecordId === sourceRecord.id) &&
      (demo
        ? bridgeVisible(
            { ...item, createdById: item.isAuthor ? identityId : '' },
            identityId,
            todayKey,
            !!member && isHeadquarters(member)
          )
        : true)
  );
  const dueCount = visibleItems.filter(
    (item) =>
      item.kind !== 'letter' &&
      item.status === 'open' &&
      item.reviewAt <= todayKey
  ).length;
  const openLetters = visibleItems.filter(
    (item) => item.kind === 'letter' && item.reviewAt <= todayKey
  ).length;
  const priority = (item: BridgeView) =>
    item.kind !== 'letter' &&
    item.status === 'open' &&
    item.reviewAt <= todayKey
      ? 0
      : item.kind === 'letter' && item.reviewAt <= todayKey
        ? 1
        : item.status === 'open'
          ? 2
          : 3;
  const shown = visibleItems
    .filter((item) => filter === 'all' || item.kind === filter)
    .sort(
      (a, b) =>
        priority(a) - priority(b) ||
        a.reviewAt.localeCompare(b.reviewAt) ||
        a.id.localeCompare(b.id)
    );
  function keepDemo(next: BridgeView[]) {
    setItems(next);
    try {
      localStorage.setItem(demoKey(identityId), JSON.stringify(next));
    } catch {
      /* Stay in this tab. */
    }
  }
  async function create(event: FormEvent) {
    event.preventDefault();
    const source = writable.find(
      (record) => record.id === (sourceRecord?.id || sourceId)
    );
    if (!source || !workspace) return;
    setError('');
    setBusy(true);
    try {
      const input = parseBridge({ kind, heading, body, reviewAt }, new Date());
      if (demo) {
        const created: BridgeView = {
          id: crypto.randomUUID(),
          workspaceId: workspace.id,
          sourceRecordId: source.id,
          ...input,
          createdAt: new Date().toISOString(),
          createdByName: member?.name || 'Demo member',
          status: 'open',
          evidenceRecordId: null,
          evidenceTitle: null,
          resolutionNote: '',
          resolvedAt: null,
          resolvedByName: null,
          sourceTitle: source.title,
          workspaceName: workspace.name,
          isAuthor: true,
          canResolve: kind !== 'letter',
        };
        keepDemo([created, ...items]);
      } else {
        const data = await request('time-bridge', 'POST', {
          workspaceId: workspace.id,
          sourceRecordId: source.id,
          ...input,
        });
        setItems((all) => [data.artifact, ...all]);
      }
      setCreating(false);
      setFilter(kind);
      setHeading('');
      setBody('');
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Could not save the Time Bridge item.'
      );
    } finally {
      setBusy(false);
    }
  }
  async function settle(item: BridgeView) {
    setError('');
    setBusy(true);
    try {
      if (resolutionNote.trim().length < 12)
        throw new Error('Explain the result in at least 12 characters.');
      if (!evidenceId)
        throw new Error('Choose a later approved evidence record.');
      if (demo) {
        const evidence = records.find(
          (record) =>
            record.id === evidenceId && record.workspaceId === item.workspaceId
        );
        if (!evidence) throw new Error('Evidence is unavailable.');
        keepDemo(
          items.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  status: result,
                  evidenceRecordId: evidence.id,
                  evidenceTitle: evidence.title,
                  resolutionNote: resolutionNote.trim(),
                  resolvedAt: new Date().toISOString(),
                  resolvedByName: member?.name || 'Demo member',
                  canResolve: false,
                }
              : entry
          )
        );
      } else {
        const data = await request('time-bridge', 'PATCH', {
          workspaceId: item.workspaceId,
          id: item.id,
          result,
          evidenceRecordId: evidenceId,
          resolutionNote,
        });
        setItems((all) =>
          all.map((entry) => (entry.id === item.id ? data.artifact : entry))
        );
      }
      setResolvingId(null);
      setEvidenceId('');
      setResolutionNote('');
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Could not settle the item.'
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className={`mn-time-bridge ${sourceRecord ? 'mn-time-bridge-embedded' : ''}`}
    >
      <header className="mn-time-bridge-hero">
        <span className="mn-eyebrow">
          <FiClock /> TIME BRIDGE
        </span>
        <h2>
          {sourceRecord
            ? 'What should the future remember?'
            : 'Keep a decision alive across time.'}
        </h2>
        <p>
          Precommit to a signal, preserve an unchosen path, or leave a dated
          handoff. Every item stays connected to its approved source.
        </p>
        {(dueCount > 0 || openLetters > 0) && (
          <div
            className="mn-time-bridge-pulse"
            aria-label="Time Bridge attention"
          >
            {dueCount > 0 && (
              <span>
                {dueCount} {dueCount === 1 ? 'review' : 'reviews'} due
              </span>
            )}
            {openLetters > 0 && (
              <span>
                {openLetters} {openLetters === 1 ? 'letter' : 'letters'} open
              </span>
            )}
          </div>
        )}
      </header>
      {error && (
        <p className="mn-alert" role="alert">
          {error}
        </p>
      )}
      {!sourceRecord && (
        <div className="mn-time-bridge-intro">
          {kinds.map((entry) => {
            const Icon = icons[entry.id];
            return (
              <div key={entry.id}>
                <Icon />
                <strong>{entry.title}</strong>
                <p>{entry.description}</p>
              </div>
            );
          })}
        </div>
      )}
      {writable.length > 0 && !creating && (
        <button
          className="mn-button mn-primary"
          onClick={() => setCreating(true)}
        >
          <FiPlus /> Add to Time Bridge
        </button>
      )}
      {creating && (
        <form className="mn-panel mn-time-bridge-form" onSubmit={create}>
          <h3>Write this while the source is fresh</h3>
          <label>
            What are you preserving?
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value as BridgeKind)}
            >
              {kinds.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.title}
                </option>
              ))}
            </select>
          </label>
          {!sourceRecord && (
            <label>
              Approved source record
              <select
                required
                value={sourceId}
                onChange={(event) => setSourceId(event.target.value)}
              >
                <option value="">Choose a record</option>
                {writable.map((record) => (
                  <option key={record.id} value={record.id}>
                    {record.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {kind === 'tripwire'
              ? 'Observable signal'
              : kind === 'alternative'
                ? 'Path not taken'
                : 'Letter subject'}
            <input
              required
              maxLength={300}
              value={heading}
              onChange={(event) => setHeading(event.target.value)}
              placeholder={
                kind === 'tripwire'
                  ? 'If the archive is not catalogued by June…'
                  : kind === 'alternative'
                    ? 'A smaller volunteer-led archive'
                    : 'To the people caring for this record in five years'
              }
            />
          </label>
          <label>
            {kind === 'tripwire'
              ? 'What will you do if it happens?'
              : kind === 'alternative'
                ? 'Why was it not chosen, and what could change your mind?'
                : 'Message to future readers'}
            <textarea
              required
              maxLength={3000}
              rows={3}
              value={body}
              onChange={(event) => setBody(event.target.value)}
            />
          </label>
          <label>
            {kind === 'letter' ? 'Open on' : 'Review on'}
            <input
              type="date"
              required
              min={new Date(Date.now() + 86400000).toISOString().slice(0, 10)}
              value={reviewAt}
              onChange={(event) => setReviewAt(event.target.value)}
            />
          </label>
          <p className="mn-future-lock">
            The original words are locked when saved. Letters are hidden from
            other readers until their date; this is an app access rule, not
            encryption.
          </p>
          <div>
            <button className="mn-button mn-primary" disabled={busy}>
              Save Time Bridge item
            </button>{' '}
            <button
              type="button"
              className="mn-button mn-secondary"
              onClick={() => setCreating(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      <div className="mn-tabs" role="group" aria-label="Time Bridge types">
        {(['all', ...kinds.map((entry) => entry.id)] as const).map((choice) => (
          <button
            key={choice}
            className={filter === choice ? 'mn-active' : ''}
            aria-pressed={filter === choice}
            onClick={() => setFilter(choice)}
          >
            {choice === 'all'
              ? 'All'
              : kinds.find((entry) => entry.id === choice)?.title}
          </button>
        ))}
      </div>
      {loading && <p role="status">Loading Time Bridge…</p>}
      {!loading && !shown.length && (
        <div className="mn-panel mn-empty">
          <FiClock />
          <h3>Nothing here yet</h3>
          <p>
            Start with an approved record and one thing future readers should
            know.
          </p>
        </div>
      )}
      <div className="mn-time-bridge-list">
        {shown.map((item) => {
          const Icon = icons[item.kind];
          const due = item.status === 'open' && item.reviewAt <= today();
          const sourceHere = records.find(
            (record) =>
              record.id === item.sourceRecordId &&
              record.workspaceId === item.workspaceId
          );
          const canResolveHere =
            item.canResolve &&
            item.workspaceId === workspace?.id &&
            !!member &&
            !!sourceHere &&
            canCreate(member, sourceHere.branchId, sourceHere.subspaceId);
          const evidenceOptions = records.filter(
            (record) =>
              record.workspaceId === item.workspaceId &&
              record.id !== item.sourceRecordId &&
              record.approval === 'approved' &&
              record.publication === 'published' &&
              record.createdAt >= item.createdAt &&
              !!sourceHere &&
              !!workspace &&
              !!member &&
              canRead(record, member) &&
              (!canRead(sourceHere) || canRead(record)) &&
              workspace.members.every(
                (person) =>
                  !canRead(sourceHere, person) || canRead(record, person)
              )
          );
          return (
            <article
              key={item.id}
              className={`mn-panel mn-time-bridge-card ${due ? 'mn-time-bridge-due' : ''}`}
            >
              <div className="mn-time-bridge-meta">
                <span>
                  <Icon />{' '}
                  {kinds.find((entry) => entry.id === item.kind)?.title}
                </span>
                <strong>
                  {item.kind === 'letter'
                    ? item.reviewAt <= today()
                      ? 'OPEN LETTER'
                      : `OPENS ${item.reviewAt}`
                    : item.status !== 'open'
                      ? resultLabels[item.status]
                      : due
                        ? 'REVIEW DUE'
                        : `REVIEW ${item.reviewAt}`}
                </strong>
              </div>
              <h3>{item.heading}</h3>
              <p className="mn-time-bridge-body">{item.body}</p>
              <div className="mn-future-source">
                <button
                  onClick={() =>
                    onOpenRecord(item.workspaceId, item.sourceRecordId)
                  }
                >
                  Source: {item.sourceTitle} <FiArrowRight />
                </button>
                <small>
                  {item.workspaceName} · recorded by {item.createdByName} on{' '}
                  {new Date(item.createdAt).toLocaleDateString('en-GB')}
                </small>
              </div>
              {item.kind === 'letter' && item.reviewAt > today() && (
                <p className="mn-time-bridge-note">
                  Its writer and headquarters oversight can read this letter
                  until it opens. Future readers must still be allowed to read
                  the source record.
                </p>
              )}
              {item.status !== 'open' && (
                <div className="mn-time-bridge-result">
                  <strong>{resultLabels[item.status]}</strong>
                  <p>
                    {item.resolutionNote ||
                      'The evidence details are no longer in your audience.'}
                  </p>
                  {item.evidenceRecordId && item.evidenceTitle && (
                    <button
                      onClick={() =>
                        onOpenRecord(item.workspaceId, item.evidenceRecordId!)
                      }
                    >
                      Evidence: {item.evidenceTitle} <FiArrowRight />
                    </button>
                  )}
                  <small>
                    {item.resolvedByName} ·{' '}
                    {item.resolvedAt
                      ? new Date(item.resolvedAt).toLocaleDateString('en-GB')
                      : ''}
                  </small>
                </div>
              )}
              {item.status === 'open' &&
                item.kind !== 'letter' &&
                (canResolveHere ? (
                  resolvingId !== item.id ? (
                    <button
                      className="mn-button mn-secondary"
                      onClick={() => {
                        setResolvingId(item.id);
                        setResult(
                          item.kind === 'tripwire' ? 'triggered' : 'revisited'
                        );
                        setEvidenceId('');
                        setResolutionNote('');
                      }}
                    >
                      Record what happened
                    </button>
                  ) : (
                    <div className="mn-time-bridge-resolve">
                      <label>
                        Result
                        <select
                          value={result}
                          onChange={(event) =>
                            setResult(event.target.value as BridgeStatus)
                          }
                        >
                          {(item.kind === 'tripwire'
                            ? ['triggered', 'dismissed']
                            : ['revisited', 'retired']
                          ).map((value) => (
                            <option key={value} value={value}>
                              {resultLabels[value as BridgeStatus]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Later approved evidence
                        <select
                          value={evidenceId}
                          onChange={(event) =>
                            setEvidenceId(event.target.value)
                          }
                        >
                          <option value="">Choose evidence</option>
                          {evidenceOptions.map((record) => (
                            <option key={record.id} value={record.id}>
                              {record.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        What happened?
                        <textarea
                          rows={3}
                          maxLength={2000}
                          value={resolutionNote}
                          onChange={(event) =>
                            setResolutionNote(event.target.value)
                          }
                        />
                      </label>
                      <div>
                        <button
                          className="mn-button mn-primary"
                          disabled={busy}
                          onClick={() => settle(item)}
                        >
                          Settle with evidence
                        </button>{' '}
                        <button
                          className="mn-button mn-secondary"
                          onClick={() => setResolvingId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )
                ) : (
                  item.canResolve && (
                    <button
                      className="mn-button mn-secondary"
                      onClick={() =>
                        onOpenRecord(item.workspaceId, item.sourceRecordId)
                      }
                    >
                      Open source to settle
                    </button>
                  )
                ))}
            </article>
          );
        })}
      </div>
    </section>
  );
}
