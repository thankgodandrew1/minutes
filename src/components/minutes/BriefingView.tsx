import { useState } from 'react';
import { FiArrowRight, FiCheckCircle, FiClock, FiCompass, FiSearch } from 'react-icons/fi';
import { visibilityLabels } from '@/lib/minutes/states';
import { BRIEFING_WINDOWS, type BriefingData, type BriefingSource, type BriefingWindow } from '@/lib/minutes/briefing';
import { formatDate } from './shared';

type Tab = 'decisions' | 'actions';

function Source({ item, onOpen }: { item: BriefingSource; onOpen: (workspaceId: string, recordId: string) => void }) {
  return (
    <div className="mn-briefing-source">
      <span>{item.workspaceName} · {item.place} · {formatDate(item.recordDate, true)} · {visibilityLabels[item.visibility]}</span>
      <button type="button" onClick={() => onOpen(item.workspaceId, item.recordId)}>
        Open source: {item.recordTitle} <FiArrowRight />
      </button>
    </div>
  );
}

/** A personal, source-linked briefing assembled only from records the viewer can read. */
export default function BriefingView({
  data,
  query,
  onQueryChange,
  range,
  onRangeChange,
  loading,
  hasMore,
  hasMoreActions,
  loadingMore,
  onLoadMore,
  onOpenRecord,
}: {
  data: BriefingData;
  query: string;
  onQueryChange: (value: string) => void;
  range: BriefingWindow;
  onRangeChange: (value: BriefingWindow) => void;
  loading: boolean;
  hasMore: boolean;
  hasMoreActions: boolean;
  loadingMore: 'decisions' | 'actions' | null;
  onLoadMore: (section: 'decisions' | 'actions') => void;
  onOpenRecord: (workspaceId: string, recordId: string) => void;
}) {
  const [tab, setTab] = useState<Tab>('decisions');
  const today = new Date().toISOString().slice(0, 10);
  const rangeLabel = BRIEFING_WINDOWS.find((entry) => entry.id === range)?.label.toLowerCase() || '';
  return (
    <section className="mn-briefing">
      <div className="mn-briefing-intro">
        <span className="mn-eyebrow"><FiCompass /> YOUR KNOWLEDGE</span>
        <h2>Find the decision. See what followed.</h2>
        <p>Approved decisions and your open actions from every workspace you belong to. Every item leads back to its original record.</p>
      </div>
      <div className="mn-briefing-tabs" role="group" aria-label="Briefing sections">
        <button type="button" aria-pressed={tab === 'decisions'} className={tab === 'decisions' ? 'mn-active' : ''} onClick={() => setTab('decisions')}>
          <FiSearch /> Decisions <span>{data.decisions.length}</span>
        </button>
        <button type="button" aria-pressed={tab === 'actions'} className={tab === 'actions' ? 'mn-active' : ''} onClick={() => setTab('actions')}>
          <FiCheckCircle /> My next steps <span>{data.actions.length}</span>
        </button>
      </div>
      {tab === 'decisions' && (
        <div className="mn-briefing-filters">
          <label className="mn-briefing-search">
            <FiSearch aria-hidden="true" />
            <span className="mn-sr-only">Search approved decisions</span>
            <input value={query} onChange={(event) => onQueryChange(event.target.value.slice(0, 80))}
              placeholder="Search approved decisions across your spaces" maxLength={80} />
          </label>
          <label className="mn-briefing-range">
            <FiClock aria-hidden="true" />
            <span className="mn-sr-only">Show decisions from</span>
            <select value={range} onChange={(event) => onRangeChange(event.target.value as BriefingWindow)}>
              {BRIEFING_WINDOWS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </select>
          </label>
        </div>
      )}
      {loading && <p className="mn-briefing-feedback" role="status">Finding your records…</p>}
      {!loading && tab === 'decisions' && (
        data.decisions.length ? <div className="mn-briefing-list">
          {data.decisions.map((item) => <article className="mn-briefing-card" key={`${item.workspaceId}:${item.recordId}`}>
            <span className="mn-briefing-kicker">APPROVED DECISION</span>
            <p className="mn-briefing-decision">{item.text}</p>
            {item.correctionId && <button type="button" className="mn-briefing-correction"
              onClick={() => onOpenRecord(item.workspaceId, item.correctionId!)}>
              This decision has a published correction. Read the newer record <FiArrowRight />
            </button>}
            {item.actionTotal > 0 && <div className="mn-briefing-pulse">
              <div className="mn-briefing-pulse-label"><span>Follow-through</span><strong>{item.actionDone}/{item.actionTotal} actions complete</strong></div>
              <div className="mn-briefing-pulse-track" aria-label={`${item.actionDone} of ${item.actionTotal} actions complete`}>
                <span style={{ width: `${Math.round(item.actionDone / item.actionTotal * 100)}%` }} />
              </div>
              {item.actionOverdue > 0 && <small>{item.actionOverdue} overdue {item.actionOverdue === 1 ? 'action' : 'actions'}</small>}
            </div>}
            <Source item={item} onOpen={onOpenRecord} />
          </article>)}
        </div> : <div className="mn-empty"><FiSearch /><h3>No decisions found</h3>
          <p>{range !== 'all' ? `Nothing ${query ? 'matches' : 'was decided'} in the ${rangeLabel}.` : query ? 'Try a different search.' : 'Approved, published records with decisions will appear here.'}</p>
          {range !== 'all' && <button type="button" className="mn-button mn-secondary" onClick={() => onRangeChange('all')}>Look across all time</button>}
        </div>
      )}
      {!loading && tab === 'decisions' && hasMore &&
        <button type="button" className="mn-button mn-secondary mn-briefing-more" disabled={!!loadingMore}
          onClick={() => onLoadMore('decisions')}>{loadingMore === 'decisions' ? 'Loading…' : 'More decisions'}</button>}
      {!loading && tab === 'actions' && (
        data.actions.length ? <div className="mn-briefing-list">
          {data.actions.map((item) => <article className="mn-briefing-card" key={`${item.workspaceId}:${item.recordId}:${item.actionId}`}>
            <span className="mn-briefing-kicker">ASSIGNED TO YOU</span>
            <h3>{item.title}</h3>
            {item.dueDate && <p className={`mn-briefing-due ${item.dueDate < today ? 'mn-overdue' : ''}`}>
              {item.dueDate < today ? 'Overdue · ' : 'Due · '}{formatDate(item.dueDate, true)}
            </p>}
            <Source item={item} onOpen={onOpenRecord} />
          </article>)}
        </div> : <div className="mn-empty"><FiCheckCircle /><h3>All caught up</h3><p>Your open actions from approved, published records will appear here.</p></div>
      )}
      {!loading && tab === 'actions' && hasMoreActions &&
        <button type="button" className="mn-button mn-secondary mn-briefing-more" disabled={!!loadingMore}
          onClick={() => onLoadMore('actions')}>{loadingMore === 'actions' ? 'Loading…' : 'More actions'}</button>}
    </section>
  );
}
