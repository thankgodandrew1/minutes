import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  FiArrowLeft,
  FiArrowRight,
  FiCheck,
  FiHelpCircle,
  FiMessageCircle,
  FiSend,
  FiX,
} from 'react-icons/fi';
import styles from '@/styles/supportLauncher.module.css';

type CasePreview = {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
  unreadCount: number;
};

export default function SupportLauncher({
  workspaceId,
  workspaceName,
}: {
  workspaceId?: string;
  workspaceName?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'home' | 'new' | 'sent'>('home');
  const [rows, setRows] = useState<CasePreview[]>([]);
  const [unreadCases, setUnreadCases] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState('bug');
  const [aboutWorkspace, setAboutWorkspace] = useState(true);
  const [sentId, setSentId] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node))
        setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  useEffect(() => {
    if (view !== 'home') return;
    let active = true;
    let inFlight = false;
    const load = () => {
      if (inFlight) return;
      inFlight = true;
      if (open) setLoading(true);
      fetch('/api/support/cases?page=1', {
        credentials: 'same-origin',
        cache: 'no-store',
      })
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok)
            throw new Error(data.error || 'Could not load requests.');
          if (active) {
            setRows((data.rows || []).slice(0, 3));
            setUnreadCases(data.unreadCases || 0);
            setError('');
          }
        })
        .catch((cause) => {
          if (active)
            setError(
              cause instanceof Error
                ? cause.message
                : 'Could not load requests.'
            );
        })
        .finally(() => {
          inFlight = false;
          if (active) setLoading(false);
        });
    };
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 15000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [open, view]);

  async function send(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/support/cases', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          message,
          category,
          workspaceId: aboutWorkspace ? workspaceId || null : null,
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || 'Could not send your request.');
      setSentId(data.id);
      setTitle('');
      setMessage('');
      setView('sent');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not send your request.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.root} ref={root}>
      {open && (
        <section className={styles.panel} aria-label="Minutes support">
          <header className={styles.header}>
            <span>
              <FiHelpCircle /> Minutes support
            </span>
            <button
              type="button"
              aria-label="Close support"
              onClick={() => setOpen(false)}
            >
              <FiX />
            </button>
          </header>
          {view === 'home' && (
            <div className={styles.body}>
              <h2>How can we help?</h2>
              <p>Send a request and follow the conversation here.</p>
              <button
                type="button"
                className={styles.primary}
                onClick={() => {
                  setError('');
                  setView('new');
                }}
              >
                <FiMessageCircle /> New request <FiArrowRight />
              </button>
              <div className={styles.recent}>
                <strong>Recent requests</strong>
                {loading ? (
                  <p>Loading…</p>
                ) : rows.length ? (
                  rows.map((row) => (
                    <Link
                      key={row.id}
                      href={`/support?case=${encodeURIComponent(row.id)}`}
                    >
                      <span>
                        {row.title}
                        <small>
                          {row.unreadCount > 0
                            ? 'New reply'
                            : row.status.replace(/_/g, ' ')}
                        </small>
                      </span>
                      <FiArrowRight />
                    </Link>
                  ))
                ) : (
                  <p>No requests yet.</p>
                )}
              </div>
              <Link href="/support" className={styles.fullLink}>
                View all requests <FiArrowRight />
              </Link>
            </div>
          )}
          {view === 'new' && (
            <form className={styles.body} onSubmit={send}>
              <button
                type="button"
                className={styles.back}
                onClick={() => setView('home')}
              >
                <FiArrowLeft /> Back
              </button>
              <h2>Tell us what happened</h2>
              <label>
                Topic
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option value="bug">Something is not working</option>
                  <option value="account">Account</option>
                  <option value="billing">Billing</option>
                  <option value="idea">Idea</option>
                  <option value="other">Something else</option>
                </select>
              </label>
              {workspaceId && (
                <label className={styles.workspace}>
                  <input
                    type="checkbox"
                    checked={aboutWorkspace}
                    onChange={(event) =>
                      setAboutWorkspace(event.target.checked)
                    }
                  />{' '}
                  About {workspaceName || 'this workspace'}
                </label>
              )}
              <label>
                Short title
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={160}
                  required
                  placeholder="What do you need help with?"
                />
              </label>
              <label>
                What happened?
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  maxLength={2000}
                  rows={5}
                  required
                  placeholder="What happened, and what did you expect?"
                />
              </label>
              <small>
                Do not include passwords or private record contents.
              </small>
              <button className={styles.primary} disabled={busy}>
                <FiSend /> {busy ? 'Sending…' : 'Send request'}
              </button>
            </form>
          )}
          {view === 'sent' && (
            <div className={styles.body}>
              <span className={styles.success}>
                <FiCheck />
              </span>
              <h2>Request sent</h2>
              <p>
                You can follow the conversation and reply whenever you need to.
              </p>
              <Link
                href={`/support?case=${encodeURIComponent(sentId)}`}
                className={styles.primary}
              >
                Open your request <FiArrowRight />
              </Link>
              <button
                type="button"
                className={styles.back}
                onClick={() => setView('home')}
              >
                Back to support
              </button>
            </div>
          )}
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </section>
      )}
      <button
        type="button"
        className={styles.launcher}
        aria-expanded={open}
        aria-label={
          open
            ? 'Close support'
            : unreadCases
              ? `Open support, ${unreadCases} requests with new replies`
              : 'Open support'
        }
        onClick={() => {
          setOpen(!open);
          if (!open) setView('home');
        }}
      >
        {open ? <FiX /> : <FiMessageCircle />}
        <span>{open ? 'Close' : 'Help'}</span>
        {!open && unreadCases > 0 && (
          <span className={styles.unread}>
            {unreadCases > 9 ? '9+' : unreadCases}
          </span>
        )}
      </button>
    </div>
  );
}
