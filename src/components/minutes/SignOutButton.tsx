import { useState, type ReactNode } from 'react';
import { authClient } from '@/lib/auth/client';
export default function SignOutButton({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function signOut() {
    setBusy(true);
    setError('');
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error('Sign-out failed. Please try again.');
      window.location.assign('/login');
    } catch {
      setBusy(false);
      setError('Sign-out failed. Please try again.');
    }
  }
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={signOut}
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
    </>
  );
}
