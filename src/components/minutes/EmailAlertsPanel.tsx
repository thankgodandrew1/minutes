import { useEffect, useState } from 'react';
import { FiMail } from 'react-icons/fi';
import { request } from './shared';

const DEMO_KEY = 'minutes-demo-preferences';

/** Personal email settings. A switch like this changes instantly and can be flipped back, so it never asks first. */
export default function EmailAlertsPanel({ demo }: { demo: boolean }) {
  const [voteEmails, setVoteEmails] = useState(true);
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState('');
  useEffect(() => {
    if (demo) {
      try {
        setVoteEmails(JSON.parse(localStorage.getItem(DEMO_KEY) || '{}').voteEmails !== false);
      } catch {
        /* Unreadable demo settings fall back to the default. */
      }
      return;
    }
    let active = true;
    request('preferences')
      .then((data) => active && setVoteEmails(data.preferences.voteEmails !== false))
      .catch((e) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [demo]);
  async function change(next: boolean) {
    setVoteEmails(next);
    setError('');
    if (demo) {
      try {
        localStorage.setItem(DEMO_KEY, JSON.stringify({ voteEmails: next }));
      } catch {
        /* Storage unavailable: the switch still reflects the choice for this visit. */
      }
      return;
    }
    try {
      await request('preferences', 'PATCH', { voteEmails: next });
    } catch (e) {
      setVoteEmails(!next);
      setError(e instanceof Error ? e.message : 'Could not save this setting.');
    }
  }
  return (
    <section className="mn-panel mn-profile-section mn-alerts-panel" aria-labelledby="alerts-heading">
      <div className="mn-panel-heading">
        <h2 id="alerts-heading">
          <FiMail /> Email alerts
        </h2>
      </div>
      <label className="mn-switch-row">
        <span>
          <strong>Email me when a vote needs me</strong>
          <small>
            When a vote opens in a space where you can vote, and when someone asks you to vote for them. Your notification centre shows
            them either way.
          </small>
        </span>
        <span className="mn-switch">
          <input type="checkbox" role="switch" checked={voteEmails} disabled={loading} onChange={(event) => change(event.target.checked)} />
          <i aria-hidden="true" />
        </span>
      </label>
      {demo && <p className="mn-alerts-note">Saved in this browser. The demo never sends email.</p>}
      {error && <p className="mn-alerts-note mn-alerts-error">{error}</p>}
    </section>
  );
}
