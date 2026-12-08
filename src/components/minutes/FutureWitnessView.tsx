import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  FiActivity,
  FiArrowRight,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiPlus,
} from 'react-icons/fi';
import {
  brierScore,
  calibration,
  parseWitness,
  type FutureOutcome,
  type FutureWitness,
} from '@/lib/minutes/futureWitness';
import { canCreate, canRead } from '@/lib/minutes/permissions';
import type { Member, MinutesRecord, Workspace } from '@/lib/minutes/types';
import { request } from './shared';
import BlindChorus from './BlindChorus';

type WitnessView = Omit<
  FutureWitness,
  'createdById' | 'resolvedById' | 'probability'
> & {
  probability: number | null;
  workspaceName: string;
  sourceTitle: string;
  evidenceTitle: string | null;
  canResolve: boolean;
  score: number | null;
};
const today = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
const defaultReview = () =>
  new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10);
const demoKey = 'minutes-demo-future-witness-v1';
const label: Record<FutureOutcome, string> = {
  yes: 'Happened',
  no: 'Did not happen',
  indeterminate: 'Could not determine',
};

export default function FutureWitnessView({
  demo,
  identityId,
  workspace,
  member,
  records,
  sourceRecord,
  onOpenRecord,
  personalWorkspaceIds = [],
}: {
  demo: boolean;
  identityId: string;
  workspace?: Workspace;
  member?: Member;
  records: MinutesRecord[];
  sourceRecord?: MinutesRecord;
  onOpenRecord: (workspaceId: string, recordId: string) => void;
  /** Blind Chorus gathers several members' estimates, so personal spaces (one person) do not show it. */
  personalWorkspaceIds?: string[];
}) {
  const [items, setItems] = useState<WitnessView[]>([]);
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [sourceId, setSourceId] = useState(sourceRecord?.id || '');
  const [question, setQuestion] = useState('');
  const [probability, setProbability] = useState(70);
  const [reviewAt, setReviewAt] = useState(defaultReview);
  const [successCriteria, setSuccessCriteria] = useState('');
  const [reasoning, setReasoning] = useState('');
  const [alternative, setAlternative] = useState('');
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<FutureOutcome>('yes');
  const [evidenceId, setEvidenceId] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [tab, setTab] = useState<'open' | 'resolved'>('open');
  const writable = useMemo(
    () =>
      records.filter(
        (record) =>
          record.approval === 'approved' &&
          record.publication === 'published' &&
          record.workspaceId === workspace?.id &&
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
        const stored = JSON.parse(
          localStorage.getItem(`${demoKey}:${identityId}`) || 'null'
        ) as WitnessView[] | null;
        if (active && Array.isArray(stored)) {
          setItems(stored);
          setLoading(false);
          return;
        }
      } catch {
        /* Start with the sample. */
      }
      const source = records.find(
        (record) =>
          record.approval === 'approved' &&
          record.publication === 'published' &&
          record.decisions
      );
      if (source && workspace && active)
        setItems([
          {
            id: `demo-witness-${source.id}`,
            workspaceId: source.workspaceId,
            sourceRecordId: source.id,
            question: `Will the decision in “${source.title}” be completed within six months?`,
            probability: 70,
            reviewAt: defaultReview(),
            successCriteria:
              'A later approved record confirms that the decision was completed.',
            reasoning:
              'This is a sample forecast. Replace it with a specific, measurable expectation of your own.',
            alternative: '',
            createdByName: 'Minutes demo',
            createdAt: source.createdAt,
            status: 'open',
            outcome: null,
            evidenceRecordId: null,
            resolutionNote: '',
            resolvedByName: null,
            resolvedAt: null,
            sourceTitle: source.title,
            workspaceName: workspace.name,
            evidenceTitle: null,
            canResolve: true,
            score: null,
          },
        ]);
      setLoading(false);
      return () => {
        active = false;
      };
    }
    setLoading(true);
    const params = sourceRecord
      ? `?workspaceId=${encodeURIComponent(sourceRecord.workspaceId)}&sourceRecordId=${encodeURIComponent(sourceRecord.id)}`
      : '';
    request(`future-witnesses${params}`)
      .then((data) => {
        if (active) setItems(data.witnesses || []);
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
  const shown = items.filter(
    (item) =>
      (!sourceRecord || item.sourceRecordId === sourceRecord.id) &&
      (tab === 'open' ? item.status === 'open' : item.status !== 'open')
  );
  const scores = calibration(
    items.flatMap((item) =>
      item.probability === null
        ? []
        : [{ probability: item.probability, outcome: item.outcome }]
    )
  );
  function keepDemo(next: WitnessView[]) {
    setItems(next);
    try {
      localStorage.setItem(`${demoKey}:${identityId}`, JSON.stringify(next));
    } catch {
      /* Demo remains in this tab. */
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
      const input = parseWitness(
        {
          question,
          probability,
          reviewAt,
          successCriteria,
          reasoning,
          alternative,
        },
        new Date()
      );
      let created: WitnessView;
      if (demo) {
        created = {
          id: crypto.randomUUID(),
          workspaceId: workspace.id,
          sourceRecordId: source.id,
          ...input,
          createdByName: member?.name || 'Demo member',
          createdAt: new Date().toISOString(),
          status: 'open',
          outcome: null,
          evidenceRecordId: null,
          resolutionNote: '',
          resolvedByName: null,
          resolvedAt: null,
          workspaceName: workspace.name,
          sourceTitle: source.title,
          evidenceTitle: null,
          canResolve: true,
          score: null,
        };
        keepDemo([created, ...items]);
      } else {
        const data = await request('future-witnesses', 'POST', {
          workspaceId: workspace.id,
          sourceRecordId: source.id,
          ...input,
        });
        created = data.witness;
        setItems((all) => [created, ...all]);
      }
      setCreating(false);
      setTab('open');
      setQuestion('');
      setSuccessCriteria('');
      setReasoning('');
      setAlternative('');
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Could not create the future test.'
      );
    } finally {
      setBusy(false);
    }
  }
  async function resolve(item: WitnessView) {
    setError('');
    setBusy(true);
    try {
      const evidence = records.find(
        (record) =>
          record.id === evidenceId && record.workspaceId === item.workspaceId
      );
      if (outcome !== 'indeterminate' && !evidence)
        throw new Error('Choose a later approved record as evidence.');
      if (resolutionNote.trim().length < 12)
        throw new Error('Explain the outcome in at least 12 characters.');
      let saved: WitnessView;
      if (demo) {
        saved = {
          ...item,
          status: outcome === 'indeterminate' ? 'indeterminate' : 'resolved',
          outcome,
          evidenceRecordId: evidence?.id || null,
          evidenceTitle: evidence?.title || null,
          resolutionNote: resolutionNote.trim(),
          resolvedByName: member?.name || 'Demo member',
          resolvedAt: new Date().toISOString(),
          canResolve: false,
          score:
            item.probability === null
              ? null
              : brierScore(item.probability, outcome),
        };
        keepDemo(items.map((entry) => (entry.id === item.id ? saved : entry)));
      } else {
        const data = await request('future-witnesses', 'PATCH', {
          workspaceId: item.workspaceId,
          id: item.id,
          outcome,
          evidenceRecordId: evidence?.id || null,
          resolutionNote,
        });
        saved = data.witness;
        setItems((all) =>
          all.map((entry) => (entry.id === item.id ? saved : entry))
        );
      }
      setResolvingId(null);
      setTab('resolved');
      setEvidenceId('');
      setResolutionNote('');
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Could not resolve the future test.'
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className={`mn-future-witness ${sourceRecord ? 'mn-future-embedded' : ''}`}
    >
      <div className="mn-future-hero">
        <div>
          <span className="mn-eyebrow">
            <FiActivity /> FUTURE WITNESS
          </span>
          <h2>
            {sourceRecord
              ? 'What did we expect?'
              : 'Make the future answerable.'}
          </h2>
          <p>
            Lock a testable expectation to a real decision. When the review date
            arrives, attach a later approved record and compare what happened
            with what was expected.
          </p>
        </div>
        {!sourceRecord && (
          <div className="mn-future-score">
            <strong>
              {scores.meanBrier === null ? '—' : scores.meanBrier.toFixed(2)}
            </strong>
            <span>average Brier score</span>
            <small>
              {scores.count} resolved {scores.count === 1 ? 'test' : 'tests'} ·
              lower is better{scores.count < 5 ? ' · early sample' : ''}
            </small>
          </div>
        )}
      </div>
      {error && (
        <p className="mn-alert" role="alert">
          {error}
        </p>
      )}
      {writable.length > 0 && !creating && (
        <button
          className="mn-button mn-primary"
          onClick={() => setCreating(true)}
        >
          <FiPlus /> Add a future test
        </button>
      )}
      {creating && (
        <form className="mn-panel mn-future-form" onSubmit={create}>
          <h3>Write this before you know the outcome</h3>
          {!sourceRecord && (
            <label>
              Source record
              <select
                required
                value={sourceId}
                onChange={(event) => setSourceId(event.target.value)}
              >
                <option value="">Choose an approved record</option>
                {writable.map((record) => (
                  <option key={record.id} value={record.id}>
                    {record.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Yes-or-no question
            <input
              required
              maxLength={300}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Will the new archive be complete by June?"
            />
          </label>
          <label>
            What would count as yes?
            <textarea
              required
              maxLength={1200}
              rows={2}
              value={successCriteria}
              onChange={(event) => setSuccessCriteria(event.target.value)}
              placeholder="An approved follow-up record confirms all cataloguing is complete."
            />
          </label>
          <div className="mn-future-grid">
            <label>
              Chance of yes <strong>{probability}%</strong>
              <input
                type="range"
                min={1}
                max={99}
                value={probability}
                onChange={(event) => setProbability(Number(event.target.value))}
              />
            </label>
            <label>
              Review on
              <input
                type="date"
                required
                min={new Date(Date.now() + 86400000).toISOString().slice(0, 10)}
                value={reviewAt}
                onChange={(event) => setReviewAt(event.target.value)}
              />
            </label>
          </div>
          <label>
            Why do you expect this?
            <textarea
              maxLength={2000}
              rows={2}
              value={reasoning}
              onChange={(event) => setReasoning(event.target.value)}
            />
          </label>
          <label>
            What alternative could happen?
            <textarea
              maxLength={1200}
              rows={2}
              value={alternative}
              onChange={(event) => setAlternative(event.target.value)}
            />
          </label>
          <p className="mn-future-lock">
            The question, probability and reasoning become read-only when saved.
            A later result is added beside them.
          </p>
          <div>
            <button className="mn-button mn-primary" disabled={busy}>
              Lock future test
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
      <div className="mn-tabs" role="tablist" aria-label="Future tests">
        <button
          role="tab"
          aria-selected={tab === 'open'}
          className={tab === 'open' ? 'mn-active' : ''}
          onClick={() => setTab('open')}
        >
          Awaiting evidence ·{' '}
          {items.filter((item) => item.status === 'open').length}
        </button>
        <button
          role="tab"
          aria-selected={tab === 'resolved'}
          className={tab === 'resolved' ? 'mn-active' : ''}
          onClick={() => setTab('resolved')}
        >
          Looked back · {items.filter((item) => item.status !== 'open').length}
        </button>
      </div>
      {loading && <p>Loading future tests…</p>}
      {!loading && !shown.length && (
        <div className="mn-panel mn-empty">
          <FiClock />
          <h3>
            {tab === 'open'
              ? 'No open future tests'
              : 'No outcomes recorded yet'}
          </h3>
          <p>
            A future test begins with a precise question about an approved
            decision.
          </p>
        </div>
      )}
      <div className="mn-future-list">
        {shown.map((item) => {
          const due = item.status === 'open' && item.reviewAt <= today();
          const sourceHere = records.find(
            (record) =>
              record.id === item.sourceRecordId &&
              record.workspaceId === item.workspaceId
          );
          const canManage =
            item.canResolve &&
            !!member &&
            !!sourceHere &&
            canCreate(member, sourceHere.branchId, sourceHere.subspaceId);
          const canResolveHere =
            canManage && item.workspaceId === workspace?.id;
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
              className={`mn-panel mn-future-card ${due ? 'mn-future-due' : ''}`}
            >
              <div className="mn-future-card-top">
                <span>
                  <FiCalendar />{' '}
                  {due
                    ? 'REVIEW DUE'
                    : item.status === 'open'
                      ? `REVIEW ${item.reviewAt}`
                      : 'LOOKED BACK'}
                </span>
                <strong>
                  {item.status === 'open'
                    ? item.probability === null
                      ? 'Estimate hidden'
                      : `${item.probability}% chance`
                    : item.outcome
                      ? label[item.outcome]
                      : ''}
                </strong>
              </div>
              <h3>{item.question}</h3>
              <p className="mn-future-criteria">
                <strong>What counts:</strong> {item.successCriteria}
              </p>
              {item.probability === null ? (
                <p className="mn-future-lock">
                  The writer&apos;s estimate and reasoning reveal after review
                  or settlement. Add your own view in Blind Chorus first.
                </p>
              ) : (
                <div
                  className="mn-future-bar"
                  aria-label={`${item.probability}% estimated chance`}
                >
                  <span style={{ width: `${item.probability}%` }} />
                </div>
              )}
              {item.reasoning && (
                <details>
                  <summary>Why we thought so</summary>
                  <p>{item.reasoning}</p>
                </details>
              )}
              {item.alternative && (
                <details>
                  <summary>Alternative we considered</summary>
                  <p>{item.alternative}</p>
                </details>
              )}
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
              {!personalWorkspaceIds.includes(item.workspaceId) && <BlindChorus
                demo={demo}
                identityId={identityId}
                workspaceId={item.workspaceId}
                witnessId={item.id}
                reviewAt={item.reviewAt}
                status={item.status}
                outcome={item.outcome}
              />}
              {item.status !== 'open' && (
                <div className="mn-future-result">
                  <FiCheckCircle />
                  <div>
                    <strong>
                      {item.outcome ? label[item.outcome] : 'Resolved'}{' '}
                      {item.score !== null
                        ? `· Brier ${item.score.toFixed(2)}`
                        : ''}
                    </strong>
                    <p>{item.resolutionNote}</p>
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
                </div>
              )}
              {item.status === 'open' &&
                (canResolveHere ? (
                  <>
                    {resolvingId !== item.id ? (
                      <button
                        className="mn-button mn-secondary"
                        onClick={() => {
                          setResolvingId(item.id);
                          setEvidenceId('');
                          setResolutionNote('');
                        }}
                      >
                        Record what happened
                      </button>
                    ) : (
                      <div className="mn-future-resolve">
                        <label>
                          Outcome
                          <select
                            value={outcome}
                            onChange={(event) =>
                              setOutcome(event.target.value as FutureOutcome)
                            }
                          >
                            <option value="yes">Yes, it happened</option>
                            <option value="no">No, it did not</option>
                            <option value="indeterminate">
                              Cannot determine
                            </option>
                          </select>
                        </label>
                        {outcome !== 'indeterminate' && (
                          <label>
                            Later approved evidence record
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
                        )}
                        <label>
                          What actually happened?
                          <textarea
                            rows={3}
                            maxLength={2000}
                            value={resolutionNote}
                            onChange={(event) =>
                              setResolutionNote(event.target.value)
                            }
                          />
                        </label>
                        <button
                          className="mn-button mn-primary"
                          disabled={busy}
                          onClick={() => resolve(item)}
                        >
                          Add outcome
                        </button>{' '}
                        <button
                          className="mn-button mn-secondary"
                          onClick={() => setResolvingId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </>
                ) : item.canResolve && (!demo || canManage) ? (
                  <button
                    className="mn-button mn-secondary"
                    onClick={() =>
                      onOpenRecord(item.workspaceId, item.sourceRecordId)
                    }
                  >
                    Open source to resolve
                  </button>
                ) : null)}
            </article>
          );
        })}
      </div>
    </section>
  );
}
