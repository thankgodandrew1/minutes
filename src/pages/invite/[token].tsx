import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useState } from 'react';
import type { GetServerSideProps } from 'next';
import { getSession } from '@/lib/auth/server';
import { authConfigured } from '@/lib/minutes/server';
import { FiBookOpen, FiUsers } from 'react-icons/fi';
export default function Invitation({
  signedIn,
  token,
}: {
  signedIn: boolean;
  token: string;
}) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function join() {
    setBusy(true);
    try {
      const response = await fetch('/api/minutes/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'accept', token }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      // Open the workspace just joined (not the person's oldest one) and greet them.
      await router.push(
        `/?workspaceId=${encodeURIComponent(data.workspaceId)}&joined=1`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to accept invitation.');
      setBusy(false);
    }
  }
  return (
    <div className="mn-app mn-auth-page">
      <Head>
        <title>Join your people — Minutes</title>
        {/* The URL carries a live invitation token: keep it out of indexes and referrers. */}
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <Link href="/" className="mn-brand">
        <span className="mn-logo">
          <FiBookOpen />
        </span>
        minutes.
      </Link>
      <div className="mn-auth-card">
        <span className="mn-auth-symbol">
          <FiUsers />
        </span>
        <h1>Shared moments start here.</h1>
        <p>
          You’ve been invited to a Minutes workspace. Sign in with the email
          address the invitation was sent to.
        </p>
        {error && (
          <div className="mn-alert" role="alert">
            {error}
          </div>
        )}
        {signedIn ? (
          <button
            className="mn-button mn-primary"
            disabled={busy}
            onClick={join}
          >
            {busy ? 'Joining…' : 'Accept invitation'}
          </button>
        ) : (
          <a
            className="mn-button mn-primary"
            href={`/login?returnTo=${encodeURIComponent(`/invite/${token}`)}`}
          >
            Sign in to join
          </a>
        )}
        <Link className="mn-auth-back" href="/">
          Back to Minutes
        </Link>
      </div>
    </div>
  );
}
export const getServerSideProps: GetServerSideProps = async ({
  req,
  res,
  params,
}) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const session = authConfigured() ? await getSession(req, res) : null;
  return {
    props: {
      signedIn: !!session?.user?.sub,
      token: String(params?.token || ''),
    },
  };
};
