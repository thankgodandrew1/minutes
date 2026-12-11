import type { GetServerSideProps } from 'next';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FiArrowLeft, FiHelpCircle, FiSend } from 'react-icons/fi';
import styles from '@/styles/support.module.css';

type GuestCase = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  messages: { at: string; authorType: string; text: string }[];
};
async function request(method: string, body?: object, token?: string) {
  const url = token
    ? `/api/support/guest?token=${encodeURIComponent(token)}`
    : '/api/support/guest';
  const response = await fetch(url, {
    method,
    cache: 'no-store',
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Support is unavailable.');
  return result;
}

export default function GuestSupport() {
  const router = useRouter();
  const verify =
    typeof router.query.verify === 'string' ? router.query.verify : '';
  const token =
    typeof router.query.token === 'string' ? router.query.token : '';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [row, setRow] = useState<GuestCase | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState('account');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState('');
  const load = useCallback(async () => {
    if (!token) return;
    try {
      setRow((await request('GET', undefined, token)).case);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to open case.');
    }
  }, [token]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (!token) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 7000);
    return () => window.clearInterval(timer);
  }, [token, load]);
  useEffect(() => {
    if (!verify) return;
    let active = true;
    setBusy(true);
    request('POST', { action: 'verify', token: verify })
      .then((result) => {
        if (active) router.replace(result.url);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : 'Verification failed.'
          );
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [verify, router]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await request('POST', {
        action: 'request',
        name,
        email,
        category,
        title,
        message,
      });
      setSent(true);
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
    setBusy(true);
    setError('');
    try {
      await request('PATCH', { token, message: reply });
      setReply('');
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
        <title>Support access · Minutes</title>
        <meta name="robots" content="noindex,nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>
          <span className={styles.mark}>
            <FiHelpCircle />
          </span>{' '}
          minutes<span className={styles.dot}>.</span>
          <small>Support</small>
        </Link>
        <Link href="/login" className={styles.back}>
          <FiArrowLeft /> Sign in
        </Link>
      </header>
      <main className={styles.main}>
        <div className={styles.intro}>
          <span className={styles.eyebrow}>ACCOUNT ACCESS</span>
          <h1>{row ? row.title : 'Need help signing in?'}</h1>
          <p>
            {row
              ? 'This link gives access to this support case only.'
              : 'Tell us what happened. We will email a link to confirm your address before opening a case.'}
          </p>
        </div>
        {error && (
          <div className={styles.error} role="alert">
            {error}{' '}
            {(verify || token) && (
              <Link href="/support/guest">Start a new request</Link>
            )}
          </div>
        )}
        {verify && busy && (
          <div className={styles.notice} role="status">
            Confirming your request…
          </div>
        )}
        {row ? (
          <section className={styles.detail} style={{ maxWidth: 780 }}>
            <div className={styles.detailHead}>
              <span className={styles.eyebrow}>{row.status}</span>
              <h2>{row.title}</h2>
              <p>Opened {new Date(row.createdAt).toLocaleString()}</p>
            </div>
            <div className={styles.messages}>
              {row.messages.map((item, index) => (
                <article
                  key={`${item.at}-${index}`}
                  className={
                    item.authorType === 'customer'
                      ? styles.ownMessage
                      : styles.staffMessage
                  }
                >
                  <span>
                    {item.authorType === 'customer' ? 'You' : 'Minutes support'}{' '}
                    · {new Date(item.at).toLocaleString()}
                  </span>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
            <form className={styles.reply} onSubmit={sendReply}>
              <label>
                {row.status === 'resolved'
                  ? 'Still need help? Reopen this case'
                  : 'Reply to support'}
                <textarea
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  maxLength={2000}
                  rows={4}
                  required
                />
              </label>
              <button className={styles.primary} disabled={busy}>
                <FiSend /> Send reply
              </button>
            </form>
          </section>
        ) : sent ? (
          <div className={styles.notice} role="status">
            Check your email and open the confirmation link within 24 hours.
            Your case will be sent after you confirm.
          </div>
        ) : (
          !verify &&
          !token && (
            <form
              className={styles.form}
              style={{ maxWidth: 780 }}
              onSubmit={submit}
            >
              <h2>Contact Minutes support</h2>
              <p>
                Use an email address you can access. A reply to this form does
                not change your account password.
              </p>
              <div className={styles.twoColumns}>
                <label>
                  Your name
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={100}
                    required
                  />
                </label>
                <label>
                  Email address
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    maxLength={320}
                    required
                  />
                </label>
              </div>
              <label>
                Topic
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option value="account">Account or sign-in</option>
                  <option value="bug">Something is not working</option>
                  <option value="billing">Billing</option>
                  <option value="idea">Idea or suggestion</option>
                  <option value="other">Something else</option>
                </select>
              </label>
              <label>
                Short title
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={160}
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
                  required
                />
              </label>
              <p className={styles.hint}>
                Please do not include passwords, authenticator codes, or private
                record contents.
              </p>
              <button className={styles.primary} disabled={busy}>
                <FiSend /> Email verification link
              </button>
            </form>
          )
        )}
      </main>
    </div>
  );
}

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  return { props: {} };
};
