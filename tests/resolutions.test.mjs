import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canManageResolution,
  canReadResolution,
  castVote,
  checkIn,
  closeEarly,
  eligibleVoters,
  delegateVote,
  outcomeOf,
  parseResolution,
  ResolutionError,
  resolutionView,
  resultSentence,
  revokeProxy,
  settle,
  tally,
  withdraw,
} from '../src/lib/minutes/resolutions.ts';

const person = (userId, role, branchIds = [], extra = {}) => ({ userId, name: userId.toUpperCase(), email: `${userId}@x.test`, role, branchIds, ...extra });
const org = {
  id: 'org',
  name: 'Org',
  kind: 'organization',
  createdAt: '',
  branches: [
    { id: 'lagos', name: 'Lagos', location: '', parentId: null },
    { id: 'abuja', name: 'Abuja', location: '', parentId: null },
  ],
  members: [
    person('owner', 'owner'),
    person('tunde', 'branch_admin', ['lagos']),
    person('emeka', 'member', ['lagos']),
    person('bisi', 'member', ['lagos']),
    person('ifeoma', 'branch_admin', ['abuja']),
  ],
};
const now = new Date('2026-11-26T12:00:00Z');
const later = (hours) => new Date(now.getTime() + hours * 3600000);
function motion(extra = {}) {
  const branchId = extra.branchId ?? 'lagos';
  return {
    id: 'v1', workspaceId: 'org', branchId, subspaceId: null, proposerId: 'tunde', proposerName: 'Tunde',
    title: 'Saturdays', motion: 'That we meet on Saturdays.', majority: 'simple', quorum: 50, secret: false,
    eligibleIds: eligibleVoters(org, branchId, null), ballots: [], opensAt: now.toISOString(),
    closesAt: later(48).toISOString(), status: 'open', outcome: null, closedAt: null, closedEarlyBy: null,
    revision: 1, createdAt: now.toISOString(), updatedAt: now.toISOString(), ...extra,
  };
}
const ballots = (...pairs) => pairs.map(([userId, choice]) => ({ userId, choice, at: now.toISOString() }));

test('a branch vote belongs to that branch; a whole-workspace vote to everyone', () => {
  assert.deepEqual(eligibleVoters(org, 'lagos', null), ['tunde', 'emeka', 'bisi']);
  assert.deepEqual(eligibleVoters(org, null, null), ['owner', 'tunde', 'emeka', 'bisi', 'ifeoma']);
  const group = { ...org, kind: 'group', branches: [], members: [person('a', 'owner'), person('b', 'member', [], { subspaceGrants: [{ subspaceId: 's', access: 'viewer' }] })] };
  assert.deepEqual(eligibleVoters(group, null, 's'), ['b']);
  // Abuja cannot even see a Lagos vote; headquarters can.
  assert.equal(canReadResolution(motion(), org.members[4]), false);
  assert.equal(canReadResolution(motion(), org.members[0]), true);
});
test('simple, two-thirds and unanimous majorities, and quorum', () => {
  const result = (choices, extra = {}) => {
    const vote = motion({ ballots: ballots(...choices), ...extra });
    return outcomeOf(vote, tally(vote, vote.eligibleIds));
  };
  assert.equal(result([['tunde', 'for'], ['emeka', 'against'], ['bisi', 'abstain']]), 'defeated', 'a tie is not a majority');
  assert.equal(result([['tunde', 'for'], ['emeka', 'for'], ['bisi', 'against']]), 'carried');
  assert.equal(result([['tunde', 'for'], ['emeka', 'for'], ['bisi', 'against']], { majority: 'two_thirds' }), 'carried', 'exactly two-thirds carries');
  assert.equal(result([['tunde', 'for'], ['emeka', 'abstain'], ['bisi', 'against']], { majority: 'two_thirds' }), 'defeated');
  assert.equal(result([['tunde', 'for'], ['emeka', 'for']], { majority: 'unanimous' }), 'defeated', 'unanimous needs every eligible voter');
  assert.equal(result([['tunde', 'for']], { quorum: 66 }), 'no_quorum');
  assert.equal(result([['tunde', 'abstain'], ['emeka', 'for']], { quorum: 66 }), 'carried', 'abstentions count toward quorum');
});
test('votes can change until closing; the last vote closes early; late or ineligible votes are refused', () => {
  let vote = castVote(motion(), org, 'tunde', 'against', now);
  vote = castVote(vote, org, 'tunde', 'for', now);
  assert.deepEqual(vote.ballots.map((ballot) => ballot.choice), ['for']);
  assert.throws(() => castVote(vote, org, 'ifeoma', 'for', now), (error) => error instanceof ResolutionError && error.status === 403);
  assert.throws(() => castVote(vote, org, 'emeka', 'maybe', now), ResolutionError);
  assert.throws(() => castVote(vote, org, 'emeka', 'for', later(49)), /closed/);
  vote = castVote(vote, org, 'emeka', 'for', now);
  vote = castVote(vote, org, 'bisi', 'against', later(1));
  assert.equal(vote.status, 'closed');
  assert.equal(vote.outcome, 'carried');
  assert.equal(vote.closedAt, later(1).toISOString(), 'closed when the last vote arrived');
});
test('the deadline closes a vote at its deadline time, not when someone next looks', () => {
  const vote = motion({ ballots: ballots(['tunde', 'for'], ['emeka', 'for']) });
  assert.equal(settle(vote, org, later(47)), null);
  const closed = settle(vote, org, later(80));
  assert.deepEqual(closed, { status: 'closed', outcome: 'carried', closedAt: vote.closesAt, closedEarlyBy: null });
});
test('people who leave the space stop counting, for quorum and for the result', () => {
  const vote = motion({ quorum: 100, ballots: ballots(['tunde', 'for'], ['emeka', 'for'], ['bisi', 'against']) });
  const without = { ...org, members: org.members.filter((member) => member.userId !== 'bisi') };
  const view = resolutionView({ ...vote, ...settle(vote, without, later(80)) }, without, 'tunde', without.members);
  assert.equal(view.eligible, 2);
  assert.deepEqual(view.results, { for: 2, against: 0, abstain: 0 });
  assert.equal(view.outcome, 'carried');
});
test('viewers see turnout while open, totals after closing, names only for recorded votes and only of people they can see', () => {
  const open = motion({ ballots: ballots(['tunde', 'for'], ['emeka', 'against']) });
  const during = resolutionView(open, org, 'emeka', org.members);
  assert.equal(during.results, null);
  assert.equal(during.voters, null);
  assert.equal(during.cast, 2);
  assert.equal(during.myChoice, 'against');
  assert.equal(JSON.stringify(during).includes('"for"'), false, 'no interim totals');
  const closed = { ...open, ...settle(open, org, later(80)) };
  const visibleToEmeka = org.members.filter((member) => ['emeka', 'bisi'].includes(member.userId));
  const after = resolutionView(closed, org, 'emeka', visibleToEmeka);
  assert.deepEqual(after.results, { for: 1, against: 1, abstain: 0 });
  assert.deepEqual(after.voters, { for: [], against: ['You'], abstain: [] });
  assert.equal(after.unnamedVoters, 1, 'Tunde is outside this viewer’s list, so he is counted but not named');
  assert.equal(after.proposer, 'A branch member');
  const secret = resolutionView({ ...closed, secret: true }, org, 'owner', org.members);
  assert.equal(secret.voters, null, 'secret ballots never name anyone');
  assert.match(resultSentence(after), /^Not carried \(1 for, 1 against, 0 abstentions; simple majority, quorum 50%; 2 of 3 eligible people voted\)\.$/);
});
test('only the proposer, headquarters or the space administrator may close early or withdraw', () => {
  const vote = motion({ proposerId: 'emeka' });
  const [owner, tunde, emeka, bisi] = org.members;
  assert.equal(canManageResolution(vote, owner), true);
  assert.equal(canManageResolution(vote, tunde), true);
  assert.equal(canManageResolution(vote, emeka), true);
  assert.equal(canManageResolution(vote, bisi), false);
  assert.throws(() => closeEarly(vote, org, bisi, now), ResolutionError);
  const closed = closeEarly(motion({ ballots: ballots(['tunde', 'for']), quorum: 0 }), org, owner, now);
  assert.equal(closed.outcome, 'carried');
  assert.equal(closed.closedEarlyBy, 'owner');
  assert.equal(withdraw(vote, emeka, now).status, 'withdrawn');
  assert.throws(() => withdraw(closed, owner, now), /open vote/);
});
test('new motions need text, a sensible deadline and a whole-number quorum', () => {
  const input = { title: ' Saturdays ', motion: 'That…', majority: 'simple', quorum: 50, secret: false, closesAt: later(24).toISOString() };
  assert.equal(parseResolution(input, now).title, 'Saturdays');
  assert.throws(() => parseResolution({ ...input, closesAt: new Date(now.getTime() + 60000).toISOString() }, now), /15 minutes/);
  assert.throws(() => parseResolution({ ...input, closesAt: later(24 * 61).toISOString() }, now), /60 days/);
  assert.throws(() => parseResolution({ ...input, quorum: 50.5 }, now), /whole percentage/);
  assert.throws(() => parseResolution({ ...input, majority: 'most' }, now), ResolutionError);
  assert.throws(() => parseResolution({ ...input, motion: '   ' }, now), /motion/);
});

test('a voter can appoint and revoke a proxy; only the appointee can cast the represented ballot', () => {
  let vote = delegateVote(motion(), org, 'emeka', 'tunde', now);
  assert.equal(resolutionView(vote, org, 'emeka', org.members).canVote, false);
  assert.deepEqual(resolutionView(vote, org, 'tunde', org.members).proxyFor.map((item) => item.userId), ['emeka']);
  assert.throws(() => castVote(vote, org, 'emeka', 'for', now), /Revoke your proxy/);
  assert.throws(() => castVote(vote, org, 'bisi', 'for', now, 'emeka'), /not appointed/);
  vote = castVote(vote, org, 'tunde', 'for', now, 'emeka');
  assert.equal(vote.ballots[0].castById, 'tunde');
  vote = revokeProxy(vote, 'emeka', now);
  assert.equal(vote.ballots.length, 0, 'recalled proxy ballot is removed while the vote is open');
  vote = castVote(vote, org, 'emeka', 'against', now);
  assert.equal(vote.ballots[0].userId, 'emeka');
});

test('attendance quorum counts represented people and waits for check-ins', () => {
  let vote = motion({ quorum: 66, quorumBasis: 'both' });
  vote = delegateVote(vote, org, 'emeka', 'tunde', now);
  vote = checkIn(vote, org, 'tunde', now);
  assert.equal(tally(vote, vote.eligibleIds).attendance, 2);
  vote = castVote(vote, org, 'tunde', 'for', now, 'emeka');
  vote = castVote(vote, org, 'tunde', 'for', now);
  assert.equal(tally(vote, vote.eligibleIds).quorumMet, true);
  assert.equal(vote.status, 'open', 'the third eligible person can still vote');
  const attendanceOnly = motion({ quorum: 100, quorumBasis: 'attendance', ballots: ballots(['tunde', 'for'], ['emeka', 'for'], ['bisi', 'for']) });
  assert.equal(settle(attendanceOnly, org, later(1)), null, 'all ballots do not close attendance quorum prematurely');
  assert.equal(settle(attendanceOnly, org, later(49)).outcome, 'no_quorum');
});

test('deleted-space votes are headquarters-only and close without quorum, preserving the historic count', () => {
  const vote = motion({ restrictedToHeadquarters: true, deletedSpaceName: 'Lagos', status: 'closed', outcome: 'no_quorum', ballots: ballots(['tunde', 'for']) });
  assert.equal(canReadResolution(vote, org.members[1]), false);
  assert.equal(canReadResolution(vote, org.members[0]), true);
  const view = resolutionView(vote, org, 'owner', org.members);
  assert.equal(view.outcome, 'no_quorum');
  assert.equal(view.cast, 1);
  assert.equal(view.deletedSpaceName, 'Lagos');
});
