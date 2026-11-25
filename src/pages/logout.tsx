import Link from 'next/link';
import SignOutButton from '@/components/minutes/SignOutButton';
import { FiLogOut } from 'react-icons/fi';
export default function Logout() {
  return (
    <div className="mn-app mn-auth-page">
      <section className="mn-auth-card">
        <span className="mn-auth-symbol">
          <FiLogOut />
        </span>
        <h1>Ready to sign out?</h1>
        <p>Your shared records will be here when you return.</p>
        <SignOutButton className="mn-button mn-primary">
          Sign out of Minutes
        </SignOutButton>
        <Link href="/" className="mn-auth-back">
          Stay in my workspace
        </Link>
      </section>
    </div>
  );
}
