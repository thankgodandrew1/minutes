import { useState, type ReactNode } from 'react';
import { authClient } from '@/lib/auth/client';
import { Dialog } from './shared';

/** Signing out asks first, wherever the button appears. */
export default function SignOutButton({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function signOut() {
    setBusy(true);
    setError('');
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error('Sign-out failed. Please try again.');
      localStorage.removeItem('minutes-offline-context-v1');
      window.location.assign('/login');
    } catch {
      setBusy(false);
      setAsking(false);
      setError('Sign-out failed. Please try again.');
    }
  }
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => setAsking(true)}
        disabled={busy}
        aria-label="Sign out"
      >
        {children}
      </button>
      {error && (
        <span role="alert" className="mn-signout-error">
          {error}
        </span>
      )}
      {asking && (
        <Dialog title="Sign out of Minutes?" onClose={() => setAsking(false)} small eyebrow="PLEASE CONFIRM">
          <div className="mn-confirm">
            <div className="mn-confirm-message">
              You will need your email address and password to sign back in.
            </div>
            <div className="mn-dialog-footer">
              <button type="button" className="mn-button mn-secondary" onClick={() => setAsking(false)}>
                Stay signed in
              </button>
              <button type="button" className="mn-button mn-primary" disabled={busy} onClick={signOut}>
                {busy ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
