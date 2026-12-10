import { useEffect, useState } from 'react';
import { FiEye, FiMail } from 'react-icons/fi';
import EmailFrame from './EmailFrame';
import { Dialog, request } from './shared';

const DEMO_KEY = 'minutes-demo-preferences';
type Switch = 'voteEmails' | 'reviewEmails' | 'reminderEmails' | 'weeklyDigest';
type Preview = { subject: string; text: string; html?: string } | null;
const SWITCHES: { name: Switch; title: string; help: string }[] = [
  {
    name: 'voteEmails',
    title: 'Email me when a vote needs me',
    help: 'When a vote opens in a space where you can vote, and when someone asks you to vote for them.',
  },
  {
    name: 'reviewEmails',
    title: 'Email me about my records',
    help: 'When someone asks for changes, comments, approves or publishes a record you wrote, and when a record is sent to you for review.',
  },
  {
    name: 'reminderEmails',
    title: 'Remind me about things due',
    help: 'Actions due tomorrow or overdue, meetings two days ahead, votes closing within a day, letters that open and reviews that fall due. At most one email a day.',
  },
  {
    name: 'weeklyDigest',
    title: 'Weekly digest',
    help: 'Every Monday: decisions approved last week, your open actions, votes waiting for you and the week ahead.',
  },
];

/** Personal email settings. A switch changes instantly and can be flipped back, so it never asks first. */
export default function EmailAlertsPanel({
  demo,
  demoPreview,
}: {
  demo: boolean;
  /** In the demo, the same reminder and digest rules run on the sample data. */
  demoPreview?: () => { reminders: Preview; digest: Preview };
}) {
  const [settings, setSettings] = useState<Record<Switch, boolean>>({ voteEmails: true, reviewEmails: true, reminderEmails: true, weeklyDigest: true });
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{ reminders: Preview; digest: Preview } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  useEffect(() => {
    if (demo) {
      try {
        const saved = JSON.parse(localStorage.getItem(DEMO_KEY) || '{}');
        setSettings({
          voteEmails: saved.voteEmails !== false,
          reviewEmails: saved.reviewEmails !== false,
          reminderEmails: saved.reminderEmails !== false,
          weeklyDigest: saved.weeklyDigest !== false,
        });
      } catch {
        /* Unreadable demo settings fall back to the defaults. */
      }
      return;
    }
    let active = true;
    request('preferences')
      .then((data) => active && setSettings(data.preferences))
      .catch((e) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [demo]);
  async function change(name: Switch, next: boolean) {
    const before = settings;
    const after = { ...settings, [name]: next };
    setSettings(after);
    setError('');
    if (demo) {
      try {
        localStorage.setItem(DEMO_KEY, JSON.stringify(after));
      } catch {
        /* Storage unavailable: the switch still reflects the choice for this visit. */
      }
      return;
    }
    try {
      await request('preferences', 'PATCH', { [name]: next });
    } catch (e) {
      setSettings(before);
      setError(e instanceof Error ? e.message : 'Could not save this setting.');
    }
  }
  async function showPreview() {
    setPreviewing(true);
    setError('');
    try {
      setPreview(demo ? demoPreview?.() || { reminders: null, digest: null } : await request('reminders'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build the preview.');
    } finally {
      setPreviewing(false);
    }
  }
  return (
    <section className="mn-panel mn-profile-section mn-alerts-panel" aria-labelledby="alerts-heading">
      <div className="mn-panel-heading">
        <h2 id="alerts-heading">
          <FiMail /> Email alerts
        </h2>
        <button className="mn-text-button" onClick={showPreview} disabled={previewing}>
          <FiEye /> {previewing ? 'Preparing…' : 'Preview'}
        </button>
      </div>
      {SWITCHES.map(({ name, title, help }) => (
        <label className="mn-switch-row" key={name}>
          <span>
            <strong>{title}</strong>
            <small>{help}</small>
          </span>
          <span className="mn-switch">
            <input type="checkbox" role="switch" checked={settings[name]} disabled={loading} onChange={(event) => change(name, event.target.checked)} />
            <i aria-hidden="true" />
          </span>
        </label>
      ))}
      <p className="mn-alerts-note">
        {demo ? 'Saved in this browser. The demo never sends email.' : 'Your notification centre shows the same things either way.'}
      </p>
      {error && <p className="mn-alerts-note mn-alerts-error">{error}</p>}
      {preview && (
        <Dialog title="Your emails, as they would look today" onClose={() => setPreview(null)} wide eyebrow="EMAIL PREVIEW">
          <div className="mn-email-preview">
            <p className="mn-vote-note">
              {demo
                ? 'Built from the sample data with the same rules as real emails. Nothing is sent.'
                : 'Built from your workspaces right now. Nothing is sent; reminders already emailed are included here.'}
            </p>
            {!preview.reminders && !preview.digest && <p className="mn-vote-note">Nothing to remind you about today, and no digest this week.</p>}
            {[
              ['Daily reminder', preview.reminders],
              ['Weekly digest (Mondays)', preview.digest],
            ].map(([label, email]) =>
              email && typeof email === 'object' ? (
                <section key={label as string}>
                  <h3 className="mn-email-preview-label">{label as string}</h3>
                  <dl>
                    <dt>Subject</dt>
                    <dd>{email.subject}</dd>
                  </dl>
                  {email.html ? (
                    <>
                      <EmailFrame html={email.html} title={`${label}: ${email.subject}`} />
                      <details className="mn-email-plain">
                        <summary>Plain-text version</summary>
                        <pre>{email.text}</pre>
                      </details>
                    </>
                  ) : (
                    <pre>{email.text}</pre>
                  )}
                </section>
              ) : null
            )}
            <div className="mn-dialog-footer">
              <button className="mn-button mn-secondary" onClick={() => setPreview(null)}>
                Close
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  );
}
