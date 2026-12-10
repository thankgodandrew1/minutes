/**
 * One look for every Minutes email. Each message is described once and rendered twice: a designed HTML
 * version for inboxes that show it, and a plain-text version for those that do not (and for screen readers
 * and previews). Everything a person typed is escaped, so no name, title or comment can become markup.
 *
 * The HTML follows email-client rules rather than web rules: tables for layout, inline styles, no scripts,
 * no web fonts, and a button that still works when images are blocked.
 */
export type EmailBlock =
  /** An ordinary paragraph. Line breaks are kept. */
  | { kind: 'text'; text: string }
  /** A short line that stands out, such as the title of a motion. */
  | { kind: 'strong'; text: string }
  /** Someone's words: a comment, review feedback, a motion. */
  | { kind: 'quote'; text: string }
  /** A labelled list, such as "Overdue" in a reminder. */
  | { kind: 'list'; heading: string; items: string[] }
  /** A highlighted aside. */
  | { kind: 'callout'; text: string };

export interface EmailDesign {
  /** The preview most inboxes show beside the subject. */
  preheader: string;
  /** A small label above the heading: the workspace, or what kind of email it is. */
  eyebrow?: string;
  heading: string;
  greeting?: string;
  blocks: EmailBlock[];
  /** The one thing to do. `textLabel` is the wording used in the plain-text version. */
  action?: { label: string; url: string; textLabel?: string };
  /** Small print under the button, such as when the link expires. */
  note?: string;
  /** Why this email was sent, and how to stop it. */
  footer: string;
  /** Where the app lives, for the logo and the footer link. Taken from the action link when not given. */
  origin?: string;
}

const COLORS = {
  purple: '#7052ce',
  ink: '#2b2540',
  text: '#4a4458',
  muted: '#8a8398',
  line: '#ece8f3',
  rule: '#f1edf7',
  page: '#f5f2fa',
  quote: '#f8f6fc',
} as const;
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
/** Only web links ever become links. */
const safeUrl = (url: string) => (/^https?:\/\/[^\s"'<>]+$/i.test(url) ? url : '');
const paragraph = (text: string) => escapeHtml(text).replace(/\r?\n/g, '<br>');
const type = (size: number, weight: number, color: string, lineHeight = 1.6) =>
  `font-family:${FONT};font-size:${size}px;line-height:${lineHeight};font-weight:${weight};color:${color};`;

function originOf(design: EmailDesign) {
  const source = design.origin || design.action?.url || '';
  try {
    const url = new URL(source);
    return /^https?:$/.test(url.protocol) ? url.origin : '';
  } catch {
    return '';
  }
}

export function emailText(design: EmailDesign) {
  const out: string[] = [];
  if (design.greeting) out.push(design.greeting, '');
  design.blocks.forEach((block, index) => {
    if (index) out.push('');
    if (block.kind === 'quote') out.push(`“${block.text}”`);
    else if (block.kind === 'list') out.push(block.heading, ...block.items.map((item) => `• ${item}`));
    else out.push(block.text);
  });
  if (design.action) out.push('', `${design.action.textLabel || design.action.label}: ${design.action.url}`);
  if (design.note) out.push('', design.note);
  out.push('', design.footer);
  return out.join('\n');
}

function blockHtml(block: EmailBlock) {
  switch (block.kind) {
    case 'text':
      return `<p style="margin:0 0 16px;${type(15, 400, COLORS.text, 1.65)}">${paragraph(block.text)}</p>`;
    case 'strong':
      return `<p style="margin:0 0 10px;${type(16, 600, COLORS.ink, 1.45)}">${paragraph(block.text)}</p>`;
    case 'quote':
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;border-collapse:separate;">
<tr><td style="border-left:3px solid ${COLORS.purple};background:${COLORS.quote};border-radius:0 10px 10px 0;padding:14px 18px;${type(15, 400, '#3d3650', 1.6)}font-style:italic;">&ldquo;${paragraph(block.text)}&rdquo;</td></tr>
</table>`;
    case 'callout':
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;border-collapse:separate;">
<tr><td style="background:${COLORS.page};border:1px solid ${COLORS.line};border-radius:10px;padding:14px 16px;${type(14, 400, COLORS.text, 1.55)}">${paragraph(block.text)}</td></tr>
</table>`;
    case 'list':
      return `<p style="margin:22px 0 6px;${type(11, 700, COLORS.muted, 1.4)}letter-spacing:1.4px;text-transform:uppercase;">${escapeHtml(block.heading)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;">
${block.items
  .map(
    (item) =>
      `<tr><td width="16" style="width:16px;vertical-align:top;padding:9px 0;border-bottom:1px solid ${COLORS.rule};${type(15, 700, COLORS.purple, 1.5)}">&bull;</td><td style="padding:9px 0;border-bottom:1px solid ${COLORS.rule};${type(14.5, 400, COLORS.text, 1.5)}">${paragraph(item)}</td></tr>`
  )
  .join('\n')}
</table>`;
  }
}

export function emailHtml(design: EmailDesign) {
  const origin = originOf(design);
  const host = origin ? new URL(origin).host : '';
  const url = design.action ? safeUrl(design.action.url) : '';
  const logo = origin
    ? `<td style="vertical-align:middle;padding-right:10px;"><img src="${escapeHtml(origin)}/brand/icon-192.png" width="36" height="36" alt="" style="display:block;width:36px;height:36px;border:0;border-radius:9px;"></td>`
    : '';
  const button = url
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 4px;">
<tr><td align="center" bgcolor="${COLORS.purple}" style="border-radius:10px;background:${COLORS.purple};">
<a href="${escapeHtml(url)}" target="_blank" rel="noopener" style="display:inline-block;padding:14px 28px;${type(15, 600, '#ffffff', 1.2)}text-decoration:none;border-radius:10px;">${escapeHtml(design.action!.label)}</a>
</td></tr>
</table>
${design.note ? `<p style="margin:14px 0 0;${type(13, 400, COLORS.muted, 1.55)}">${paragraph(design.note)}</p>` : ''}
<p style="margin:22px 0 0;padding-top:18px;border-top:1px solid ${COLORS.rule};${type(12.5, 400, COLORS.muted, 1.55)}">If the button does not work, copy this link into your browser:<br><a href="${escapeHtml(url)}" target="_blank" rel="noopener" style="color:${COLORS.purple};word-break:break-all;">${escapeHtml(url)}</a></p>`
    : design.note
      ? `<p style="margin:14px 0 0;${type(13, 400, COLORS.muted, 1.55)}">${paragraph(design.note)}</p>`
      : '';
  // Invisible filler stops inboxes from padding the preview with the first lines of the body.
  const filler = '&#8203;&nbsp;'.repeat(60);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(design.heading)}</title>
<style>
  @media (max-width: 600px) {
    .mn-card { padding: 28px 22px 26px !important; }
    .mn-heading { font-size: 23px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${COLORS.page};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(design.preheader)}${filler}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${COLORS.page};">
<tr><td align="center" style="padding:32px 14px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="padding:0 6px 20px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
${logo}<td style="vertical-align:middle;${type(21, 700, COLORS.ink, 1)}letter-spacing:-0.4px;">minutes<span style="color:${COLORS.purple};">.</span></td>
</tr></table>
</td></tr>
<tr><td class="mn-card" style="background:#ffffff;border:1px solid ${COLORS.line};border-radius:16px;padding:36px 36px 32px;">
${design.eyebrow ? `<p style="margin:0 0 10px;${type(11, 700, COLORS.purple, 1.4)}letter-spacing:1.6px;text-transform:uppercase;">${escapeHtml(design.eyebrow)}</p>` : ''}
<h1 class="mn-heading" style="margin:0 0 20px;${type(26, 700, COLORS.ink, 1.25)}letter-spacing:-0.4px;">${escapeHtml(design.heading)}</h1>
${design.greeting ? `<p style="margin:0 0 16px;${type(15, 400, COLORS.text, 1.65)}">${escapeHtml(design.greeting)}</p>` : ''}
${design.blocks.map(blockHtml).join('\n')}
${button}
</td></tr>
<tr><td style="padding:22px 18px 0;text-align:center;${type(12, 400, COLORS.muted, 1.6)}">
${paragraph(design.footer)}
<br><br>${origin ? `<a href="${escapeHtml(origin)}" target="_blank" rel="noopener" style="color:${COLORS.muted};text-decoration:underline;">Minutes</a>` : 'Minutes'} &middot; meetings, decisions and shared history in one place${host ? ` &middot; ${escapeHtml(host)}` : ''}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

export function renderEmail(design: EmailDesign) {
  return { text: emailText(design), html: emailHtml(design) };
}

/** "Ada Okafor" → "Ada"; an empty name → "there". */
export const firstName = (name: string | null | undefined) => (name || '').trim().split(/\s+/)[0] || 'there';
