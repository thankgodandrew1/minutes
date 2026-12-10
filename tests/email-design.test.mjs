import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, firstName, renderEmail } from '../src/lib/emailDesign.ts';
import { passwordResetEmail, verificationEmail } from '../src/lib/auth/accountEmails.ts';
import { providerRequest } from '../src/lib/auth/emailApi.ts';
import { noticeEmail } from '../src/lib/minutes/notices.ts';
import { digestEmail, invitationEmail, remindersEmail } from '../src/lib/minutes/emailTemplates.ts';
import { voteOpenedEmail } from '../src/lib/minutes/voteEmails.ts';
import { clampOffset, clampZoom, cropSquare, zoomAround, MAX_ZOOM } from '../src/lib/minutes/photoCrop.ts';

const verifyUrl = 'https://minutes.example/api/auth/verify-email?token=abc&callbackURL=%2Flogin';

test('the verification email is designed, greets by first name and links once in each version', () => {
  const email = verificationEmail({ name: 'Ada Okafor', url: verifyUrl });
  assert.equal(email.subject, 'Confirm your email for Minutes');
  assert.match(email.text, /^Hello Ada,/);
  assert.match(email.text, /Confirm your email: https:\/\/minutes\.example\/api\/auth\/verify-email\?token=abc/);
  assert.match(email.text, /expires in one hour/);
  assert.match(email.html, /^<!DOCTYPE html>/);
  assert.match(email.html, /Confirm my email<\/a>/);
  // The link is escaped in attributes, so &callbackURL stays a single, working query string.
  assert.ok(email.html.includes('href="https://minutes.example/api/auth/verify-email?token=abc&amp;callbackURL=%2Flogin"'));
  assert.ok(email.html.includes('src="https://minutes.example/brand/icon-192.png"'), 'the logo comes from the app itself');
  assert.equal(verificationEmail({ name: '', url: verifyUrl }).text.split('\n')[0], 'Hello there,');
});

test('the password reset email says resetting signs out everywhere', () => {
  const email = passwordResetEmail({ name: 'Tunde', url: 'https://minutes.example/reset?token=x' });
  assert.equal(email.subject, 'Reset your Minutes password');
  assert.match(email.text, /Reset your password: https:\/\/minutes\.example\/reset\?token=x/);
  assert.match(email.html, /signs you out of Minutes on every device/);
});

test('nothing a person typed can become markup in an email', () => {
  const email = noticeEmail({
    recipientName: '<b>Ada</b>',
    url: 'https://minutes.example/?recordId=r1',
    notice: { kind: 'comment', actorName: 'Eve <script>', title: 'Budget "Q1"', workspaceName: 'Meridian & Co', text: '<img src=x onerror=alert(1)>', actorId: 'e', recordId: 'r1' },
  });
  assert.ok(!email.html.includes('<script>'));
  assert.ok(!email.html.includes('<img src=x'));
  assert.ok(email.html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(email.html.includes('Meridian &amp; Co'));
  assert.ok(email.text.includes('<img src=x onerror=alert(1)>'), 'the text version keeps the words as typed');
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
});

test('only web links become buttons', () => {
  const { html } = renderEmail({ preheader: 'p', heading: 'h', blocks: [], action: { label: 'Go', url: 'javascript:alert(1)' }, footer: 'f' });
  assert.ok(!html.includes('javascript:'));
  assert.ok(!html.includes('>Go</a>'));
});

test('every Minutes email has a designed version and keeps its plain-text wording', () => {
  const url = 'https://minutes.example/';
  const emails = [
    invitationEmail({ inviterName: 'Ada', workspaceName: 'Meridian', roleLabel: 'a writer', places: ['Lagos'], url, expiresAt: '2026-12-20' }),
    remindersEmail({ name: 'Ada', url, items: [{ key: 'k', kind: 'overdue', title: 'Send the report', detail: 'was due 1 Dec', workspaceId: 'w' }] }),
    digestEmail({ name: 'Ada', url, digest: { decisions: [{ title: 'Adopt budget', workspaceName: 'Meridian', date: '2026-12-01' }], actions: [], votes: [], upcoming: [] } }),
    voteOpenedEmail({ recipientName: 'Ada', workspaceName: 'Meridian', placeName: 'Lagos', title: 'T', motion: 'M', closesAt: '2026-12-09T17:00:00Z', url, proposerName: 'Tunde' }),
  ];
  for (const email of emails) {
    assert.match(email.html, /^<!DOCTYPE html>/);
    assert.ok(email.html.includes(`href="${url}"`));
    assert.ok(email.text.includes(url));
  }
  assert.match(emails[0].text, /Accept the invitation: https:\/\/minutes\.example\//);
  assert.match(emails[1].text, /Overdue\n• Send the report \(was due 1 Dec\)/);
  assert.match(emails[1].html, /Something is overdue/);
  assert.match(emails[2].text, /Decisions approved in the last 7 days \(1\)\n• Adopt budget/);
  assert.equal(firstName('  Grace   Eze '), 'Grace');
});

test('providers receive the designed version beside the text', () => {
  const message = { to: 'a@example.org', subject: 's', text: 't', html: '<p>h</p>' };
  const from = 'Minutes <no-reply@example.org>';
  assert.equal(providerRequest('resend', 'k', from, message).body.html, '<p>h</p>');
  assert.equal(providerRequest('brevo', 'k', from, message).body.htmlContent, '<p>h</p>');
  assert.deepEqual(
    providerRequest('sendgrid', 'k', from, message).body.content.map((part) => part.type),
    ['text/plain', 'text/html']
  );
  assert.equal(providerRequest('postmark', 'k', from, message).body.HtmlBody, '<p>h</p>');
  const plain = providerRequest('resend', 'k', from, { to: 'a@example.org', subject: 's', text: 't' }).body;
  assert.ok(!('html' in plain));
});

test('a cropped photo always covers the circle, however it is dragged or zoomed', () => {
  // A landscape photo, 2000 × 1000, in a frame of size 1.
  const [w, h] = [2000, 1000];
  assert.deepEqual(clampOffset({ x: 0, y: 5 }, w, h, 1, 1), { x: 0, y: 0 }, 'no vertical room at zoom 1');
  assert.deepEqual(clampOffset({ x: 9, y: 0 }, w, h, 1, 1), { x: 0.5, y: 0 }, 'moves only as far as its overhang');
  assert.equal(clampZoom(0.2), 1);
  assert.equal(clampZoom(99), MAX_ZOOM);
  const centred = cropSquare(w, h, 1, 1, { x: 0, y: 0 });
  assert.deepEqual(centred, { x: 500, y: 0, side: 1000 });
  const left = cropSquare(w, h, 1, 1, { x: 0.5, y: 0 });
  assert.deepEqual(left, { x: 0, y: 0, side: 1000 }, 'dragging right shows the left of the photo');
  const zoomed = cropSquare(w, h, 1, 2, { x: 0, y: 0 });
  assert.deepEqual(zoomed, { x: 750, y: 250, side: 500 });
  const kept = zoomAround({ x: 0.2, y: 0 }, 1, 2, w, h, 1);
  assert.deepEqual(kept, { x: 0.4, y: 0 }, 'zooming keeps the centre point in place');
  for (const square of [centred, left, zoomed, cropSquare(w, h, 1, 3, { x: -50, y: 50 })]) {
    assert.ok(square.x >= 0 && square.y >= 0 && square.x + square.side <= w + 1e-9 && square.y + square.side <= h + 1e-9);
  }
});
