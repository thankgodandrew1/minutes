import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  FiArrowLeft,
  FiArrowRight,
  FiHelpCircle,
  FiMessageCircle,
  FiPlus,
  FiSend,
} from 'react-icons/fi';
import { getSession } from '@/lib/auth/server';
import styles from '@/styles/support.module.css';

type CaseSummary = {
  id: string;
  title: string;
  category: string;
  workspaceId: string | null;
  status: 'open' | 'waiting' | 'resolved';
  unreadCount: number;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
};
type CaseDetail = CaseSummary & {
  messages: { at: string; authorType: 'customer' | 'operator'; text: string }[];
};
type WorkspaceOption = { id: string; name: string };
type Props = { user: { name: string } };

async function request(path: string, method = 'GET', body?: object) {
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

const date = (value: string) => new Date(value).toLocaleString();
const label = (value: string) => value.replace(/_/g, ' ');

export default function SupportPage({ user }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<'requests' | 'new'>('requests');
  const [rows, setRows] = useState<CaseSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [unreadCases, setUnreadCases] = useState(0);
  const [page, setPage] = useState(1);
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>([]);
  const [selected, setSelected] = useState<CaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [category, setCategory] = useState('bug');
  const [workspaceId, setWorkspaceId] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await request(`/api/support/cases?page=${page}`);
      setRows(result.rows || []);
      setTotal(result.total || 0);
      setUnreadCases(result.unreadCases || 0);
      setError('');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to load requests.'
      );
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    request('/api/minutes/workspaces')
      .then((result) => setWorkspaces(result.workspaces || []))
      .catch(() => setWorkspaces([]));
  }, []);
  useEffect(() => {
    if (!router.isReady || typeof router.query.case !== 'string') return;
    request(`/api/support/cases?id=${encodeURIComponent(router.query.case)}`)
      .then(async (result) => {
        setSelected(result.case);
        setTab('requests');
        if (result.case.unreadCount) {
          const read = await request('/api/support/cases', 'PATCH', {
            action: 'read',
            id: result.case.id,
          }).catch(() => null);
          if (read) {
            setRows((current) =>
              current.map((row) =>
                row.id === result.case.id ? { ...row, unreadCount: 0 } : row
              )
            );
            setUnreadCases((current) => Math.max(0, current - 1));
          }
        }
      })
      .catch(() => setError('That request could not be opened.'));
  }, [router.isReady, router.query.case]);

  async function openCase(id: string) {
    setError('');
    try {
      const result = await request(
        `/api/support/cases?id=${encodeURIComponent(id)}`
      );
      setSelected(result.case);
      setTab('requests');
      if (result.case.unreadCount) {
        const read = await request('/api/support/cases', 'PATCH', {
          action: 'read',
          id,
        }).catch(() => null);
        if (read) {
          setRows((current) =>
            current.map((row) =>
              row.id === id ? { ...row, unreadCount: 0 } : row
            )
          );
          setUnreadCases((current) => Math.max(0, current - 1));
        }
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to open request.'
      );
    }
  }

  async function createCase(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await request('/api/support/cases', 'POST', {
        title,
        category,
        workspaceId: workspaceId || null,
        message,
      });
      setTitle('');
      setMessage('');
      setWorkspaceId('');
      setNotice('Your request was sent to the Minutes support team.');
      setTab('requests');
      setPage(1);
      await load();
      await openCase(result.id);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to send request.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function sendReply(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await request('/api/support/cases', 'PATCH', {
        id: selected.id,
        message: reply,
      });
      setReply('');
      setNotice('Your reply was sent.');
      await openCase(selected.id);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to send reply.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.page}>
      <Head>
        <title>Contact support · Minutes</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>
          <span className={styles.mark}>
            <FiHelpCircle />
          </span>{' '}
          minutes<span className={styles.dot}>.</span>
          <small>Support</small>
        </Link>
        <Link href="/" className={styles.back}>
          <FiArrowLeft /> Back to Minutes
        </Link>
      </header>
      <main className={styles.main}>
        <div className={styles.intro}>
          <span className={styles.eyebrow}>WE ARE HERE TO HELP</span>
          <h1>How can we help, {user.name.split(' ')[0]}?</h1>
          <p>
            Tell us what happened, and keep the conversation in one place. Your
            account is linked automatically, so you never need to find an
            account ID.
          </p>
        </div>
        {notice && (
          <div className={styles.notice} role="status">
            {notice}
          </div>
        )}
        {error && (
          <div className={styles.error} role="alert">
            {error}
          </div>
        )}
        <div className={styles.tabs}>
          <button
            className={tab === 'requests' ? styles.active : ''}
            onClick={() => setTab('requests')}
          >
            <FiMessageCircle /> Your requests <span>{total}</span>
            {unreadCases > 0 && (
              <em className={styles.unreadSummary}>{unreadCases} new</em>
            )}
          </button>
          <button
            className={tab === 'new' ? styles.active : ''}
            onClick={() => {
              setTab('new');
              setSelected(null);
            }}
          >
            <FiPlus /> New request
          </button>
        </div>
        {tab === 'new' ? (
          <form className={styles.form} onSubmit={createCase}>
            <h2>Tell us what is going on</h2>
            <p>
              We will attach your signed-in account to this request. Choose a
              workspace only if the issue concerns one.
            </p>
            <div className={styles.twoColumns}>
              <label>
                Topic
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option value="bug">Something is not working</option>
                  <option value="account">Account or sign-in</option>
                  <option value="billing">Billing</option>
                  <option value="idea">Idea or suggestion</option>
                  <option value="other">Something else</option>
                </select>
              </label>
              <label>
                Workspace, if relevant
                <select
                  value={workspaceId}
                  onChange={(event) => setWorkspaceId(event.target.value)}
                >
                  <option value="">My account in general</option>
                  {workspaces.map((workspace) => (
                    <option key={workspace.id} value={workspace.id}>
                      {workspace.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Short title
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={160}
                placeholder="What do you need help with?"
                required
              />
            </label>
            <label>
              What happened?
              <textarea
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                maxLength={2000}
                rows={7}
                placeholder="Include what you tried and what you expected to happen."
                required
              />
            </label>
            <p className={styles.hint}>
              Please do not include passwords, authenticator codes or private
              record contents.
            </p>
            <button className={styles.primary} disabled={busy}>
              <FiSend /> Send request
            </button>
          </form>
        ) : (
          <div className={styles.layout}>
            <div className={styles.list}>
              <div className={styles.listHead}>
                <h2>Your requests</h2>
                <button onClick={load} disabled={loading}>
                  Refresh
                </button>
              </div>
              {loading && <p className={styles.empty}>Loading requests…</p>}
              {!loading && !rows.length && (
                <div className={styles.empty}>
                  <FiMessageCircle />
                  <h3>No requests yet</h3>
                  <p>
                    If something is not working, send us a request and we will
                    track it here.
                  </p>
                  <button
                    className={styles.primary}
                    onClick={() => setTab('new')}
                  >
                    New request
                  </button>
                </div>
              )}
              {rows.map((row) => (
                <button
                  key={row.id}
                  className={`${styles.caseRow} ${selected?.id === row.id ? styles.selected : ''}`}
                  onClick={() => openCase(row.id)}
                >
                  <span className={styles.caseTop}>
                    <strong>{row.title}</strong>
                    {row.unreadCount > 0 && (
                      <span className={styles.newReply}>New reply</span>
                    )}
                    <span className={`${styles.status} ${styles[row.status]}`}>
                      {label(row.status)}
                    </span>
                  </span>
                  <span className={styles.caseMeta}>
                    {label(row.category)} · Updated {date(row.updatedAt)}
                  </span>
                </button>
              ))}
              {total > 20 && (
                <div className={styles.pager}>
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Previous
                  </button>
                  <span>
                    Page {page} of {Math.ceil(total / 20)}
                  </span>
                  <button
                    disabled={page * 20 >= total}
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
            <section className={styles.detail}>
              {!selected ? (
                <div className={styles.emptyDetail}>
                  <FiArrowRight />
                  <h2>Choose a request</h2>
                  <p>
                    Open one of your requests to read the conversation or send
                    an update.
                  </p>
                </div>
              ) : (
                <>
                  <div className={styles.detailHead}>
                    <span className={styles.eyebrow}>
                      {label(selected.category)} · {selected.status}
                    </span>
                    <h2>{selected.title}</h2>
                    <p>
                      Opened {date(selected.createdAt)}
                      {selected.workspaceId
                        ? ` · ${workspaces.find((item) => item.id === selected.workspaceId)?.name || 'Workspace'}`
                        : ''}
                    </p>
                  </div>
                  {selected.status === 'resolved' && (
                    <div className={styles.resolvedNotice}>
                      Resolved
                      {selected.resolvedAt
                        ? ` on ${date(selected.resolvedAt)}`
                        : ''}
                      . If the issue is still there, reply below and the case
                      will reopen.
                    </div>
                  )}
                  {selected.status === 'waiting' && (
                    <div className={styles.waitingNotice}>
                      Support is waiting for your reply. Respond below when you
                      are ready.
                    </div>
                  )}
                  <div className={styles.messages}>
                    {selected.messages.length ? (
                      selected.messages.map((item, index) => (
                        <article
                          key={`${item.at}-${index}`}
                          className={
                            item.authorType === 'customer'
                              ? styles.ownMessage
                              : styles.staffMessage
                          }
                        >
                          <span>
                            {item.authorType === 'customer'
                              ? 'You'
                              : 'Minutes support'}{' '}
                            · {date(item.at)}
                          </span>
                          <p>{item.text}</p>
                        </article>
                      ))
                    ) : (
                      <p className={styles.hint}>
                        Support linked this request to your account. Send a
                        message to begin the conversation.
                      </p>
                    )}
                  </div>
                  <form className={styles.reply} onSubmit={sendReply}>
                    <label>
                      {selected.status === 'resolved'
                        ? 'Still need help? Reopen this request'
                        : 'Reply to support'}
                      <textarea
                        value={reply}
                        onChange={(event) => setReply(event.target.value)}
                        maxLength={2000}
                        rows={4}
                        placeholder="Add an update or answer a question."
                        required
                      />
                    </label>
                    <button className={styles.primary} disabled={busy}>
                      <FiSend />{' '}
                      {selected.status === 'resolved'
                        ? 'Reopen request'
                        : 'Send reply'}
                    </button>
                  </form>
                </>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

export const getServerSideProps: GetServerSideProps<Props> = async ({
  req,
  res,
}) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const session = await getSession(req, res);
  if (!session?.user?.sub)
    return {
      redirect: { destination: '/login?returnTo=%2Fsupport', permanent: false },
    };
  return { props: { user: { name: String(session.user.name || 'there') } } };
};
