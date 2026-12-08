import { useState, type FormEvent } from 'react';
import {
  FiCalendar,
  FiClock,
  FiMessageCircle,
  FiPlus,
  FiX,
} from 'react-icons/fi';
import { Dialog, request, useConfirm } from './shared';
import LikeButton from './LikeButton';
import type { LikeSummary } from '@/lib/minutes/favorites';
import type { ViewContext } from './context';

export interface QuoteItem {
  id: string;
  text: string;
  attribution: string;
  startAt: string;
  endAt: string;
  likes?: LikeSummary;
}
export const isShowing = (quote: QuoteItem, now = new Date().toISOString()) =>
  quote.startAt <= now && quote.endAt > now;
const when = (value: string) =>
  new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
/** Value for <input type="datetime-local"> in the viewer's own time zone. */
function localInput(date: Date) {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return shifted.toISOString().slice(0, 16);
}
const PRESETS = [
  { label: 'Today', days: 0, length: 1 },
  { label: 'This week', days: 0, length: 7 },
  { label: 'Starting tomorrow, 7 days', days: 1, length: 7 },
  { label: 'For a month', days: 0, length: 30 },
];

export function QuoteBanner({
  quote,
  onOpen,
  onLike,
  busy = false,
}: {
  quote: QuoteItem;
  onOpen?: () => void;
  onLike?: () => void;
  busy?: boolean;
}) {
  return (
    <section className="mn-quote-banner" aria-label="Quote for this workspace">
      <span className="mn-quote-mark" aria-hidden="true">
        “
      </span>
      <div>
        <blockquote>{quote.text}</blockquote>
        {quote.attribution && <cite>— {quote.attribution}</cite>}
      </div>
      <div className="mn-quote-actions">
        {onLike && <LikeButton likes={quote.likes} onToggle={onLike} busy={busy} tone="dark" />}
        {onOpen && (
          <button className="mn-text-button" onClick={onOpen}>
            All quotes
          </button>
        )}
      </div>
    </section>
  );
}

export default function QuotesView({
  ctx,
  quotes,
  setQuotes,
  onToggleLike,
}: {
  ctx: ViewContext;
  quotes: QuoteItem[];
  setQuotes: (update: (all: QuoteItem[]) => QuoteItem[]) => void;
  onToggleLike: (quote: QuoteItem) => void;
}) {
  const { workspace, member, demo, run, notify, busy } = ctx;
  const owner = member?.role === 'owner';
  const confirm = useConfirm();
  // A personal space belongs to one person: no "everyone", no audience.
  const personal = workspace.kind === 'personal';
  const [scheduling, setScheduling] = useState(false);
  const [text, setText] = useState('');
  const [attribution, setAttribution] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const now = new Date().toISOString();
  const showing = quotes.filter((quote) => isShowing(quote, now));
  const upcoming = quotes
    .filter((quote) => quote.startAt > now)
    .sort((a, b) => a.startAt.localeCompare(b.startAt));

  function preset(days: number, length: number) {
    const from = new Date();
    from.setDate(from.getDate() + days);
    if (days) from.setHours(8, 0, 0, 0);
    const to = new Date(from);
    to.setDate(to.getDate() + length);
    to.setHours(
      days || length > 1 ? 20 : 23,
      days || length > 1 ? 0 : 59,
      0,
      0
    );
    setStart(localInput(from));
    setEnd(localInput(to));
  }
  function open() {
    setText('');
    setAttribution('');
    preset(0, 7);
    setScheduling(true);
  }
  async function schedule(event: FormEvent) {
    event.preventDefault();
    if (!(await confirm({
      title: 'Schedule this quote?',
      message: `It shows ${personal ? 'on your overview' : 'to everyone in this workspace'} from ${when(new Date(start).toISOString())} until ${when(new Date(end).toISOString())}.`,
      confirmLabel: 'Schedule quote',
    }))) return;
    run(async () => {
      const startAt = new Date(start).toISOString();
      const endAt = new Date(end).toISOString();
      if (endAt <= startAt)
        throw new Error('The end must come after the start.');
      const quote: QuoteItem = demo
        ? {
            id: crypto.randomUUID(),
            text: text.trim(),
            attribution: attribution.trim(),
            startAt,
            endAt,
          }
        : (
            await request('quotes', 'POST', {
              workspaceId: workspace.id,
              text,
              attribution,
              startAt,
              endAt,
            })
          ).quote;
      setQuotes((all) => [...all, quote]);
      setScheduling(false);
      notify(
        isShowing(quote)
          ? personal ? 'Quote is now on your overview.' : 'Quote is now showing to the workspace.'
          : `Quote scheduled for ${when(quote.startAt)}.`
      );
    });
  }
  async function cancel(quote: QuoteItem) {
    const showingNow = isShowing(quote);
    if (!(await confirm({
      title: showingNow ? 'Stop showing this quote?' : 'Cancel this scheduled quote?',
      message: `“${quote.text}”`,
      confirmLabel: showingNow ? 'Stop showing' : 'Cancel quote',
      danger: true,
    }))) return;
    run(async () => {
      if (!demo)
        await request('quotes', 'PATCH', {
          workspaceId: workspace.id,
          id: quote.id,
        });
      setQuotes((all) => all.filter((item) => item.id !== quote.id));
      notify('Quote removed.');
    });
  }

  return (
    <>
      <div className="mn-space-toolbar">
        <p>
          {owner
            ? personal
              ? 'Keep a quote, a verse or a reminder for yourself. It appears on your overview for the time you choose.'
              : 'Share a quote, a verse or a reminder with everyone in this workspace. It appears on the overview for the time you choose.'
            : 'Quotes shared by the workspace owner appear here and on the overview.'}
        </p>
        {owner && (
          <button className="mn-button mn-primary" onClick={open}>
            <FiPlus /> Schedule a quote
          </button>
        )}
      </div>
      {showing.length ? (
        showing.map((quote) => (
          <div className="mn-quote-now" key={quote.id}>
            <span className="mn-eyebrow">
              <FiMessageCircle /> Showing now · until {when(quote.endAt)}
            </span>
            <QuoteBanner quote={quote} onLike={() => onToggleLike(quote)} busy={busy} />
            {owner && (
              <button
                className="mn-text-button"
                disabled={busy}
                onClick={() => cancel(quote)}
              >
                <FiX /> Stop showing
              </button>
            )}
          </div>
        ))
      ) : (
        <div className="mn-panel mn-empty">
          <FiMessageCircle />
          <h3>Nothing showing right now</h3>
          <p>
            {owner
              ? personal
                ? 'Schedule a quote to see it on your overview.'
                : 'Schedule a quote to greet everyone on the overview.'
              : 'Check back soon.'}
          </p>
          {owner && (
            <button className="mn-button mn-primary" onClick={open}>
              <FiPlus /> Schedule a quote
            </button>
          )}
        </div>
      )}
      {owner && (
        <section className="mn-panel mn-quote-schedule">
          <div className="mn-panel-heading">
            <h2>
              Coming up <span className="mn-count">{upcoming.length}</span>
            </h2>
          </div>
          {upcoming.length ? (
            <ul>
              {upcoming.map((quote) => (
                <li key={quote.id}>
                  <span className="mn-quote-date">
                    <FiCalendar /> {when(quote.startAt)}
                    <small>until {when(quote.endAt)}</small>
                  </span>
                  <span className="mn-quote-text">
                    “{quote.text}”
                    {quote.attribution && <small>— {quote.attribution}</small>}
                  </span>
                  <button
                    className="mn-button mn-secondary"
                    disabled={busy}
                    onClick={() => cancel(quote)}
                  >
                    Cancel
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mn-table-footer">
              {showing.length ? 'Nothing else is scheduled.' : 'No quotes are scheduled yet.'}
            </p>
          )}
        </section>
      )}
      {scheduling && (
        <Dialog title="Schedule a quote" onClose={() => setScheduling(false)}>
          <form className="mn-editor" onSubmit={schedule}>
            <label>
              Quote, verse or reminder
              <textarea
                required
                autoFocus
                rows={3}
                maxLength={1000}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="If you want to go far, go together."
              />
            </label>
            <label>
              Who said it <small>Optional</small>
              <input
                maxLength={200}
                value={attribution}
                onChange={(event) => setAttribution(event.target.value)}
                placeholder="African proverb"
              />
            </label>
            <div className="mn-preset-chips" aria-label="Quick schedule">
              <FiClock />
              {PRESETS.map((item) => (
                <button
                  type="button"
                  key={item.label}
                  onClick={() => preset(item.days, item.length)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="mn-form-row">
              <label>
                Starts
                <input
                  required
                  type="datetime-local"
                  value={start}
                  onChange={(event) => setStart(event.target.value)}
                />
              </label>
              <label>
                Ends
                <input
                  required
                  type="datetime-local"
                  value={end}
                  onChange={(event) => setEnd(event.target.value)}
                />
              </label>
            </div>
            <div className="mn-dialog-footer">
              <button
                type="button"
                className="mn-button mn-secondary"
                onClick={() => setScheduling(false)}
              >
                Cancel
              </button>
              <button className="mn-button mn-primary" disabled={busy}>
                Schedule quote
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
