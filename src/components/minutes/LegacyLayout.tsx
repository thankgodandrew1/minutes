import type { ReactNode } from 'react';
import Link from 'next/link';
import SignOutButton from './SignOutButton';
import { useUser } from '@/lib/auth/client';
import { FiBookOpen, FiChevronRight, FiLogOut } from 'react-icons/fi';

export default function LegacyLayout({ children }: { children: ReactNode }) {
  const { user } = useUser();
  return (
    <div className="mn-app mn-legacy">
      <header className="mn-legacy-header">
        <Link className="mn-brand" href="/">
          <span className="mn-logo">
            <FiBookOpen />
          </span>
          minutes<span className="mn-brand-dot">.</span>
        </Link>
        <nav aria-label="Main navigation">
          <Link href="/">Workspace</Link>
          <Link href="/journal">Personal journal</Link>
          <Link href="/quotes-dashboard">Thoughts</Link>
        </nav>
        {user ? (
          <SignOutButton className="mn-icon-button">
            <FiLogOut />
          </SignOutButton>
        ) : (
          <Link className="mn-button mn-primary" href="/login">
            Sign in
          </Link>
        )}
      </header>
      <main className="mn-legacy-main">
        <Link className="mn-legacy-back" href="/">
          Your workspace <FiChevronRight />
        </Link>
        <div className="mn-legacy-content">{children}</div>
      </main>
      <footer className="mn-footer">
        <span>
          <FiBookOpen />
          minutes. <span>A home for what matters.</span>
        </span>
        <span>Thoughtfully recorded. Safely remembered.</span>
      </footer>
    </div>
  );
}
