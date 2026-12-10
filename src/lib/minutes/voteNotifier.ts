import { sendAuthEmail } from '@/lib/auth/email';
import { appOrigin, emailConfigured } from '@/lib/auth/config';
import PreferenceModel from '@/models/MinutesPreference';
import type { MinutesResolution } from './resolutions';
import type { Workspace } from './types';
import { proxyAppointedEmail, voteOpenedEmail } from './voteEmails';

/** Where a vote belongs, in the words its own voters use. */
function placeName(resolution: Pick<MinutesResolution, 'branchId' | 'subspaceId'>, workspace: Workspace) {
  if (resolution.subspaceId) return workspace.subspaces?.find((space) => space.id === resolution.subspaceId)?.name || 'your subspace';
  if (resolution.branchId) return workspace.branches.find((branch) => branch.id === resolution.branchId)?.name || 'your branch';
  return workspace.kind === 'group' ? 'the whole group' : 'the whole organization';
}
/**
 * Emails people about a vote. Failures are logged by type only and never undo the vote itself:
 * the in-app notification centre still shows it.
 */
async function deliver(
  resolution: MinutesResolution,
  workspace: Workspace,
  recipientIds: string[],
  build: (context: Parameters<typeof voteOpenedEmail>[0] & Parameters<typeof proxyAppointedEmail>[0]) => { subject: string; text: string; html: string },
  extra: { proposerName?: string; fromName?: string }
) {
  if (!emailConfigured() || !recipientIds.length) return 0;
  const optedOut = new Set(
    ((await PreferenceModel.find({ userId: { $in: recipientIds }, voteEmails: false }).select('userId -_id').lean()) as unknown as { userId: string }[]).map(
      (entry) => entry.userId
    )
  );
  const people = workspace.members.filter((person) => recipientIds.includes(person.userId) && !optedOut.has(person.userId) && person.email);
  const url = `${appOrigin()}/?workspaceId=${encodeURIComponent(workspace.id)}&view=votes`;
  const results = await Promise.allSettled(
    people.map((person) =>
      sendAuthEmail({
        to: person.email,
        ...build({
          recipientName: person.name || 'there',
          workspaceName: workspace.name,
          placeName: placeName(resolution, workspace),
          title: resolution.title,
          motion: resolution.motion,
          closesAt: resolution.closesAt,
          url,
          proposerName: extra.proposerName || resolution.proposerName,
          fromName: extra.fromName || 'A member',
        }),
      })
    )
  );
  const failed = results.filter((result) => result.status === 'rejected');
  if (failed.length) console.error('Minutes vote email failed:', failed.length, (failed[0] as PromiseRejectedResult).reason?.name || 'Error');
  return results.length - failed.length;
}
/** Everyone who can vote, except the person who proposed it. */
export function emailVoteOpened(resolution: MinutesResolution, workspace: Workspace) {
  return deliver(
    resolution,
    workspace,
    resolution.eligibleIds.filter((id) => id !== resolution.proposerId),
    voteOpenedEmail,
    { proposerName: resolution.proposerName }
  ).catch(() => 0);
}
/** The person asked to cast someone else's vote. */
export function emailProxyAppointed(resolution: MinutesResolution, workspace: Workspace, fromId: string, toId: string) {
  const from = workspace.members.find((person) => person.userId === fromId);
  return deliver(resolution, workspace, [toId], proxyAppointedEmail, { fromName: from?.name || 'A member' }).catch(() => 0);
}
