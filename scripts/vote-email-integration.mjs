// Connected checks for vote emails and the opt-out, against the running server (local outbox) and MongoDB.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pilotFixtures } from './lib/pilot-fixtures.mjs';

const test = await pilotFixtures('vote-emails');
const { request, pass, db } = test;
const workspaceIds = [];
const tokenOf = (url) => new URL(url).pathname.split('/').pop();
const inDays = (days) => new Date(Date.now() + days * 86400000).toISOString();
const started = new Date(Date.now() - 1000).toISOString();
/** Messages in the development outbox for one person since this run started. */
async function inbox(actor) {
  const directory = path.join(process.cwd(), '.local-mail');
  const messages = [];
  for (const file of (await readdir(directory)).filter((name) => name.endsWith('.json'))) {
    const value = JSON.parse(await readFile(path.join(directory, file), 'utf8'));
    if (value.to === actor.email && value.createdAt >= started && !value.subject.startsWith('Verify')) messages.push(value);
  }
  return messages;
}

try {
  const owner = await test.createActor('Owner');
  const secretary = await test.createActor('Lagos Secretary');
  const lagos = await test.createActor('Lagos Member');
  const quiet = await test.createActor('Quiet Member');
  const abuja = await test.createActor('Abuja Member');
  const org = await test.createWorkspace(owner, 'Vote email organization');
  workspaceIds.push(org.id);
  const W = org.id;
  const branch = async (name) => (await request('/api/minutes/branches', { actor: owner, method: 'POST', body: { workspaceId: W, name, location: '', parentId: null } })).data.branch.id;
  const lagosId = await branch('Lagos');
  const abujaId = await branch('Abuja');
  for (const [actor, role, branchId] of [[secretary, 'secretary', lagosId], [lagos, 'member', lagosId], [quiet, 'member', lagosId], [abuja, 'member', abujaId]]) {
    const invite = await request('/api/minutes/invitations', { actor: owner, method: 'POST', body: { workspaceId: W, email: actor.email, role, branchIds: [branchId] } });
    assert.equal((await request('/api/minutes/invitations', { actor, method: 'POST', body: { action: 'accept', token: tokenOf(invite.data.url) } })).status, 200);
  }

  // Preferences belong to each person and default to on.
  assert.deepEqual((await request('/api/minutes/preferences', { actor: quiet })).data.preferences, { voteEmails: true });
  assert.equal((await request('/api/minutes/preferences', { actor: quiet, method: 'PATCH', body: { voteEmails: 'no' } })).status, 400);
  assert.equal((await request('/api/minutes/preferences', { actor: quiet, method: 'PATCH', body: { voteEmails: false } })).status, 200);
  assert.deepEqual((await request('/api/minutes/preferences', { actor: quiet })).data.preferences, { voteEmails: false });
  assert.deepEqual((await request('/api/minutes/preferences', { actor: lagos })).data.preferences, { voteEmails: true }, 'one person’s choice does not change another’s');
  assert.equal((await request('/api/minutes/preferences', { actor: { jar: new Map() } })).status, 401);
  pass('each person controls their own vote emails, on by default; signed-out requests are refused');

  const propose = (actor, body) => request('/api/minutes/resolutions', { actor, method: 'POST', body: { workspaceId: W, majority: 'simple', quorum: 50, secret: false, closesAt: inDays(3), ...body } });
  const branchVote = await propose(secretary, { title: 'Saturday meetings', motion: 'That Lagos meets on the first Saturday of each month.', branchId: lagosId });
  assert.equal(branchVote.status, 201, branchVote.data?.error);
  assert.equal(branchVote.data.emailed, 1, 'only the Lagos member: not the proposer, not the member who opted out');
  const [lagosMail] = await inbox(lagos);
  assert.ok(lagosMail, 'the Lagos member was emailed');
  assert.equal(lagosMail.subject, 'Vote needed: Saturday meetings');
  assert.match(lagosMail.text, /has put a motion to Lagos in .*Vote email organization, and your vote is needed/);
  assert.match(lagosMail.text, /“That Lagos meets on the first Saturday of each month\.”/);
  assert.match(lagosMail.text, /\(Lagos time\)/);
  assert.match(lagosMail.text, new RegExp(`/\\?workspaceId=${W}&view=votes`));
  assert.match(lagosMail.text, /turn off “Email me when a vote needs me”/);
  for (const actor of [secretary, quiet, abuja, owner]) assert.deepEqual(await inbox(actor), [], `${actor.name} gets no email about a Lagos vote`);
  pass('a branch vote emails its own voters only: never the proposer, opted-out members, other branches or headquarters');

  const wholeVote = await propose(owner, { title: 'Annual dues', motion: 'That annual dues rise to ₦12,000.' });
  assert.equal(wholeVote.data.emailed, 3, 'secretary, Lagos member and Abuja member');
  assert.equal((await inbox(abuja)).length, 1);
  assert.deepEqual(await inbox(quiet), [], 'opting out covers every vote');
  pass('a whole-organization vote emails everyone who can vote, except the proposer and anyone who opted out');

  const delegated = await request('/api/minutes/resolutions', { actor: lagos, method: 'PATCH', body: { workspaceId: W, id: branchVote.data.resolution.id, action: 'delegate', toId: secretary.id } });
  assert.equal(delegated.status, 200, delegated.data?.error);
  const proxyMail = (await inbox(secretary)).find((message) => message.subject.includes('asked you to vote for them'));
  assert.ok(proxyMail, 'the proxy is told by email');
  assert.equal(proxyMail.subject, 'Pilot Lagos Member asked you to vote for them: Saturday meetings');
  const quietProxy = await request('/api/minutes/resolutions', { actor: secretary, method: 'PATCH', body: { workspaceId: W, id: wholeVote.data.resolution.id, action: 'delegate', toId: quiet.id } });
  assert.equal(quietProxy.status, 200, quietProxy.data?.error);
  assert.deepEqual(await inbox(quiet), [], 'proxy emails respect the opt-out too');
  pass('asking someone to vote for you emails them, unless they turned vote emails off');
} finally {
  await db.collection('minutes_resolutions').deleteMany({ workspaceId: { $in: workspaceIds } });
  await db.collection('minutes_preferences').deleteMany({ userId: { $in: test.actors.map((actor) => actor.id).filter(Boolean) } });
  await test.cleanup();
}
