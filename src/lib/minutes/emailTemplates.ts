/**
 * Wording for Minutes emails other than votes. Plain text, so every phone shows it the same way and
 * no HTML from user content can reach an inbox. Every message says why it was sent.
 */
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
    text: [
      'Hello,',
      '',
      `${input.inviterName} has invited you to join ${input.workspaceName} on Minutes as ${input.roleLabel}${where}.`,
      '',
      'Minutes keeps the group’s meetings, decisions and shared history in one place.',
      '',
      `Accept the invitation: ${input.url}`,
      '',
      `The link works once, only for this email address, and expires on ${day(input.expiresAt)}. If you do not have a Minutes account yet, you can create one with this address first.`,
      '',
      'If you were not expecting this, you can ignore this email.',
    ].join('\n'),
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
  const lines = [`Hello ${input.name},`, '', 'Here is what needs you in Minutes:'];
  for (const kind of ORDER) {
    const items = input.items.filter((item) => item.kind === kind);
    if (!items.length) continue;
    lines.push('', kindHeading[kind]);
    for (const item of items) lines.push(`• ${item.title} (${item.detail})`);
  }
  lines.push('', `Open Minutes: ${input.url}`, '', REMINDER_OPT_OUT);
  const count = input.items.length;
  const urgent = input.items.some((item) => item.kind === 'overdue');
  return {
    subject: urgent
      ? `Minutes: ${count === 1 ? 'something is overdue' : `${count} things need you, some overdue`}`
      : `Minutes: ${count === 1 ? excerpt(input.items[0].title, 80) : `${count} things coming up`}`,
    text: lines.join('\n'),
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
  const lines = [`Hello ${input.name},`, '', 'Your week in Minutes.'];
  if (decisions.length) {
    lines.push('', `Decisions approved in the last 7 days (${decisions.length})`);
    for (const item of decisions.slice(0, 10)) lines.push(`• ${item.title} (${item.workspaceName}, ${day(item.date)})`);
    if (decisions.length > 10) lines.push(`• …and ${decisions.length - 10} more`);
  }
  if (actions.length) {
    lines.push('', `Your open actions (${actions.length})`);
    for (const item of actions.slice(0, 10))
      lines.push(`• ${item.title} (${item.dueDate ? `${item.overdue ? 'overdue since' : 'due'} ${day(item.dueDate)}` : 'no due date'}, ${item.workspaceName})`);
  }
  if (votes.length) {
    lines.push('', 'Votes waiting for you');
    for (const item of votes) lines.push(`• ${item.title} (closes ${day(item.closesAt)}, ${item.workspaceName})`);
  }
  if (upcoming.length) {
    lines.push('', 'Coming up this week');
    for (const item of upcoming.slice(0, 10)) lines.push(`• ${day(item.date)}: ${item.title}`);
  }
  lines.push('', `Open Minutes: ${input.url}`, '', DIGEST_OPT_OUT);
  return { subject: `Your week in Minutes${actions.some((item) => item.overdue) ? ' (something is overdue)' : ''}`, text: lines.join('\n') };
}
