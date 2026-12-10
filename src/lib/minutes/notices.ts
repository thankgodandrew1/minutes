import { renderEmail } from '@/lib/emailDesign';
import { excerpt } from './voteEmails';

/**
 * Updates about records people write or review: shown in the notification centre and, unless the
 * person turns record emails off, emailed. Votes and future tests have their own sections.
 */
export const NOTICE_KINDS = ['submitted', 'changes_requested', 'approved', 'published', 'comment', 'reply', 'agenda_added', 'agenda_declined'] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];
export interface MinutesNotice {
  id: string;
  userId: string;
  workspaceId: string;
  workspaceName: string;
  recordId: string | null;
  kind: NoticeKind;
  actorId: string;
  actorName: string;
  /** The record title, or the agenda item for agenda notices. */
  title: string;
  /** Review feedback or the comment, when there is one. */
  text: string;
  createdAt: string;
  readAt: string | null;
}
export type NoticeInput = Omit<MinutesNotice, 'id' | 'userId' | 'createdAt' | 'readAt'>;

/** What happened, read after the actor's name. */
export function noticeSentence(kind: NoticeKind, title: string) {
  const name = `“${excerpt(title, 90)}”`;
  switch (kind) {
    case 'submitted':
      return `sent ${name} for your review`;
    case 'changes_requested':
      return `asked for changes to ${name}`;
    case 'approved':
      return `approved ${name}`;
    case 'published':
      return `published ${name}`;
    case 'comment':
      return `commented on ${name}`;
    case 'reply':
      return `replied to your comment on ${name}`;
    case 'agenda_added':
      return `added your proposal ${name} to a meeting agenda`;
    case 'agenda_declined':
      return `declined your agenda proposal ${name}`;
  }
}
/** The button on a notice: what the reader does next. */
export const noticeAction: Record<NoticeKind, string> = {
  submitted: 'Review',
  changes_requested: 'Make changes',
  approved: 'Open record',
  published: 'Open record',
  comment: 'Read comment',
  reply: 'Read reply',
  agenda_added: 'Open agenda',
  agenda_declined: 'Open agenda',
};

/** People to tell, without the person who acted and without repeats. */
export function recipients(ids: (string | null | undefined)[], actorId: string) {
  return Array.from(new Set(ids.filter((id): id is string => !!id && id !== actorId)));
}

/** The heading of a notice email: what happened, before the details. */
const noticeHeading: Record<NoticeKind, string> = {
  submitted: 'A record is waiting for your review',
  changes_requested: 'Changes were requested',
  approved: 'Your record was approved',
  published: 'A record was published',
  comment: 'New comment on a record',
  reply: 'New reply to your comment',
  agenda_added: 'Your proposal is on the agenda',
  agenda_declined: 'Your agenda proposal was declined',
};

export function noticeEmail(input: { recipientName: string; notice: NoticeInput; url: string }) {
  const { notice } = input;
  const sentence = `${notice.actorName} ${noticeSentence(notice.kind, notice.title)}`;
  const next =
    notice.kind === 'changes_requested'
      ? 'The draft is open for editing again. Make the changes, then submit it for review.'
      : notice.kind === 'submitted'
        ? 'You can approve it, or send it back with feedback.'
        : notice.kind === 'comment' || notice.kind === 'reply'
          ? 'Comments are working notes between writers and reviewers; they are not part of the record.'
          : '';
  return {
    subject: excerpt(`${sentence} · ${notice.workspaceName}`, 140),
    ...renderEmail({
      preheader: `${sentence}.`,
      eyebrow: notice.workspaceName,
      heading: noticeHeading[notice.kind],
      greeting: `Hello ${input.recipientName},`,
      blocks: [
        { kind: 'text', text: `${sentence} in ${notice.workspaceName}.` },
        ...(notice.text ? [{ kind: 'quote' as const, text: excerpt(notice.text, 600) }] : []),
        ...(next ? [{ kind: 'text' as const, text: next }] : []),
      ],
      action: { label: `${noticeAction[notice.kind]} in Minutes`, url: input.url, textLabel: 'Open it in Minutes' },
      footer:
        'You receive these because you write or review records. Turn record emails off under Your profile → Email alerts; the notification centre keeps showing them.',
    }),
  };
}
