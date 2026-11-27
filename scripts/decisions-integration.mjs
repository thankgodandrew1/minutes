// Connected checks for votes, record seals and calendar feeds against the running server and MongoDB.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { pilotFixtures } from './lib/pilot-fixtures.mjs';

const test = await pilotFixtures('decisions');
const { request, pass, db } = test;
const base = process.env.MINUTES_TEST_ORIGIN || process.env.APP_BASE_URL || 'http://localhost:3000';
const workspaceIds = [];
const tokenOf = (url) => new URL(url).pathname.split('/').pop();
const inDays = (days) => new Date(Date.now() + days * 86400000).toISOString();
const today = (days = 0) => new Date(Date.now() + days * 86400000).toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });
const content = (title, extra = {}) => ({
  title, type: 'meeting', date: today(-1), venue: 'Hall', chairperson: 'Chair', secretary: 'Sec', attendees: 'All',
  agenda: 'Reports', discussion: `Private discussion for ${title}`, decisions: 'Adopt the plan.', actions: [], nextMeeting: '', ...extra,
});

try {
  const owner = await test.createActor('Owner');
  const secretary = await test.createActor('Lagos Secretary');
  const lagos = await test.createActor('Lagos Member');
  const abuja = await test.createActor('Abuja Member');
  const org = await test.createWorkspace(owner, 'Decisions organization');
  workspaceIds.push(org.id);
  const W = org.id;
  const branch = async (name) => (await request('/api/minutes/branches', { actor: owner, method: 'POST', body: { workspaceId: W, name, location: '', parentId: null } })).data.branch.id;
  const lagosId = await branch('Lagos');
  const abujaId = await branch('Abuja');
  for (const [actor, role, branchId] of [[secretary, 'secretary', lagosId], [lagos, 'member', lagosId], [abuja, 'member', abujaId]]) {
    const invite = await request('/api/minutes/invitations', { actor: owner, method: 'POST', body: { workspaceId: W, email: actor.email, role, branchIds: [branchId] } });
    assert.equal((await request('/api/minutes/invitations', { actor, method: 'POST', body: { action: 'accept', token: tokenOf(invite.data.url) } })).status, 200);
  }

  // Votes
  const votes = (actor) => request(`/api/minutes/resolutions?workspaceId=${W}`, { actor });
  const propose = (actor, body) => request('/api/minutes/resolutions', { actor, method: 'POST', body: { workspaceId: W, majority: 'simple', quorum: 50, secret: false, closesAt: inDays(3), ...body } });
  const act = (actor, id, action, choice, extra = {}) => request('/api/minutes/resolutions', { actor, method: 'PATCH', body: { workspaceId: W, id, action, choice, ...extra } });
  assert.equal((await propose(owner, { title: 'Too soon', motion: 'That…', closesAt: inDays(0.001) })).status, 400);
  assert.equal((await propose(lagos, { title: 'Not mine', motion: 'That…', branchId: lagosId })).status, 403, 'members cannot put motions');
  const whole = await propose(owner, { title: 'Adopt digital minutes', motion: 'That every branch records its meetings in Minutes.' });
  assert.equal(whole.status, 201, whole.data?.error);
  assert.equal(whole.data.resolution.eligible, 4);
  const branchVote = await propose(secretary, { title: 'Saturday meetings', motion: 'That Lagos meets on Saturdays.', branchId: lagosId, secret: true });
  assert.equal(branchVote.status, 201, branchVote.data?.error);
  assert.equal(branchVote.data.resolution.eligible, 2);
  const neededByLagos = await request('/api/minutes/notifications', { actor: lagos });
  assert.equal(neededByLagos.status, 200, neededByLagos.data?.error);
  assert.ok(neededByLagos.data.notifications.some((item) => item.id === branchVote.data.resolution.id));
  assert.ok(!(await request('/api/minutes/notifications', { actor: abuja })).data.notifications.some((item) => item.id === branchVote.data.resolution.id));
  pass('motions need writing rights in their space and a sensible deadline; eligibility is the space’s own people');

  const W1 = whole.data.resolution.id;
  const L1 = branchVote.data.resolution.id;
  assert.equal((await act(abuja, W1, 'vote', 'against')).status, 200);
  assert.equal((await act(abuja, W1, 'vote', 'for')).data.resolution.myChoice, 'for', 'a vote can be changed');
  const lagosView = (await votes(lagos)).data.resolutions.find((vote) => vote.id === W1);
  assert.equal(lagosView.cast, 1);
  assert.equal(lagosView.results, null, 'no totals while voting is open');
  assert.equal(lagosView.myChoice, null);
  assert.ok(!JSON.stringify(lagosView).includes(abuja.id), 'no voter ids leave the server');
  assert.ok(!(await votes(abuja)).data.resolutions.some((vote) => vote.id === L1), 'Abuja never sees a Lagos vote');
  assert.equal((await act(abuja, L1, 'vote', 'for')).status, 404);
  assert.equal((await act(owner, L1, 'vote', 'for')).status, 403, 'headquarters oversees a branch vote but does not vote in it');
  pass('ballots stay private while open: turnout only, no voter identities, and other branches cannot see or vote');

  await act(secretary, L1, 'vote', 'for');
  const last = await act(lagos, L1, 'vote', 'against');
  assert.equal(last.data.resolution.status, 'closed', 'the last eligible vote closes the motion');
  assert.equal(last.data.resolution.outcome, 'defeated');
  assert.deepEqual(last.data.resolution.results, { for: 1, against: 1, abstain: 0 });
  assert.equal(last.data.resolution.voters, null, 'secret ballot');
  assert.equal((await act(lagos, L1, 'vote', 'for')).status, 409, 'no votes after closing');
  const proxyVote = await propose(secretary, { title: 'Attend annual meeting', motion: 'That we meet in person.', branchId: lagosId, quorum: 100, quorumBasis: 'both' });
  assert.equal(proxyVote.status, 201, proxyVote.data?.error);
  const P1 = proxyVote.data.resolution.id;
  assert.equal((await act(secretary, P1, 'delegate', undefined, { toId: lagos.id })).status, 200);
  assert.equal((await act(secretary, P1, 'vote', 'for')).status, 409);
  assert.equal((await act(lagos, P1, 'check_in')).data.resolution.attendance, 2);
  assert.equal((await act(lagos, P1, 'vote', 'for', { forUserId: secretary.id })).status, 200);
  const representedResult = await act(lagos, P1, 'vote', 'for');
  assert.equal(representedResult.data.resolution.status, 'closed');
  assert.equal(representedResult.data.resolution.outcome, 'carried');
  pass('a secret branch vote closes when everyone has voted, shows totals only, and refuses late votes');

  await act(lagos, W1, 'vote', 'for');
  assert.equal((await act(lagos, W1, 'close')).status, 403, 'members cannot close a vote');
  const closed = await act(owner, W1, 'close');
  assert.equal(closed.data.resolution.outcome, 'carried');
  assert.equal(closed.data.resolution.closedEarly, true);
  const seenByLagos = (await votes(lagos)).data.resolutions.find((vote) => vote.id === W1);
  assert.deepEqual(seenByLagos.voters.for, ['You']);
  assert.equal(seenByLagos.unnamedVoters, 1, 'the Abuja voter is counted but not named to Lagos');
  const seenByOwner = (await votes(owner)).data.resolutions.find((vote) => vote.id === W1);
  assert.deepEqual(seenByOwner.voters.for.sort(), ['Pilot Abuja Member', 'Pilot Lagos Member']);
  pass('a recorded vote closed early names voters only to people who can already see them');

  // Seals
  let record = (await request('/api/minutes/records', { actor: owner, method: 'POST', body: { workspaceId: W, branchId: null, visibility: 'workspace', content: content('Annual budget') } })).data.record;
  const clientRecordId = randomUUID();
  const offlineMutationId = randomUUID();
  const offlineBody = { workspaceId: W, branchId: null, content: content('Offline replay'),
    offlineOwnerId: owner.id, offlineMutationId, clientRecordId };
  const firstOffline = await request('/api/minutes/records', { actor: owner, method: 'POST', body: offlineBody });
  const repeatedOffline = await request('/api/minutes/records', { actor: owner, method: 'POST', body: offlineBody });
  assert.equal(firstOffline.status, 201, firstOffline.data?.error);
  assert.equal(repeatedOffline.status, 200, repeatedOffline.data?.error);
  assert.equal(repeatedOffline.data.record.id, clientRecordId);
  assert.equal((await request('/api/minutes/records', { actor: lagos, method: 'POST', body: offlineBody })).status, 403);
  const editMutationId = randomUUID();
  const editBody = { workspaceId: W, id: clientRecordId, action: 'save', revision: firstOffline.data.record.revision,
    content: content('Offline replay edited'), offlineOwnerId: owner.id, offlineMutationId: editMutationId };
  const editedOffline = await request('/api/minutes/records', { actor: owner, method: 'PATCH', body: editBody });
  const repeatedEdit = await request('/api/minutes/records', { actor: owner, method: 'PATCH', body: editBody });
  assert.equal(editedOffline.status, 200, editedOffline.data?.error);
  assert.equal(repeatedEdit.status, 200, repeatedEdit.data?.error);
  assert.equal(repeatedEdit.data.record.revision, editedOffline.data.record.revision);
  pass('offline save replay is idempotent and bound to the original writer');
  const seal = (actor, id) => request(`/api/minutes/seal?workspaceId=${W}&recordId=${id}`, { actor });
  assert.equal((await seal(owner, record.id)).status, 409, 'drafts carry no seal');
  for (const action of ['submit', 'approve', 'publish'])
    record = (await request('/api/minutes/records', { actor: owner, method: 'PATCH', body: { workspaceId: W, id: record.id, revision: record.revision, action } })).data.record;
  const issued = await seal(lagos, record.id);
  assert.equal(issued.status, 200, issued.data?.error);
  assert.match(issued.data.fingerprint, /^[0-9a-f]{64}$/);
  assert.equal(issued.data.url, `${base}/verify/${issued.data.code}`);
  assert.equal((await seal(owner, record.id)).data.code, issued.data.code, 'the seal is the same for every reader');
  const page = async (code) => (await fetch(`${base}/verify/${code}`)).text();
  const genuine = await page(issued.data.code);
  assert.match(genuine, /Authentic record/);
  assert.match(genuine, /Annual budget/);
  assert.match(genuine, /This is the current approved version/);
  assert.ok(!genuine.includes('Private discussion'), 'the verification page never shows the record text');
  const [version, id, time, signature] = issued.data.code.split('.');
  assert.equal(version, 'v2');
  assert.match(await page(`v2.${id}.${time}.${signature.slice(0, -2)}xx`), /could not verify/);
  assert.match(await page(`v2.${id}.${(parseInt(time, 36) + 1).toString(36)}.${signature}`), /could not verify/);
  assert.match(await (await fetch(`${base}/seal-key`)).text(), /Verify a Minutes seal offline/);
  record = (await request('/api/minutes/records', { actor: owner, method: 'PATCH', body: { workspaceId: W, id: record.id, revision: record.revision, action: 'archive' } })).data.record;
  assert.match(await page(issued.data.code), /since been archived/);
  pass('approved records carry a seal; the public page verifies it without showing text and rejects altered codes');

  // A published correction (a new record linked to the source) is announced on the source's verification page.
  const step = async (current, action, extra = {}) => {
    const response = await request('/api/minutes/records', { actor: owner, method: 'PATCH', body: { workspaceId: W, id: current.id, revision: current.revision, action, ...extra } });
    assert.equal(response.status, 200, `${action}: ${response.data?.error}`);
    return response.data.record;
  };
  let fees = (await request('/api/minutes/records', { actor: owner, method: 'POST', body: { workspaceId: W, branchId: null, visibility: 'workspace', content: content('Membership fees') } })).data.record;
  for (const action of ['submit', 'approve', 'publish']) fees = await step(fees, action);
  const feesSeal = (await seal(owner, fees.id)).data.code;
  assert.doesNotMatch(await page(feesSeal), /published correction/);
  const proposed = await request('/api/minutes/corrections', { actor: owner, method: 'POST', body: { workspaceId: W, recordId: fees.id, reason: 'The amount was recorded wrongly.' } });
  assert.equal(proposed.status, 201, proposed.data?.error);
  let correction = await step(proposed.data.record, 'save', { content: content('Membership fees', { decisions: 'Adopt the corrected plan.' }) });
  correction = await step(correction, 'set_visibility', { visibility: 'workspace' });
  for (const action of ['submit', 'approve']) correction = await step(correction, action);
  assert.doesNotMatch(await page(feesSeal), /published correction/, 'an unpublished correction is not announced');
  await step(correction, 'publish');
  const corrected = await page(feesSeal);
  assert.match(corrected, /A published correction to this record was approved/);
  assert.match(corrected, /Authentic record/, 'the original copy is still authentic for what it says');
  pass('a published correction is announced on the original’s verification page, never before it is published');

  const link = await request('/api/minutes/links', { actor: owner, method: 'POST', body: {
    workspaceId: W, recordId: fees.id, targetWorkspaceId: W, targetKind: 'record', targetId: record.id,
    relation: 'continues', note: 'Budget context for the later fees decision.',
  } });
  assert.equal(link.status, 201, link.data?.error);
  const links = await request(`/api/minutes/links?workspaceId=${W}&recordId=${fees.id}&q=Annual`, { actor: owner });
  assert.equal(links.status, 200, links.data?.error);
  assert.equal(links.data.links[0].targetTitle, 'Annual budget');
  assert.ok(links.data.candidates.some((item) => item.id === record.id));
  const hiddenLink = await request(`/api/minutes/links?workspaceId=${W}&recordId=${fees.id}`, { actor: lagos });
  assert.equal(hiddenLink.data.links.length, 0, 'archived target cannot be discovered through a link');

  // Calendar feeds
  let lagosRecord = (await request('/api/minutes/records', { actor: secretary, method: 'POST', body: { workspaceId: W, branchId: lagosId, visibility: 'branch',
    content: content('Lagos planning', { nextMeeting: today(20), actions: [{ id: 'cal-1', title: 'Book the hall', assignee: 'Lagos Member', assigneeIds: [lagos.id], dueDate: today(5), done: false }] }) } })).data.record;
  lagosRecord = (await request('/api/minutes/records', { actor: secretary, method: 'PATCH', body: { workspaceId: W, id: lagosRecord.id, revision: lagosRecord.revision, action: 'submit' } })).data.record;
  for (const action of ['approve', 'publish'])
    lagosRecord = (await request('/api/minutes/records', { actor: owner, method: 'PATCH', body: { workspaceId: W, id: lagosRecord.id, revision: lagosRecord.revision, action } })).data.record;
  const open = await propose(owner, { title: 'Annual dues', motion: 'That annual dues rise to ₦12,000.', closesAt: inDays(6) });
  assert.equal(open.status, 201);
  const create = async (actor) => (await request('/api/minutes/calendar', { actor, method: 'POST', body: {} })).data.url;
  const lagosUrl = await create(lagos);
  assert.match(lagosUrl, new RegExp(`^${base}/api/calendar/[A-Za-z0-9_-]{43}\\.ics$`));
  const fetchFeed = (url) => fetch(url.replace(base, base));
  const feed = await fetchFeed(lagosUrl);
  assert.equal(feed.status, 200);
  assert.match(feed.headers.get('content-type'), /^text\/calendar/);
  // Long lines are folded (RFC 5545); unfold before matching.
  const unfold = (text) => text.replace(/\r\n /g, '');
  const ics = unfold(await feed.text());
  assert.match(ics, /SUMMARY:Due: Book the hall/);
  assert.match(ics, /SUMMARY:Meeting: .*Decisions organization · Lagos/);
  assert.match(ics, /SUMMARY:Vote needed: Annual dues/);
  assert.ok(!ics.includes('Private discussion'));
  const abujaIcs = unfold(await (await fetchFeed(await create(abuja))).text());
  // ("Lagos" alone appears in the time zone, Africa/Lagos.)
  assert.ok(
    !abujaIcs.includes('Book the hall') && !abujaIcs.includes('Lagos planning') && !abujaIcs.includes('· Lagos'),
    'Abuja’s calendar holds nothing from the Lagos branch'
  );
  assert.match(abujaIcs, /Vote needed: Annual dues/);
  pass('a calendar link lists my actions, my spaces’ next meetings and votes waiting for me, and nothing from other branches');

  await request('/api/minutes/tasks', { actor: lagos, method: 'PATCH', body: { workspaceId: W, recordId: lagosRecord.id, actionId: 'cal-1', done: true } });
  await act(lagos, open.data.resolution.id, 'vote', 'for');
  const updated = unfold(await (await fetchFeed(lagosUrl)).text());
  assert.ok(!updated.includes('Book the hall'), 'finished actions leave the calendar');
  assert.match(updated, /Vote closes: Annual dues/);
  const status = await request('/api/minutes/calendar', { actor: lagos });
  assert.ok(status.data.feed.lastUsedAt, 'the link records when it was last fetched');
  assert.equal(status.data.feed.tokenHash, undefined);
  const rotated = await create(lagos);
  assert.notEqual(rotated, lagosUrl);
  assert.equal((await fetchFeed(lagosUrl)).status, 404, 'the old link stops working');
  assert.equal((await fetchFeed(rotated)).status, 200);
  await request('/api/minutes/calendar', { actor: lagos, method: 'DELETE', body: {} });
  assert.equal((await fetchFeed(rotated)).status, 404);
  assert.equal((await fetch(`${base}/api/calendar/not-a-token.ics`)).status, 404);
  const stored = await db.collection('minutes_calendar_feeds').findOne({ userId: abuja.id });
  assert.ok(stored.tokenHash && !JSON.stringify(stored).includes(tokenOf(lagosUrl).replace('.ics', '')), 'only a hash of the link is stored');
  pass('calendars follow progress live; links can be replaced or turned off, and only a hash is stored');
  const orphan = await propose(secretary, { title: 'Future Lagos motion', motion: 'That this vote outlives its branch.', branchId: lagosId });
  assert.equal(orphan.status, 201, orphan.data?.error);
  const currentWorkspace = await db.collection('minutesworkspaces').findOne({ id: W });
  const removed = await request('/api/minutes/branches', { actor: owner, method: 'DELETE', body: {
    workspaceId: W, id: lagosId, moveTo: null, confirmName: 'Lagos', branchRevision: currentWorkspace.branchRevision,
  } });
  assert.equal(removed.status, 200, removed.data?.error);
  const retained = (await votes(owner)).data.resolutions.find((vote) => vote.id === orphan.data.resolution.id);
  assert.equal(retained.status, 'closed');
  assert.equal(retained.outcome, 'no_quorum');
  assert.equal(retained.deletedSpaceName, 'Lagos');
  assert.ok(!(await votes(lagos)).data.resolutions.some((vote) => vote.id === orphan.data.resolution.id));
  pass('deleted-branch votes remain headquarters-only and close without quorum');
} finally {
  await db.collection('minutes_resolutions').deleteMany({ workspaceId: { $in: workspaceIds } });
  await db.collection('minutes_links').deleteMany({ fromWorkspaceId: { $in: workspaceIds } });
  await db.collection('minutes_calendar_feeds').deleteMany({ userId: { $in: test.actors.map((actor) => actor.id).filter(Boolean) } });
  await test.cleanup();
}
