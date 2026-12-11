import Head from 'next/head';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import {
  FiBookOpen,
  FiCheck,
  FiLayers,
  FiLock,
  FiUsers,
  FiEye,
  FiEyeOff,
} from 'react-icons/fi';
import { authClient } from '@/lib/auth/client';
import { safeReturnTo } from '@/lib/auth/config';

export type AuthMode = 'signin' | 'signup' | 'forgot' | 'reset' | 'verify';
export interface AuthScreenProps {
  available: boolean;
  localEmail: boolean;
  mode: AuthMode;
  returnTo: string;
  token: string;
  verified: boolean;
  invalidToken: boolean;
}
const headings: Record<AuthMode, [string, string]> = {
  signin: [
    'Welcome back.',
    'Sign in to pick up where your last conversation left off.',
  ],
  signup: [
    'A fresh page awaits.',
    'Create one account for your organizations, groups, and personal records.',
  ],
  forgot: [
    'Let’s get you back in.',
    'We’ll send a secure link to reset your password.',
  ],
  reset: ['A fresh start.', 'Choose a new password for your Minutes account.'],
  verify: [
    'Check your inbox.',
    'Verify your email address to activate your account.',
  ],
};
export default function AuthScreen({
  available,
  localEmail,
  mode,
  returnTo,
  token,
  verified,
  invalidToken,
}: AuthScreenProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    invalidToken
      ? 'This link is invalid or has expired. Request a new one below.'
      : ''
  );
  const [message, setMessage] = useState(
    verified ? 'Email verified. You can now sign in.' : ''
  );
  const [title, subtitle] = headings[mode];
  const target = safeReturnTo(returnTo);
  const href = (next: AuthMode) =>
    `/login?mode=${next}&returnTo=${encodeURIComponent(target)}`;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if ((mode === 'signup' || mode === 'reset') && password !== confirm)
        throw new Error('Your passwords don’t match.');
      let result;
      const verificationCallback = `/login?verified=1&returnTo=${encodeURIComponent(target)}`;
      if (mode === 'signup') {
        result = await authClient.signUp.email({
          name: name.trim(),
          email,
          password,
          callbackURL: verificationCallback,
        });
        if (!result.error)
          setMessage(
            'Check your email for an activation link. Verify your address, then sign in.'
          );
      } else if (mode === 'signin') {
        result = await authClient.signIn.email({
          email,
          password,
          rememberMe: true,
        });
        if (!result.error) {
          window.location.assign(target);
          return;
        }
      } else if (mode === 'forgot') {
        result = await authClient.requestPasswordReset({
          email,
          redirectTo: '/login?mode=reset',
        });
        if (!result.error)
          setMessage(
            'If an account uses this email, a password-reset link is on its way.'
          );
      } else if (mode === 'reset') {
        if (!token)
          throw new Error(
            'This link is missing its reset token. Request a new link.'
          );
        result = await authClient.resetPassword({
          newPassword: password,
          token,
        });
        if (!result.error) {
          setPassword('');
          setConfirm('');
          setMessage(
            'Your password has been reset and previous sessions have ended. Sign in with your new password.'
          );
        }
      } else {
        result = await authClient.sendVerificationEmail({
          email,
          callbackURL: verificationCallback,
        });
        if (!result.error)
          setMessage(
            'If this address needs verification, a new link is on its way.'
          );
      }
      if (result?.error) {
        if (result.error.status === 429)
          throw new Error(
            'Too many attempts. Please wait a minute and try again.'
          );
        if (mode === 'signin' && result.error.code === 'EMAIL_NOT_VERIFIED')
          throw new Error(
            'Verify your email before signing in. You can request another verification link below.'
          );
        if (mode === 'signin')
          throw new Error(
            'Unable to sign in. Check your email and password, or verify your email address.'
          );
        throw new Error(
          result.error.message ||
            'Unable to complete this request. Please try again.'
        );
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Unable to complete this request.'
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mn-app mn-auth-page">
      <Head>
        <title>{title + ' — Minutes'}</title>
        <meta
          name="description"
          content="Secure access to your Minutes workspace."
        />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <Link href="/" className="mn-brand">
        <span className="mn-logo">
          <FiBookOpen />
        </span>
        minutes<span className="mn-brand-dot">.</span>
      </Link>
      <div className="mn-auth-layout">
        <section className="mn-auth-story">
          <span className="mn-pill">A HOME FOR WHAT MATTERS</span>
          <h1>
            The conversation ends.
            <br />
            The story stays.
          </h1>
          <p>
            Bring your meetings, decisions, and shared history together. For
            your organization, your people, and you.
          </p>
          <div className="mn-auth-benefits">
            <div>
              <FiBookOpen />
              <span>Minutes worth keeping.</span>
            </div>
            <div>
              <FiLayers />
              <span>Every branch, connected.</span>
            </div>
            <div>
              <FiLock />
              <span>Shared with the right people.</span>
            </div>
          </div>
          <div className="mn-auth-quote">
            <span>“</span>
            <p>
              Good records don’t just tell us where we’ve been. They help us
              decide where to go.
            </p>
            <div>
              <FiCheck />
              Capture it. Keep it. Build on it.
            </div>
          </div>
        </section>
        <section className="mn-auth-card">
          <span className="mn-auth-symbol">
            <FiUsers />
          </span>
          <span className="mn-eyebrow">YOUR SHARED MEMORY STARTS HERE</span>
          <h2>{title}</h2>
          <p>{subtitle}</p>
          {error && (
            <div className="mn-alert" role="alert">
              {error}
            </div>
          )}
          {message && (
            <div className="mn-auth-success" role="status">
              <FiCheck />
              {message}
            </div>
          )}
          {available ? (
            <form onSubmit={submit} className="mn-auth-form">
              {mode === 'signup' && (
                <label htmlFor="auth-name">
                  Full name
                  <input
                    id="auth-name"
                    name="name"
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
              )}
              {mode !== 'reset' && (
                <label htmlFor="auth-email">
                  Email address
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </label>
              )}
              {['signin', 'signup', 'reset'].includes(mode) && (
                <>
                  <label htmlFor="auth-password">
                    {mode === 'reset' ? 'New password' : 'Password'}
                    <span className="mn-password-field">
                      <input
                        id="auth-password"
                        name="password"
                        type={show ? 'text' : 'password'}
                        autoComplete={
                          mode === 'signin'
                            ? 'current-password'
                            : 'new-password'
                        }
                        required
                        minLength={mode === 'signin' ? 1 : 12}
                        maxLength={128}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className="mn-icon-button"
                        onClick={() => setShow(!show)}
                        aria-label={show ? 'Hide password' : 'Show password'}
                      >
                        {show ? <FiEyeOff /> : <FiEye />}
                      </button>
                    </span>
                  </label>
                  {mode !== 'signin' && (
                    <>
                      <p className="mn-password-help">
                        Use at least 12 characters. A longer passphrase works
                        well.
                      </p>
                      <label htmlFor="auth-confirm">
                        Confirm password
                        <input
                          id="auth-confirm"
                          name="confirmPassword"
                          type={show ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          minLength={12}
                          maxLength={128}
                          value={confirm}
                          onChange={(e) => setConfirm(e.target.value)}
                        />
                      </label>
                    </>
                  )}
                </>
              )}
              {mode === 'signin' && (
                <Link href={href('forgot')} className="mn-auth-forgot">
                  Forgot password?
                </Link>
              )}
              <button
                className="mn-button mn-primary"
                disabled={busy || (mode === 'reset' && !token)}
              >
                {busy
                  ? 'Please wait…'
                  : mode === 'signin'
                    ? 'Sign in to Minutes'
                    : mode === 'signup'
                      ? 'Create account'
                      : mode === 'forgot'
                        ? 'Send reset link'
                        : mode === 'reset'
                          ? 'Save new password'
                          : 'Resend verification email'}
              </button>
            </form>
          ) : (
            <div className="mn-auth-demo-note">
              <strong>Sign-in setup needs attention</strong>
              <p>
                Check the server’s private database, authentication secret, and
                email settings. The demo is still available.
              </p>
              <Link href="/" className="mn-button mn-secondary">
                Explore the demo
              </Link>
            </div>
          )}
          <div className="mn-auth-links">
            {mode === 'signin' ? (
              <>
                <span>
                  New around here?{' '}
                  <Link href={href('signup')}>Create an account</Link>
                </span>
                <Link href={href('verify')}>Resend email verification</Link>
              </>
            ) : (
              <Link href={href('signin')}>Back to sign in</Link>
            )}
            {mode === 'reset' && (
              <Link href={href('forgot')}>Request a new reset link</Link>
            )}
            <Link href="/support/guest">Cannot sign in? Contact support</Link>
          </div>
          {localEmail && (
            <div className="mn-local-email-note">
              Local development email previews are enabled.
              <br />
              <Link href="/dev/inbox">Open development inbox</Link>
            </div>
          )}
          <small>
            <FiLock />
            Your account. Securely managed by Minutes.
          </small>
          <p className="mn-auth-footnote">
            One account. Your organizations, groups, and personal records.
          </p>
        </section>
      </div>
      <footer className="mn-auth-footer">
        Thoughtfully recorded. Safely remembered.
      </footer>
    </div>
  );
}
