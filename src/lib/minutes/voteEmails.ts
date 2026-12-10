import { renderEmail } from '@/lib/emailDesign';

/**
 * Email wording for votes. Only people who can vote receive these, and every email says how to
 * stop them. Each is sent as designed HTML with a plain-text twin; everything typed is escaped.
 */
export interface VoteEmailContext {
  recipientName: string;
  workspaceName: string;
  /** "Lagos", "Family reunion 2027", or "the whole organization". */
  placeName: string;
  title: string;
  motion: string;
  closesAt: string;
  url: string;
}
const OPT_OUT =
  'You get this email because you can vote in this space. To stop vote emails, turn off “Email me when a vote needs me” in your Minutes profile.';
/** A long motion is cut at a word boundary; the full text is in Minutes. */
export function excerpt(text: string, limit = 600) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), limit - 40)).trimEnd()}…`;
}
/** Subject lines are a single line, whatever was typed into the title. */
const oneLine = (text: string, limit = 120) => excerpt(text, limit);
export function closingTime(closesAt: string) {
  return `${new Date(closesAt).toLocaleString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Lagos',
  })} (Lagos time)`;
}
export function voteOpenedEmail(context: VoteEmailContext & { proposerName: string }) {
  return {
    subject: `Vote needed: ${oneLine(context.title)}`,
    ...renderEmail({
      preheader: `${context.proposerName} put a motion to ${context.placeName}. Voting closes ${closingTime(context.closesAt)}.`,
      eyebrow: `Vote · ${context.workspaceName}`,
      heading: 'Your vote is needed',
      greeting: `Hello ${context.recipientName},`,
      blocks: [
        { kind: 'text', text: `${context.proposerName} has put a motion to ${context.placeName} in ${context.workspaceName}, and your vote is needed.` },
        { kind: 'strong', text: oneLine(context.title, 200) },
        { kind: 'quote', text: excerpt(context.motion) },
        {
          kind: 'text',
          text: `Voting closes ${closingTime(context.closesAt)}. Results stay hidden until then, and you can change your vote until it closes. If you cannot vote yourself, you can ask another eligible member to vote for you.`,
        },
      ],
      action: { label: 'Cast your vote', url: context.url, textLabel: 'Vote here' },
      footer: OPT_OUT,
    }),
  };
}
export function proxyAppointedEmail(context: VoteEmailContext & { fromName: string }) {
  return {
    subject: `${oneLine(context.fromName, 60)} asked you to vote for them: ${oneLine(context.title)}`,
    ...renderEmail({
      preheader: `Cast ${context.fromName}'s vote before ${closingTime(context.closesAt)}.`,
      eyebrow: `Vote · ${context.workspaceName}`,
      heading: `${oneLine(context.fromName, 60)} asked you to vote for them`,
      greeting: `Hello ${context.recipientName},`,
      blocks: [
        { kind: 'text', text: `${context.fromName} has asked you to cast their vote on a motion in ${context.placeName} (${context.workspaceName}).` },
        { kind: 'strong', text: oneLine(context.title, 200) },
        { kind: 'quote', text: excerpt(context.motion) },
        {
          kind: 'text',
          text: `Voting closes ${closingTime(context.closesAt)}. Their vote counts once you cast it for them; they can take the request back until then.`,
        },
      ],
      action: { label: 'Open the vote', url: context.url },
      footer: OPT_OUT,
    }),
  };
}
