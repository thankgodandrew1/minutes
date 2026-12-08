import type { Member, Workspace } from './types';
import { branchAccess, canCreate, isHeadquarters, membership, subspaceAccess } from './permissions';

/**
 * Resolutions decided between meetings ("written resolutions"). A motion is put to the people of
 * one space, who vote for, against or abstain before a deadline. The rules here are shared by the
 * server, the demo and the tests, so every place counts votes the same way.
 */
export const VOTE_CHOICES = ['for', 'against', 'abstain'] as const;
export type VoteChoice = (typeof VOTE_CHOICES)[number];
export const MAJORITIES = ['simple', 'two_thirds', 'unanimous'] as const;
export type Majority = (typeof MAJORITIES)[number];
export type ResolutionStatus = 'open' | 'closed' | 'withdrawn';
export type Outcome = 'carried' | 'defeated' | 'no_quorum';
export type QuorumBasis = 'ballots' | 'attendance' | 'both';

export interface Ballot {
  userId: string;
  choice: VoteChoice;
  at: string;
  castById?: string;
}
export interface ProxyGrant { fromId: string; toId: string; at: string }
export interface MinutesResolution {
  id: string;
  workspaceId: string;
  branchId: string | null;
  subspaceId: string | null;
  proposerId: string;
  proposerName: string;
  title: string;
  motion: string;
  majority: Majority;
  /** Share of eligible voters (0–100) who must cast a ballot, abstentions included. */
  quorum: number;
  quorumBasis?: QuorumBasis;
  /** Secret ballots show totals only; recorded votes also show who chose what once voting closes. */
  secret: boolean;
  /** Who could vote when the motion opened. Later joiners do not vote; leavers stop counting. */
  eligibleIds: string[];
  ballots: Ballot[];
  attendanceIds?: string[];
  proxies?: ProxyGrant[];
  restrictedToHeadquarters?: boolean;
  deletedSpaceName?: string;
  opensAt: string;
  closesAt: string;
  status: ResolutionStatus;
  outcome?: Outcome | null;
  closedAt?: string | null;
  closedEarlyBy?: string | null;
  revision: number;
  createdAt: string;
  updatedAt: string;
}
export const majorityLabels: Record<Majority, string> = {
  simple: 'Simple majority',
  two_thirds: 'Two-thirds majority',
  unanimous: 'Unanimous',
};
export const majorityHelp: Record<Majority, string> = {
  simple: 'More votes for than against. Abstentions do not count either way.',
  two_thirds: 'At least two votes for every one against. Abstentions do not count either way.',
  unanimous: 'Every eligible person votes for it.',
};
export const outcomeLabels: Record<Outcome, string> = {
  carried: 'Carried',
  defeated: 'Not carried',
  no_quorum: 'No quorum',
};
export const MAX_VOTING_DAYS = 60;

export class ResolutionError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

/** The people of a space: a branch or subspace vote belongs to its own people, a whole-workspace vote to everyone. */
export function inVotingSpace(person: Member, branchId: string | null, subspaceId: string | null) {
  if (subspaceId) return !!subspaceAccess(person, subspaceId);
  if (branchId) return !!branchAccess(person, branchId);
  return true;
}
export function eligibleVoters(workspace: Workspace, branchId: string | null, subspaceId: string | null) {
  return workspace.members.filter((person) => inVotingSpace(person, branchId, subspaceId)).map((person) => person.userId);
}
/** Eligible now: on the opening list and still in the space. */
export function currentEligible(resolution: MinutesResolution, workspace: Workspace) {
  if (resolution.restrictedToHeadquarters ||
    (resolution.branchId && !workspace.branches.some((space) => space.id === resolution.branchId)) ||
    (resolution.subspaceId && !workspace.subspaces?.some((space) => space.id === resolution.subspaceId))) return [];
  return resolution.eligibleIds.filter((id) => {
    const person = membership(workspace, id);
    return !!person && inVotingSpace(person, resolution.branchId, resolution.subspaceId);
  });
}
export function canReadResolution(resolution: MinutesResolution, member: Member | undefined) {
  if (!member) return false;
  if (isHeadquarters(member)) return true;
  if (resolution.restrictedToHeadquarters) return false;
  return resolution.eligibleIds.includes(member.userId) || inVotingSpace(member, resolution.branchId, resolution.subspaceId);
}
export const canPropose = (member: Member, branchId: string | null, subspaceId: string | null) =>
  canCreate(member, branchId, subspaceId);
/** The proposer, headquarters and the space's administrators may close early or withdraw. */
export function canManageResolution(resolution: MinutesResolution, member: Member) {
  if (resolution.proposerId === member.userId || isHeadquarters(member)) return true;
  if (resolution.subspaceId) return subspaceAccess(member, resolution.subspaceId) === 'admin';
  if (resolution.branchId) return branchAccess(member, resolution.branchId) === 'admin';
  return false;
}

export interface Tally {
  for: number;
  against: number;
  abstain: number;
  cast: number;
  eligible: number;
  needed: number;
  attendance: number;
  quorumMet: boolean;
  quorumBasis: QuorumBasis;
}
export function tally(resolution: MinutesResolution, eligible: string[]): Tally {
  const counted = resolution.ballots.filter((ballot) => eligible.includes(ballot.userId));
  const count = (choice: VoteChoice) => counted.filter((ballot) => ballot.choice === choice).length;
  const needed = Math.ceil((resolution.quorum / 100) * eligible.length);
  const present = new Set((resolution.attendanceIds || []).filter((id) => eligible.includes(id)));
  for (const proxy of resolution.proxies || [])
    if (eligible.includes(proxy.fromId) && eligible.includes(proxy.toId) && present.has(proxy.toId)) present.add(proxy.fromId);
  const quorumBasis = resolution.quorumBasis || 'ballots';
  const quorumMet = quorumBasis === 'attendance' ? present.size >= needed
    : quorumBasis === 'both' ? counted.length >= needed && present.size >= needed
      : counted.length >= needed;
  return {
    for: count('for'),
    against: count('against'),
    abstain: count('abstain'),
    cast: counted.length,
    eligible: eligible.length,
    needed,
    quorumMet,
    attendance: present.size,
    quorumBasis,
  };
}
export function outcomeOf(resolution: Pick<MinutesResolution, 'majority'>, result: Tally): Outcome {
  if (!result.quorumMet) return 'no_quorum';
  if (resolution.majority === 'unanimous') return result.for === result.eligible ? 'carried' : 'defeated';
  if (resolution.majority === 'two_thirds')
    return result.for > 0 && result.for * 3 >= (result.for + result.against) * 2 ? 'carried' : 'defeated';
  return result.for > result.against ? 'carried' : 'defeated';
}

/** Closes a vote whose deadline passed or whose every eligible voter has voted. Returns null when nothing changes. */
export function settle(resolution: MinutesResolution, workspace: Workspace, now: Date): Partial<MinutesResolution> | null {
  if (resolution.status !== 'open') return null;
  if (resolution.restrictedToHeadquarters ||
    (resolution.branchId && !workspace.branches.some((space) => space.id === resolution.branchId)) ||
    (resolution.subspaceId && !workspace.subspaces?.some((space) => space.id === resolution.subspaceId)))
    return { status: 'closed', outcome: 'no_quorum', closedAt: now.toISOString(), closedEarlyBy: null };
  const eligible = currentEligible(resolution, workspace);
  const result = tally(resolution, eligible);
  const due = new Date(resolution.closesAt).getTime() <= now.getTime();
  const everyone = eligible.length > 0 && result.cast === eligible.length && result.quorumMet;
  if (!due && !everyone) return null;
  return {
    status: 'closed',
    outcome: outcomeOf(resolution, result),
    closedAt: due ? resolution.closesAt : now.toISOString(),
    closedEarlyBy: null,
  };
}

export interface ResolutionInput {
  title: unknown;
  motion: unknown;
  majority: unknown;
  quorum: unknown;
  quorumBasis?: unknown;
  secret: unknown;
  closesAt: unknown;
  branchId?: unknown;
  subspaceId?: unknown;
}
const text = (value: unknown, label: string, max: number) => {
  if (typeof value !== 'string' || !value.trim()) throw new ResolutionError(400, `Please add the ${label}.`);
  if (value.length > max) throw new ResolutionError(400, `The ${label} is too long (${max} characters at most).`);
  return value.trim();
};
/** Validates a new motion. The space itself is checked by the caller against the live workspace. */
export function parseResolution(input: ResolutionInput, now: Date) {
  const title = text(input.title, 'title', 200);
  const motion = text(input.motion, 'motion', 4000);
  if (!(MAJORITIES as readonly unknown[]).includes(input.majority)) throw new ResolutionError(400, 'Choose how the vote is decided.');
  const quorum = Number(input.quorum);
  if (!Number.isInteger(quorum) || quorum < 0 || quorum > 100) throw new ResolutionError(400, 'Quorum must be a whole percentage from 0 to 100.');
  const quorumBasis = input.quorumBasis || 'ballots';
  if (!['ballots', 'attendance', 'both'].includes(String(quorumBasis))) throw new ResolutionError(400, 'Choose how quorum is measured.');
  if (typeof input.secret !== 'boolean') throw new ResolutionError(400, 'Choose a secret or recorded vote.');
  if (typeof input.closesAt !== 'string' || Number.isNaN(Date.parse(input.closesAt)))
    throw new ResolutionError(400, 'Choose when voting closes.');
  const closes = new Date(input.closesAt);
  if (closes.getTime() < now.getTime() + 15 * 60000) throw new ResolutionError(400, 'Voting must stay open for at least 15 minutes.');
  if (closes.getTime() > now.getTime() + MAX_VOTING_DAYS * 86400000)
    throw new ResolutionError(400, `Voting can stay open for ${MAX_VOTING_DAYS} days at most.`);
  return { title, motion, majority: input.majority as Majority, quorum, quorumBasis: quorumBasis as QuorumBasis,
    secret: input.secret, closesAt: closes.toISOString() };
}

/** What one viewer may see: never other people's secret choices, never names outside their view. */
export interface ResolutionView {
  id: string;
  workspaceId: string;
  branchId: string | null;
  subspaceId: string | null;
  deletedSpaceName: string | null;
  title: string;
  motion: string;
  proposer: string;
  majority: Majority;
  quorum: number;
  quorumBasis: QuorumBasis;
  secret: boolean;
  opensAt: string;
  closesAt: string;
  status: ResolutionStatus;
  outcome: Outcome | null;
  closedAt: string | null;
  closedEarly: boolean;
  revision: number;
  eligible: number;
  cast: number;
  needed: number;
  attendance: number;
  checkedIn: boolean;
  proxyFor: { userId: string; name: string }[];
  myProxy: { userId: string; name: string } | null;
  proxyCandidates: { userId: string; name: string }[];
  myChoice: VoteChoice | null;
  canVote: boolean;
  canManage: boolean;
  /** Totals appear only once voting closes, so early results cannot sway later voters. */
  results: { for: number; against: number; abstain: number } | null;
  /** Recorded votes only, after closing, and only names the viewer can already see. */
  voters: Record<VoteChoice, string[]> | null;
  unnamedVoters: number;
}
export function resolutionView(
  resolution: MinutesResolution,
  workspace: Workspace,
  viewerId: string,
  visibleMembers: Pick<Member, 'userId' | 'name'>[]
): ResolutionView {
  const member = membership(workspace, viewerId);
  const eligible = resolution.restrictedToHeadquarters ? resolution.eligibleIds : currentEligible(resolution, workspace);
  const result = tally(resolution, eligible);
  const closed = resolution.status === 'closed';
  const mine = resolution.ballots.find((ballot) => ballot.userId === viewerId);
  const visible = new Map(visibleMembers.map((person) => [person.userId, person.name]));
  const voters: Record<VoteChoice, string[]> = { for: [], against: [], abstain: [] };
  let unnamedVoters = 0;
  if (closed && !resolution.secret)
    for (const ballot of resolution.ballots.filter((entry) => eligible.includes(entry.userId))) {
      const name = ballot.userId === viewerId ? 'You' : visible.get(ballot.userId);
      if (name) voters[ballot.choice].push(name);
      else unnamedVoters++;
    }
  const proposerVisible = resolution.proposerId === viewerId || visible.has(resolution.proposerId);
  const myGrant = (resolution.proxies || []).find((proxy) => proxy.fromId === viewerId);
  const proxyFor = (resolution.proxies || []).filter((proxy) => proxy.toId === viewerId && eligible.includes(proxy.fromId))
    .map((proxy) => ({ userId: proxy.fromId, name: visible.get(proxy.fromId) || 'A member' }));
  return {
    id: resolution.id,
    workspaceId: resolution.workspaceId,
    branchId: resolution.branchId,
    subspaceId: resolution.subspaceId,
    deletedSpaceName: resolution.deletedSpaceName || null,
    title: resolution.title,
    motion: resolution.motion,
    proposer: proposerVisible ? resolution.proposerName : resolution.branchId ? 'A branch member' : 'Headquarters',
    majority: resolution.majority,
    quorum: resolution.quorum,
    quorumBasis: resolution.quorumBasis || 'ballots',
    secret: resolution.secret,
    opensAt: resolution.opensAt,
    closesAt: resolution.closesAt,
    status: resolution.status,
    outcome: resolution.outcome || null,
    closedAt: resolution.closedAt || null,
    closedEarly: !!resolution.closedEarlyBy,
    revision: resolution.revision,
    eligible: result.eligible,
    cast: result.cast,
    needed: result.needed,
    attendance: result.attendance,
    checkedIn: (resolution.attendanceIds || []).includes(viewerId),
    proxyFor,
    myProxy: myGrant ? { userId: myGrant.toId, name: visible.get(myGrant.toId) || 'A member' } : null,
    proxyCandidates: eligible.filter((id) => id !== viewerId && visible.has(id)).map((id) => ({ userId: id, name: visible.get(id)! })),
    myChoice: mine && eligible.includes(viewerId) ? mine.choice : null,
    canVote: resolution.status === 'open' && eligible.includes(viewerId) && !myGrant,
    canManage: !!member && resolution.status === 'open' && canManageResolution(resolution, member),
    results: closed ? { for: result.for, against: result.against, abstain: result.abstain } : null,
    voters: closed && !resolution.secret ? voters : null,
    unnamedVoters,
  };
}

/** Records a vote (or a changed vote) and closes the motion if that was the last one needed. */
export function castVote(
  resolution: MinutesResolution,
  workspace: Workspace,
  userId: string,
  choice: unknown,
  now: Date,
  forUserId = userId
): MinutesResolution {
  if (resolution.status !== 'open' || new Date(resolution.closesAt).getTime() <= now.getTime())
    throw new ResolutionError(409, 'Voting has closed.');
  if (!(VOTE_CHOICES as readonly unknown[]).includes(choice)) throw new ResolutionError(400, 'Vote for, against or abstain.');
  const eligible = currentEligible(resolution, workspace);
  if (!eligible.includes(userId) || !eligible.includes(forUserId)) throw new ResolutionError(403, 'You are not eligible to vote on this motion.');
  if (forUserId === userId && (resolution.proxies || []).some((grant) => grant.fromId === userId))
    throw new ResolutionError(409, 'Revoke your proxy before voting yourself.');
  if (forUserId !== userId && !(resolution.proxies || []).some((grant) => grant.fromId === forUserId && grant.toId === userId))
    throw new ResolutionError(403, 'This person has not appointed you as their proxy.');
  const at = now.toISOString();
  const next: MinutesResolution = {
    ...resolution,
    ballots: [...resolution.ballots.filter((ballot) => ballot.userId !== forUserId), { userId: forUserId, choice: choice as VoteChoice, at, castById: userId }],
    updatedAt: at,
    revision: resolution.revision + 1,
  };
  return { ...next, ...(settle(next, workspace, now) || {}) };
}
export function checkIn(resolution: MinutesResolution, workspace: Workspace, userId: string, now: Date): MinutesResolution {
  if (resolution.status !== 'open' || new Date(resolution.closesAt).getTime() <= now.getTime()) throw new ResolutionError(409, 'Voting has closed.');
  if (!currentEligible(resolution, workspace).includes(userId)) throw new ResolutionError(403, 'You are not eligible for this vote.');
  const at = now.toISOString();
  const next = { ...resolution, attendanceIds: Array.from(new Set([...(resolution.attendanceIds || []), userId])), updatedAt: at, revision: resolution.revision + 1 };
  return { ...next, ...(settle(next, workspace, now) || {}) };
}
export function delegateVote(resolution: MinutesResolution, workspace: Workspace, fromId: string, toId: string, now: Date): MinutesResolution {
  if (resolution.status !== 'open' || new Date(resolution.closesAt).getTime() <= now.getTime()) throw new ResolutionError(409, 'Voting has closed.');
  const eligible = currentEligible(resolution, workspace);
  if (fromId === toId || !eligible.includes(fromId) || !eligible.includes(toId)) throw new ResolutionError(400, 'Choose another eligible voter as your proxy.');
  if (resolution.ballots.some((ballot) => ballot.userId === fromId)) throw new ResolutionError(409, 'A ballot has already been cast for you.');
  const at = now.toISOString();
  return { ...resolution, proxies: [...(resolution.proxies || []).filter((grant) => grant.fromId !== fromId), { fromId, toId, at }], updatedAt: at, revision: resolution.revision + 1 };
}
export function revokeProxy(resolution: MinutesResolution, fromId: string, now: Date): MinutesResolution {
  if (resolution.status !== 'open' || new Date(resolution.closesAt).getTime() <= now.getTime()) throw new ResolutionError(409, 'Voting has closed.');
  const at = now.toISOString();
  return { ...resolution, proxies: (resolution.proxies || []).filter((grant) => grant.fromId !== fromId),
    ballots: resolution.ballots.filter((ballot) => ballot.userId !== fromId || ballot.castById === fromId), updatedAt: at, revision: resolution.revision + 1 };
}
export function closeEarly(resolution: MinutesResolution, workspace: Workspace, member: Member, now: Date): MinutesResolution {
  if (resolution.status !== 'open') throw new ResolutionError(409, 'Voting has already closed.');
  if (!canManageResolution(resolution, member)) throw new ResolutionError(403, 'Only the proposer or an administrator can close this vote.');
  const at = now.toISOString();
  return {
    ...resolution,
    status: 'closed',
    outcome: outcomeOf(resolution, tally(resolution, currentEligible(resolution, workspace))),
    closedAt: at,
    closedEarlyBy: member.userId,
    updatedAt: at,
    revision: resolution.revision + 1,
  };
}
export function withdraw(resolution: MinutesResolution, member: Member, now: Date): MinutesResolution {
  if (resolution.status !== 'open') throw new ResolutionError(409, 'Only an open vote can be withdrawn.');
  if (!canManageResolution(resolution, member)) throw new ResolutionError(403, 'Only the proposer or an administrator can withdraw this vote.');
  const at = now.toISOString();
  return { ...resolution, status: 'withdrawn', outcome: null, closedAt: at, updatedAt: at, revision: resolution.revision + 1 };
}

/** A plain-language account of the result, used for the record that minutes it. */
export function resultSentence(view: ResolutionView) {
  if (view.status === 'withdrawn') return 'Withdrawn before voting closed.';
  if (!view.results || !view.outcome) return 'Voting is still open.';
  const { for: yes, against, abstain } = view.results;
  const counts = `${yes} for, ${against} against, ${abstain} ${abstain === 1 ? 'abstention' : 'abstentions'}`;
  const rule = `${majorityLabels[view.majority].toLowerCase()}${view.quorum ? `, quorum ${view.quorum}%` : ''}`;
  if (view.outcome === 'no_quorum')
    return `No quorum: ${view.cast} voted, ${view.attendance} checked in, and ${view.needed} were needed by ${view.quorumBasis} (${counts}).`;
  return `${outcomeLabels[view.outcome]} (${counts}; ${rule}; ${view.cast} of ${view.eligible} eligible people voted).`;
}
