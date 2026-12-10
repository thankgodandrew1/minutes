/**
 * Wording for Minutes emails other than votes. Each is sent as designed HTML with a plain-text twin,
 * built from the same content; everything typed is escaped. Every message says why it was sent.
 */
import { renderEmail, type EmailBlock } from '@/lib/emailDesign';
import { excerpt } from './voteEmails';

const day = (value: string) =>
  new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' });

export function invitationEmail(input: {
  inviterName: string;
  workspaceName: string;
  roleLabel: string;
  places: string[];
  url: string;
  expiresAt: string;
}) {
  const where = input.places.length ? ` with access to ${input.places.join(', ')}` : '';
  return {
    subject: `${excerpt(input.inviterName, 60)} invited you to ${excerpt(input.workspaceName, 80)} on Minutes`,
    ...renderEmail({
      preheader: `Join ${input.workspaceName} on Minutes as ${input.roleLabel}.`,
      eyebrow: 'Invitation',
      heading: `Join ${excerpt(input.workspaceName, 80)} on Minutes`,
      greeting: 'Hello,',
      blocks: [
        { kind: 'text', text: `${input.inviterName} has invited you to join ${input.workspaceName} on Minutes as ${input.roleLabel}${where}.` },
        { kind: 'text', text: 'Minutes keeps the group’s meetings, decisions and shared history in one place.' },
      ],
      action: { label: 'Accept the invitation', url: input.url },
      note: `The link works once, only for this email address, and expires on ${day(input.expiresAt)}. If you do not have a Minutes account yet, you can create one with this address first.`,
      footer: 'If you were not expecting this, you can ignore this email.',
    }),
  };
}

export type ReminderKind = 'due_soon' | 'overdue' | 'meeting' | 'vote_closing' | 'letter' | 'review_due';
export interface ReminderItem {
  /** Stable per person, so the same reminder is never sent twice. */
  key: string;
  kind: ReminderKind;
  title: string;
  detail: string;
  workspaceId: string;
  recordId?: string;
}
const kindHeading: Record<ReminderKind, string> = {
  due_soon: 'Due soon',
  overdue: 'Overdue',
  meeting: 'Meetings coming up',
  vote_closing: 'Votes closing soon',
  letter: 'Letters opening',
  review_due: 'Reviews due',
};
const ORDER: ReminderKind[] = ['overdue', 'due_soon', 'vote_closing', 'meeting', 'review_due', 'letter'];
const REMINDER_OPT_OUT =
  'You get these reminders because they concern you in Minutes. To stop them, turn off “Remind me about things due” in your Minutes profile.';

export function remindersEmail(input: { name: string; items: ReminderItem[]; url: string }) {
  const lists: EmailBlock[] = ORDER.flatMap((kind) => {
    const items = input.items.filter((item) => item.kind === kind);
    return items.length ? [{ kind: 'list' as const, heading: kindHeading[kind], items: items.map((item) => `${item.title} (${item.detail})`) }] : [];
  });
  const count = input.items.length;
  const urgent = input.items.some((item) => item.kind === 'overdue');
  return {
    subject: urgent
      ? `Minutes: ${count === 1 ? 'something is overdue' : `${count} things need you, some overdue`}`
      : `Minutes: ${count === 1 ? excerpt(input.items[0].title, 80) : `${count} things coming up`}`,
    ...renderEmail({
      preheader: count === 1 ? `${input.items[0].title} (${input.items[0].detail})` : `${count} things in Minutes need you${urgent ? ', some overdue' : ''}.`,
      eyebrow: 'Reminder',
      heading: urgent ? (count === 1 ? 'Something is overdue' : 'Some things are overdue') : count === 1 ? 'Something needs you' : `${count} things need you`,
      greeting: `Hello ${input.name},`,
      blocks: [{ kind: 'text', text: 'Here is what needs you in Minutes:' }, ...lists],
      action: { label: 'Open Minutes', url: input.url },
      footer: REMINDER_OPT_OUT,
    }),
  };
}

export interface Digest {
  decisions: { title: string; workspaceName: string; date: string }[];
  actions: { title: string; dueDate: string; overdue: boolean; workspaceName: string }[];
  votes: { title: string; closesAt: string; workspaceName: string }[];
  upcoming: { title: string; date: string }[];
}
export const digestIsEmpty = (digest: Digest) =>
  !digest.decisions.length && !digest.actions.length && !digest.votes.length && !digest.upcoming.length;
const DIGEST_OPT_OUT =
  'You get this every Monday. To stop it, turn off “Weekly digest” in your Minutes profile.';

export function digestEmail(input: { name: string; digest: Digest; url: string }) {
  const { decisions, actions, votes, upcoming } = input.digest;
  const blocks: EmailBlock[] = [{ kind: 'text', text: 'Here is what happened across your workspaces this week, and what is coming up.' }];
  if (decisions.length)
    blocks.push({
      kind: 'list',
      heading: `Decisions approved in the last 7 days (${decisions.length})`,
      items: [
        ...decisions.slice(0, 10).map((item) => `${item.title} (${item.workspaceName}, ${day(item.date)})`),
        ...(decisions.length > 10 ? [`…and ${decisions.length - 10} more`] : []),
      ],
    });
  if (actions.length)
    blocks.push({
      kind: 'list',
      heading: `Your open actions (${actions.length})`,
      items: actions
        .slice(0, 10)
        .map((item) => `${item.title} (${item.dueDate ? `${item.overdue ? 'overdue since' : 'due'} ${day(item.dueDate)}` : 'no due date'}, ${item.workspaceName})`),
    });
  if (votes.length)
    blocks.push({ kind: 'list', heading: 'Votes waiting for you', items: votes.map((item) => `${item.title} (closes ${day(item.closesAt)}, ${item.workspaceName})`) });
  if (upcoming.length) blocks.push({ kind: 'list', heading: 'Coming up this week', items: upcoming.slice(0, 10).map((item) => `${day(item.date)}: ${item.title}`) });
  const counts = [
    decisions.length && `${decisions.length} decision${decisions.length === 1 ? '' : 's'}`,
    actions.length && `${actions.length} open action${actions.length === 1 ? '' : 's'}`,
    votes.length && `${votes.length} vote${votes.length === 1 ? '' : 's'} waiting`,
    upcoming.length && `${upcoming.length} coming up`,
  ].filter(Boolean);
  const overdue = actions.some((item) => item.overdue);
  return {
    subject: `Your week in Minutes${overdue ? ' (something is overdue)' : ''}`,
    ...renderEmail({
      preheader: counts.join(' · '),
      eyebrow: 'Weekly digest',
      heading: 'Your week in Minutes',
      greeting: `Hello ${input.name},`,
      blocks,
      action: { label: 'Open Minutes', url: input.url },
      footer: DIGEST_OPT_OUT,
    }),
  };
}
