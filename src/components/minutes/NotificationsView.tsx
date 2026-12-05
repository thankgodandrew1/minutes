import { useCallback, useEffect, useState } from 'react';
import { FiActivity, FiArrowRight, FiBell, FiCheckCircle, FiCheckSquare, FiClock, FiRefreshCw, FiUsers } from 'react-icons/fi';
import { request } from './shared';

export interface VoteNotification {
  id: string;
  workspaceId: string;
  workspaceName: string;
  title: string;
  closesAt: string;
  own: boolean;
  represented: number;
}
export interface FutureNotification {
  id: string;
  workspaceId: string;
  workspaceName: string;
  sourceRecordId: string;
  question: string;
  reviewAt: string;
}

const HOUR = 3600000;
/** "Closes in 3 days", "Closes in 5 hours", "Closes in 20 min". */
function closesIn(closesAt: string, now: number) {
  const ms = new Date(closesAt).getTime() - now;
  if (ms <= 0) return 'Closing now';
  if (ms < HOUR) return `Closes in ${Math.max(1, Math.round(ms / 60000))} min`;
  if (ms < 24 * HOUR) return `Closes in ${Math.round(ms / HOUR)} ${Math.round(ms / HOUR) === 1 ? 'hour' : 'hours'}`;
  const days = Math.round(ms / (24 * HOUR));
  return `Closes in ${days} ${days === 1 ? 'day' : 'days'}`;
}
const moment = (value: string) =>
  new Date(value).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' });
const day = (value: string) =>
  new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
function overdueBy(reviewAt: string, now: number) {
  const days = Math.floor((now - new Date(`${reviewAt.slice(0, 10)}T12:00:00`).getTime()) / (24 * HOUR));
  return days <= 0 ? 'Due today' : `${days} ${days === 1 ? 'day' : 'days'} overdue`;
}

/** Everything across your workspaces that is waiting on you: votes to cast and future tests to review. */
export default function NotificationsView({
  demo,
  demoItems,
  onOpen,
  onOpenFuture,
}: {
  demo: boolean;
  demoItems: VoteNotification[];
  onOpen: (workspaceId: string) => void;
  onOpenFuture: (workspaceId: string, recordId: string) => void;
}) {
  const [items, setItems] = useState<VoteNotification[]>([]);
  const [futureTests, setFutureTests] = useState<FutureNotification[]>([]);
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState('');
  const [checkedAt, setCheckedAt] = useState(() => Date.now());
  const load = useCallback(() => {
    if (demo) {
      setCheckedAt(Date.now());
      return () => {};
    }
    let active = true;
    setLoading(true);
    setError('');
    request('notifications')
      .then((data) => {
        if (!active) return;
        setItems(data.notifications || []);
        setFutureTests(data.futureTests || []);
        setCheckedAt(Date.now());
      })
      .catch((failure) => active && setError(failure.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [demo]);
  useEffect(() => load(), [load]);
  const votes = [...(demo ? demoItems : items)].sort((a, b) => a.closesAt.localeCompare(b.closesAt));
  const proxies = votes.reduce((sum, item) => sum + item.represented, 0);
  const total = votes.length + futureTests.length;
  const updated = new Date(checkedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

  return (
    <>
      <section className="mn-notify-hero">
        <div>
          <span className="mn-eyebrow">
            <FiBell /> Notification centre
          </span>
          <h2>{total ? 'What needs you now.' : 'You’re all caught up.'}</h2>
          <p>
            Votes waiting for your ballot and future tests due for review, from every workspace you belong to. The bell at the top lights up
            when something new arrives.
          </p>
        </div>
        <dl>
          <div>
            <dt>Votes</dt>
            <dd>{votes.length}</dd>
          </div>
          <div>
            <dt>Proxy votes</dt>
            <dd>{proxies}</dd>
          </div>
          <div>
            <dt>Reviews due</dt>
            <dd>{futureTests.length}</dd>
          </div>
        </dl>
      </section>
      <div className="mn-notify-toolbar">
        <small>{loading ? 'Checking…' : `Updated ${updated}`}</small>
        <button className="mn-text-button" onClick={() => load()} disabled={loading}>
          <FiRefreshCw /> Refresh
        </button>
      </div>
      {error && (
        <p className="mn-notify-error" role="alert">
          {error}
        </p>
      )}
      {loading && !total ? (
        <div className="mn-empty mn-loading">
          <span className="mn-loading-spinner" />
          <p>Checking your workspaces…</p>
        </div>
      ) : !total && !error ? (
        <div className="mn-panel mn-empty mn-notify-empty">
          <FiCheckCircle />
          <h3>Nothing needs you right now</h3>
          <p>When a vote needs your ballot, or a future test reaches its review date, it appears here.</p>
        </div>
      ) : (
        <>
          {!!votes.length && (
            <section className="mn-notify-section" aria-labelledby="notify-votes">
              <h3 id="notify-votes">
                <FiCheckSquare /> Votes waiting for you <span className="mn-count">{votes.length}</span>
              </h3>
              <ul>
                {votes.map((item) => {
                  const soon = new Date(item.closesAt).getTime() - checkedAt < 24 * HOUR;
                  return (
                    <li key={item.id} className={`mn-panel mn-notify-card ${soon ? 'mn-notify-urgent' : ''}`}>
                      <span className="mn-notify-icon">
                        <FiCheckSquare />
                      </span>
                      <div>
                        <strong>{item.title}</strong>
                        <span className="mn-notify-meta">
                          <span className="mn-notify-chip">{item.workspaceName}</span>
                          <span className={`mn-notify-when ${soon ? 'mn-notify-soon' : ''}`}>
                            <FiClock /> {closesIn(item.closesAt, checkedAt)} · {moment(item.closesAt)}
                          </span>
                        </span>
                        <span className="mn-notify-detail">
                          {item.own && item.represented
                            ? `Your own vote, and ${item.represented} ${item.represented === 1 ? 'person has' : 'people have'} asked you to vote for them.`
                            : item.represented
                              ? `${item.represented} ${item.represented === 1 ? 'person has' : 'people have'} asked you to vote for them.`
                              : 'Your vote has not been cast yet.'}
                          {item.represented > 0 && <FiUsers />}
                        </span>
                      </div>
                      <button className="mn-button mn-primary" onClick={() => onOpen(item.workspaceId)}>
                        Vote <FiArrowRight />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {!!futureTests.length && (
            <section className="mn-notify-section" aria-labelledby="notify-future">
              <h3 id="notify-future">
                <FiActivity /> Future tests due for review <span className="mn-count">{futureTests.length}</span>
              </h3>
              <ul>
                {futureTests.map((item) => (
                  <li key={item.id} className="mn-panel mn-notify-card">
                    <span className="mn-notify-icon mn-notify-icon-future">
                      <FiActivity />
                    </span>
                    <div>
                      <strong>{item.question}</strong>
                      <span className="mn-notify-meta">
                        <span className="mn-notify-chip">{item.workspaceName}</span>
                        <span className="mn-notify-when mn-notify-soon">
                          <FiClock /> {overdueBy(item.reviewAt, checkedAt)} · review date {day(item.reviewAt)}
                        </span>
                      </span>
                      <span className="mn-notify-detail">Compare what happened with what was expected, using a later approved record.</span>
                    </div>
                    <button className="mn-button mn-secondary" onClick={() => onOpenFuture(item.workspaceId, item.sourceRecordId)}>
                      Review evidence <FiArrowRight />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
