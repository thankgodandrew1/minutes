import { useEffect, useState } from 'react';
import { FiCalendar, FiCheck, FiCopy, FiDownload, FiExternalLink, FiLock } from 'react-icons/fi';
import { formatDate, request, useConfirm } from './shared';

interface Feed {
  createdAt: string;
  lastUsedAt: string | null;
}

/** Subscribing to Minutes from Google, Apple or Outlook calendars. */
export default function CalendarPanel({ demo, sample }: { demo: boolean; sample?: () => string }) {
  const confirm = useConfirm();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(!demo);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (demo) return;
    let active = true;
    request('calendar')
      .then((data) => active && setFeed(data.feed))
      .catch((e) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [demo]);
  async function create(replacing: boolean) {
    if (
      replacing &&
      !(await confirm({
        title: 'Create a new calendar link?',
        message: 'Your current link stops working straight away. Calendars subscribed to it will need the new link.',
        confirmLabel: 'Create new link',
        danger: true,
      }))
    )
      return;
    setBusy(true);
    setError('');
    try {
      const data = await request('calendar', 'POST', {});
      setFeed(data.feed);
      setUrl(data.url);
      setCopied(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the link.');
    } finally {
      setBusy(false);
    }
  }
  async function turnOff() {
    if (
      !(await confirm({
        title: 'Turn off your calendar link?',
        message: 'Subscribed calendars stop receiving updates. You can create a new link at any time.',
        confirmLabel: 'Turn off',
        danger: true,
      }))
    )
      return;
    setBusy(true);
    try {
      await request('calendar', 'DELETE', {});
      setFeed(null);
      setUrl('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not turn off the link.');
    } finally {
      setBusy(false);
    }
  }
  function download() {
    if (!sample) return;
    const blob = new Blob([sample()], { type: 'text/calendar' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'minutes-demo.ics';
    link.click();
    URL.revokeObjectURL(link.href);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError('Copy did not work here. Select the link and copy it yourself.');
    }
  }

  return (
    <section className="mn-panel mn-profile-section mn-calendar-panel" aria-labelledby="calendar-heading">
      <div className="mn-panel-heading">
        <h2 id="calendar-heading">
          <FiCalendar /> Your calendar
        </h2>
      </div>
      <p className="mn-calendar-lead">
        Subscribe once and your due actions, next meetings, votes waiting for you and goal targets appear in Google Calendar, Apple Calendar
        or Outlook. It refreshes on its own and only ever shows what you can see in Minutes.
      </p>
      {demo ? (
        <div className="mn-calendar-actions">
          <button className="mn-button mn-primary" onClick={download} disabled={!sample}>
            <FiDownload /> Download a sample calendar
          </button>
          <small>In your own account this becomes a private link your calendar app subscribes to.</small>
        </div>
      ) : loading ? (
        <p className="mn-calendar-lead">Checking your calendar link…</p>
      ) : url ? (
        <div className="mn-calendar-link">
          <label>
            Your private calendar link
            <span>
              <input readOnly value={url} onFocus={(event) => event.target.select()} />
              <button className="mn-button mn-secondary" onClick={copy}>
                {copied ? <FiCheck /> : <FiCopy />} {copied ? 'Copied' : 'Copy'}
              </button>
            </span>
          </label>
          <a className="mn-button mn-primary" href={url.replace(/^https?:/, 'webcal:')}>
            <FiExternalLink /> Open in my calendar app
          </a>
          <ul className="mn-calendar-help">
            <li>
              <b>Google Calendar:</b> Other calendars → + → From URL, then paste the link.
            </li>
            <li>
              <b>Apple Calendar:</b> File → New Calendar Subscription, then paste the link.
            </li>
            <li>
              <b>Outlook:</b> Add calendar → Subscribe from web, then paste the link.
            </li>
          </ul>
          <p className="mn-calendar-warning">
            <FiLock /> This link is shown only now. Anyone who has it can see these dates and titles, so keep it to yourself. If it is shared
            by mistake, create a new one.
          </p>
        </div>
      ) : feed ? (
        <div className="mn-calendar-actions">
          <span className="mn-calendar-status">
            <FiCheck /> Your calendar link is on · created {formatDate(feed.createdAt, true)}
            {feed.lastUsedAt ? ` · last fetched ${formatDate(feed.lastUsedAt, true)}` : ' · not fetched yet'}
          </span>
          <button className="mn-button mn-secondary" disabled={busy} onClick={() => create(true)}>
            Create a new link
          </button>
          <button className="mn-button mn-secondary" disabled={busy} onClick={turnOff}>
            Turn off
          </button>
        </div>
      ) : (
        <div className="mn-calendar-actions">
          <button className="mn-button mn-primary" disabled={busy} onClick={() => create(false)}>
            <FiCalendar /> Create my calendar link
          </button>
        </div>
      )}
      {url && (
        <div className="mn-calendar-actions">
          <button className="mn-text-button" disabled={busy} onClick={() => create(true)}>
            Create a new link
          </button>
          <button className="mn-text-button" disabled={busy} onClick={turnOff}>
            Turn off
          </button>
        </div>
      )}
      {error && <p className="mn-calendar-warning">{error}</p>}
    </section>
  );
}
