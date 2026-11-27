import { useEffect, useState } from 'react';
import { FiActivity, FiBell, FiCheckSquare } from 'react-icons/fi';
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
  useEffect(() => {
    if (demo) return;
    let active = true;
    setLoading(true);
    request('notifications')
      .then((data) => {
        if (active) {
          setItems(data.notifications || []);
          setFutureTests(data.futureTests || []);
        }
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
  }, [demo]);
  const shown = demo ? demoItems : items;
  return (
    <section className="mn-panel mn-notifications-view">
      <span className="mn-eyebrow">
        <FiBell /> Notification centre
      </span>
      <h2>What needs you now</h2>
      <p>
        Votes and due future tests appear across your workspaces. This list
        updates when you return to it.
      </p>
      {loading && <p>Loading notifications…</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && !shown.length && !futureTests.length && (
        <p>Nothing needs your attention right now.</p>
      )}
      {shown.map((item) => (
        <article key={item.id} className="mn-notification-item">
          <FiCheckSquare />
          <div>
            <strong>{item.title}</strong>
            <small>
              {item.workspaceName} · Closes{' '}
              {new Date(item.closesAt).toLocaleString('en-GB')}
              {item.represented
                ? ` · ${item.represented} proxy ${item.represented === 1 ? 'vote' : 'votes'}`
                : ''}
            </small>
          </div>
          <button
            className="mn-button mn-secondary"
            onClick={() => onOpen(item.workspaceId)}
          >
            Open votes
          </button>
        </article>
      ))}
      {futureTests.map((item) => (
        <article key={item.id} className="mn-notification-item">
          <FiActivity />
          <div>
            <strong>{item.question}</strong>
            <small>
              {item.workspaceName} · Review was due {item.reviewAt}
            </small>
          </div>
          <button
            className="mn-button mn-secondary"
            onClick={() => onOpenFuture(item.workspaceId, item.sourceRecordId)}
          >
            Review evidence
          </button>
        </article>
      ))}
    </section>
  );
}
