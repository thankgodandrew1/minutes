import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { FiCornerDownLeft, FiSearch } from 'react-icons/fi';
import { canRead, membership } from '@/lib/minutes/permissions';
import { placeOf } from '@/lib/minutes/exportContent';
import { approvalLabels } from '@/lib/minutes/states';
import { fold, SEARCH_FIELD_LABELS, SEARCH_MAX_LENGTH, searchRecords, searchTerms, type SearchHit } from '@/lib/minutes/search';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';
import { Dialog, formatDate, request } from './shared';

/** Marks the searched words inside a snippet, ignoring accents and case. */
function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return <>{text}</>;
  const folded = Array.from(text).map(fold);
  const marks = new Array(folded.length).fill(false);
  const flat = folded.join('');
  // Map each position in the folded string back to the character it came from.
  const owner: number[] = [];
  folded.forEach((piece, index) => {
    for (let count = 0; count < piece.length; count += 1) owner.push(index);
  });
  for (const term of terms)
    for (let at = flat.indexOf(term); at >= 0; at = flat.indexOf(term, at + term.length))
      for (let index = at; index < at + term.length; index += 1) marks[owner[index]] = true;
  // An accent mark stays with the letter it sits on.
  folded.forEach((piece, index) => {
    if (!piece && index) marks[index] = marks[index - 1];
  });
  const chars = Array.from(text);
  const parts: ReactNode[] = [];
  let start = 0;
  for (let index = 1; index <= chars.length; index += 1)
    if (index === chars.length || marks[index] !== marks[start]) {
      const piece = chars.slice(start, index).join('');
      parts.push(marks[start] ? <mark key={start}>{piece}</mark> : <Fragment key={start}>{piece}</Fragment>);
      start = index;
    }
  return <>{parts}</>;
}

/** Search every record you can read, in every workspace you belong to. Ctrl/Cmd + K opens it. */
export default function SearchDialog({
  demo,
  identityId,
  workspaces,
  demoRecords,
  onOpenRecord,
  onClose,
}: {
  demo: boolean;
  identityId: string;
  workspaces: Workspace[];
  /** In the demo every record lives in the browser; signed in, the server searches. */
  demoRecords: MinutesRecord[];
  onOpenRecord: (workspaceId: string, recordId: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const terms = useMemo(() => searchTerms(query), [query]);
  const readable = useMemo(
    () =>
      demo
        ? demoRecords.filter((record) => {
            const space = workspaces.find((entry) => entry.id === record.workspaceId);
            const member = space && membership(space, identityId);
            return !!member && canRead(record, member);
          })
        : [],
    [demo, demoRecords, workspaces, identityId]
  );

  useEffect(() => {
    input.current?.focus();
  }, []);
  useEffect(() => {
    setActive(0);
    setError('');
    if (!terms.length) {
      setHits([]);
      setLoading(false);
      return;
    }
    if (demo) {
      setHits(searchRecords(readable, query));
      return;
    }
    let current = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      request(`search?q=${encodeURIComponent(query)}`)
        .then((data) => {
          if (current) setHits(data.hits || []);
        })
        .catch((reason) => {
          if (current) setError(reason instanceof Error ? reason.message : 'Search is unavailable right now.');
        })
        .finally(() => {
          if (current) setLoading(false);
        });
    }, 250);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
    // terms changes whenever the query's words do.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, readable, terms.join(' ')]);

  const open = (hit: SearchHit) => {
    onClose();
    onOpenRecord(hit.workspaceId, hit.recordId);
  };
  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, hits.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && hits[active]) {
      event.preventDefault();
      open(hits[active]);
    }
  };
  useEffect(() => {
    document.getElementById(`mn-search-hit-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const names = new Map(workspaces.map((space) => [space.id, space]));
  const order = Array.from(new Set(hits.map((hit) => hit.workspaceId)));
  let position = -1;
  return (
    <Dialog title="Search your records" eyebrow="EVERY WORKSPACE" onClose={onClose}>
      <div className="mn-global-search">
        <label className="mn-search-input">
          <FiSearch aria-hidden="true" />
          <span className="mn-sr-only">Search records</span>
          <input
            ref={input}
            value={query}
            maxLength={SEARCH_MAX_LENGTH}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={keys}
            placeholder="Titles, decisions, action items, people…"
            role="combobox"
            aria-expanded={hits.length > 0}
            aria-controls="mn-search-results"
            aria-activedescendant={hits.length ? `mn-search-hit-${active}` : undefined}
            autoComplete="off"
            enterKeyHint="search"
          />
        </label>
        <p className="mn-search-status" role="status">
          {error
            ? error
            : !terms.length
              ? 'Searches every record you can read, including drafts you are working on.'
              : loading
                ? 'Searching…'
                : hits.length
                  ? `${hits.length === 30 ? 'Top 30' : hits.length} ${hits.length === 1 ? 'record' : 'records'}`
                  : 'No records match every word. Try fewer words.'}
        </p>
        <div id="mn-search-results" role="listbox" aria-label="Search results" className="mn-search-results">
          {order.map((workspaceId) => {
            const space = names.get(workspaceId);
            return (
              <section key={workspaceId}>
                <h3>{space?.name || 'Workspace'}</h3>
                {hits
                  .filter((hit) => hit.workspaceId === workspaceId)
                  .map((hit) => {
                    position += 1;
                    const index = position;
                    const state = hit.approval !== 'approved' ? approvalLabels[hit.approval] : hit.publication !== 'published' ? 'Unpublished' : '';
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={index === active}
                        id={`mn-search-hit-${index}`}
                        key={hit.recordId}
                        className={`mn-search-hit ${index === active ? 'mn-active' : ''}`}
                        onMouseEnter={() => setActive(index)}
                        onClick={() => open(hit)}
                      >
                        <span className="mn-search-hit-top">
                          <strong>
                            <Highlight text={hit.title} terms={terms} />
                          </strong>
                          {state && <em>{state}</em>}
                        </span>
                        <small>
                          {formatDate(hit.date, true)}
                          {space ? ` · ${placeOf(hit, space)}` : ''} · {SEARCH_FIELD_LABELS[hit.field]}
                        </small>
                        {hit.snippet && hit.snippet !== hit.title && (
                          <span className="mn-search-snippet">
                            <Highlight text={hit.snippet} terms={terms} />
                          </span>
                        )}
                        {index === active && <FiCornerDownLeft className="mn-search-enter" aria-hidden="true" />}
                      </button>
                    );
                  })}
              </section>
            );
          })}
        </div>
      </div>
    </Dialog>
  );
}
