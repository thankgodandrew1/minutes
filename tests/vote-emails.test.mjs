import test from 'node:test';
import assert from 'node:assert/strict';
import { closingTime, excerpt, proxyAppointedEmail, voteOpenedEmail } from '../src/lib/minutes/voteEmails.ts';

const context = {
  recipientName: 'Emeka',
  workspaceName: 'Meridian Collective',
  placeName: 'Lagos',
  title: 'Move the monthly meeting\nto Saturdays',
  motion: 'That the Lagos branch meets on the first Saturday of each month.',
  closesAt: '2026-12-09T17:00:00.000Z',
  url: 'https://minutes.example/?workspaceId=org&view=votes',
};

test('a vote email names the space, quotes the motion, gives Lagos time, links to the vote and says how to stop', () => {
  const email = voteOpenedEmail({ ...context, proposerName: 'Tunde Bakare' });
  assert.equal(email.subject, 'Vote needed: Move the monthly meeting to Saturdays', 'subjects stay on one line');
  assert.match(email.text, /^Hello Emeka,/);
  assert.match(email.text, /Tunde Bakare has put a motion to Lagos in Meridian Collective, and your vote is needed\./);
  assert.match(email.text, /“That the Lagos branch meets on the first Saturday of each month\.”/);
  assert.match(email.text, /Voting closes Wednesday 9 December at 18:00 \(Lagos time\)/);
  assert.match(email.text, /Vote here: https:\/\/minutes\.example\/\?workspaceId=org&view=votes/);
  assert.match(email.text, /turn off “Email me when a vote needs me” in your Minutes profile/);
});
test('a proxy email says who asked and that they can take it back', () => {
  const email = proxyAppointedEmail({ ...context, fromName: 'Emeka Obi' });
  assert.equal(email.subject, 'Emeka Obi asked you to vote for them: Move the monthly meeting to Saturdays');
  assert.match(email.text, /Emeka Obi has asked you to cast their vote on a motion in Lagos \(Meridian Collective\)/);
  assert.match(email.text, /they can take the request back until then/);
});
test('long motions are cut at a word, never mid-word', () => {
  const long = `${'word '.repeat(200)}end`;
  const cut = excerpt(long, 100);
  assert.ok(cut.length <= 101);
  assert.ok(cut.endsWith('…'));
  assert.ok(!/wor…$/.test(cut));
  assert.equal(excerpt('  short   text  '), 'short text');
  assert.equal(closingTime('2026-12-09T17:00:00.000Z'), 'Wednesday 9 December at 18:00 (Lagos time)');
});
