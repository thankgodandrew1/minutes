import { useEffect, useMemo, useState } from 'react';
import { FiActivity, FiCheckSquare, FiFileText, FiLayers, FiSearch, FiUsers } from 'react-icons/fi';
import {
  ACTIVITY_FILTERS,
  activityFilterOf,
  canSeeEntry,
  derivedActivity,
  type ActivityEntry,
  type ActivityFilter,
} from '@/lib/minutes/activity';
import type { MinutesResolution } from '@/lib/minutes/resolutions';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';
import type { ViewContext } from './context';
import { request } from './shared';
import { AvatarFace } from './Avatar';

const icons = { records: FiFileText, people: FiUsers, votes: FiCheckSquare, workspace: FiLayers };
const dayLabel = (value: string) => {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};
const time = (value: string) => new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** Who approved, published, changed access or deleted what. Read-only, for administrators. */
export default function ActivityView({
  ctx,
  fullWorkspace,
  records,
  demoVotes,
}: {
  ctx: ViewContext;
  fullWorkspace: Workspace;
  records: MinutesRecord[];
  demoVotes: MinutesResolution[];
}) {
  const { workspace, member, demo, notify } = ctx;
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [query, setQuery] = useState('');
  const [loaded, setLoaded] = useState<ActivityEntry[]>([]);
  const [more, setMore] = useState<string | null>(null);
  const [loading, setLoading] = useState(!demo);
  useEffect(() => {
    if (demo) return;
    let active = true;
    setLoading(true);
    request(`activity?workspaceId=${encodeURIComponent(workspace.id)}&filter=${filter}`)
      .then((data) => {
        if (!active) return;
        setLoaded(data.entries || []);
        setMore(data.more || null);
      })
      .catch((e) => active && notify(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [demo, workspace.id, filter, notify]);
  const demoEntries = useMemo(
    () => (demo && member ? derivedActivity(fullWorkspace, records, demoVotes).filter((entry) => canSeeEntry(entry, member)) : []),
    [demo, member, fullWorkspace, records, demoVotes]
  );
  const entries = (demo ? demoEntries.filter((entry) => filter === 'all' || activityFilterOf(entry.action) === filter) : loaded).filter((entry) =>
    `${entry.actorName} ${entry.summary}`.toLowerCase().includes(query.trim().toLowerCase())
  );
  const days = Array.from(new Set(entries.map((entry) => dayLabel(entry.at))));
  async function loadOlder() {
    if (!more) return;
    try {
      const data = await request(`activity?workspaceId=${encodeURIComponent(workspace.id)}&filter=${filter}&before=${encodeURIComponent(more)}`);
      setLoaded((all) => [...all, ...(data.entries || [])]);
      setMore(data.more || null);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not load older activity.');
    }
  }
  return (
    <section className="mn-panel mn-activity">
      <div className="mn-activity-toolbar">
        <div className="mn-chip-row" aria-label="Show">
          {(Object.keys(ACTIVITY_FILTERS) as ActivityFilter[]).map((key) => (
            <button key={key} className={filter === key ? 'mn-selected' : ''} onClick={() => setFilter(key)}>
              {ACTIVITY_FILTERS[key]}
            </button>
          ))}
        </div>
        <label className="mn-search">
          <FiSearch />
          <input aria-label="Search activity" placeholder="Search names or records" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      <p className="mn-activity-note">
        {demo
          ? 'In the demo this log is read from record histories and votes. A real workspace also records access changes, invitations, sign-offs and deletions.'
          : 'Kept automatically and never edited. Headquarters sees the whole workspace; branch and subspace administrators see their own spaces.'}
      </p>
      {loading ? (
        <div className="mn-empty mn-loading">
          <span className="mn-loading-spinner" />
          <p>Loading activity…</p>
        </div>
      ) : entries.length ? (
        <>
          {days.map((day) => (
            <div key={day} className="mn-activity-day">
              <h3>{day}</h3>
              <ul>
                {entries
                  .filter((entry) => dayLabel(entry.at) === day)
                  .map((entry) => {
                    const Icon = icons[activityFilterOf(entry.action)];
                    return (
                      <li key={entry.id}>
                        <span className="mn-activity-avatar" aria-hidden="true">
                          <AvatarFace userId={entry.actorId} name={entry.actorName || 'Minutes'} />
                        </span>
                        <p>
                          <strong>{entry.actorName}</strong> {entry.summary}
                        </p>
                        <span className="mn-activity-kind" title={ACTIVITY_FILTERS[activityFilterOf(entry.action)]}>
                          <Icon />
                        </span>
                        <time dateTime={entry.at}>{time(entry.at)}</time>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
          {more && !demo && (
            <button className="mn-button mn-secondary mn-activity-more" onClick={loadOlder}>
              Load older activity
            </button>
          )}
        </>
      ) : (
        <div className="mn-empty">
          <FiActivity />
          <h3>No activity to show</h3>
          <p>Approvals, publishing, access changes and deletions appear here as they happen.</p>
        </div>
      )}
    </section>
  );
}
