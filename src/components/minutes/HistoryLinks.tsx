import { useCallback, useEffect, useState } from 'react';
import { FiArrowRight, FiLink, FiTrash2 } from 'react-icons/fi';
import { request } from './shared';

type Candidate = { kind: 'record' | 'action' | 'goal' | 'media'; id: string; recordId: string | null; workspaceId: string; workspaceName: string; title: string };
type Link = { id: string; fromWorkspaceId: string; fromRecordId: string; fromTitle: string; targetWorkspaceId: string; targetWorkspaceName: string;
  targetKind: Candidate['kind']; targetId: string; targetRecordId: string | null; targetTitle: string; relation: string; note: string;
  creatorName: string; createdAt: string; direction: 'in' | 'out'; canDelete: boolean };
const relations = { implements: 'Implements', evidences: 'Shows evidence for', continues: 'Continues', related: 'Related to' } as const;
export default function HistoryLinks({ workspaceId, recordId, canLink, onOpenRecord, onOpenGoal }: {
  workspaceId: string; recordId: string; canLink: boolean;
  onOpenRecord: (workspaceId: string, recordId: string) => void;
  onOpenGoal: (workspaceId: string) => void;
}) {
  const [links, setLinks] = useState<Link[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Candidate | null>(null);
  const [relation, setRelation] = useState<keyof typeof relations>('related');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (q = '') => {
    const params = new URLSearchParams({ workspaceId, recordId, q });
    const data = await request(`links?${params}`);
    setLinks(data.links || []);
    setCandidates(data.candidates || []);
  }, [workspaceId, recordId]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ workspaceId, recordId, q: query });
      request(`links?${params}`).then((data) => { if (active) { setLinks(data.links || []); setCandidates(data.candidates || []); } })
        .catch((failure) => { if (active) setError(failure.message); });
    }, query ? 250 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [workspaceId, recordId, query]);
  async function add() {
    if (!selected) return;
    setBusy(true); setError('');
    try {
      await request('links', 'POST', { workspaceId, recordId, targetWorkspaceId: selected.workspaceId,
        targetKind: selected.kind, targetId: selected.id, targetRecordId: selected.recordId, relation, note });
      setSelected(null); setQuery(''); setNote(''); await load();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not add link.'); }
    finally { setBusy(false); }
  }
  async function remove(link: Link) {
    setBusy(true); setError('');
    try { await request('links', 'DELETE', { workspaceId, recordId, id: link.id }); await load(query); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not remove link.'); }
    finally { setBusy(false); }
  }
  return <section className="mn-detail-section mn-history-links" aria-label="History map">
    <h3><FiLink /> History map</h3>
    <p>People connect this record to the actions, goals, later records and media that tell what happened next. Each link names its maker and reason.</p>
    {error && <p role="alert" className="mn-alert">{error}</p>}
    {links.length === 0 && <p>No links have been added yet.</p>}
    {links.map((link) => <article key={link.id} className="mn-history-link">
      <FiArrowRight /><div><strong>{link.direction === 'in' ? `${link.fromTitle} → this record` : `${relations[link.relation as keyof typeof relations] || link.relation}: ${link.targetTitle}`}</strong>
        <small>{link.direction === 'in' ? 'Earlier record' : `${link.targetKind} · ${link.targetWorkspaceName}`} · linked by {link.creatorName}</small>
        {link.note && <p>{link.note}</p>}
      </div>
      <button className="mn-button mn-secondary" onClick={() => link.direction === 'in' ? onOpenRecord(link.fromWorkspaceId, link.fromRecordId)
        : link.targetKind === 'goal' ? onOpenGoal(link.targetWorkspaceId) : onOpenRecord(link.targetWorkspaceId, link.targetRecordId || link.targetId)}>Open</button>
      {canLink && link.canDelete && link.direction === 'out' && <button className="mn-icon-button" aria-label="Remove link" disabled={busy} onClick={() => remove(link)}><FiTrash2 /></button>}
    </article>)}
    {canLink && <div className="mn-history-add">
      <strong>Add a reviewed connection</strong>
      <label>Find a record, action, goal or memory<input value={query} onChange={(event) => { setQuery(event.target.value); setSelected(null); }} placeholder="Search by title or caption" /></label>
      {query.length >= 2 && !selected && <div className="mn-history-candidates">{candidates.map((candidate) => <button key={`${candidate.kind}:${candidate.workspaceId}:${candidate.id}`} onClick={() => setSelected(candidate)}>
        <span>{candidate.title}</span><small>{candidate.kind} · {candidate.workspaceName}</small>
      </button>)}{!candidates.length && <small>No visible matches.</small>}</div>}
      {selected && <div className="mn-history-link-form">
        <p>Link to <strong>{selected.title}</strong> in {selected.workspaceName}</p>
        <label>Relationship<select value={relation} onChange={(event) => setRelation(event.target.value as keyof typeof relations)}>
          {Object.entries(relations).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
        </select></label>
        <label>Why these belong together<textarea maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} rows={2} /></label>
        <button className="mn-button mn-primary" disabled={busy} onClick={add}>Add link</button>
      </div>}
    </div>}
  </section>;
}
