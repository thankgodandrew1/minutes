import { randomUUID } from 'crypto';
import { sendAuthEmail } from '@/lib/auth/email';
import { appOrigin, emailConfigured } from '@/lib/auth/config';
import NoticeModel from '@/models/MinutesNotice';
import PreferenceModel from '@/models/MinutesPreference';
import { noticeEmail, recipients, type NoticeInput } from './notices';
import type { Workspace } from './types';

/**
 * Records a notice for each recipient and emails those who have not turned record emails off.
 * Never throws: the action that caused it has already happened, and the notice is a courtesy.
 */
export async function sendNotices(
  workspace: Pick<Workspace, 'id' | 'name' | 'members'>,
  recipientIds: (string | null | undefined)[],
  notice: Omit<NoticeInput, 'workspaceId' | 'workspaceName'>
) {
  try {
    // Only current members hear about a workspace.
    const people = recipients(recipientIds, notice.actorId).filter((id) => workspace.members.some((person) => person.userId === id));
    if (!people.length) return 0;
    const full: NoticeInput = { ...notice, workspaceId: workspace.id, workspaceName: workspace.name };
    const createdAt = new Date();
    await NoticeModel.insertMany(people.map((userId) => ({ ...full, id: randomUUID(), userId, createdAt, readAt: null })));
    if (!emailConfigured()) return people.length;
    const optedOut = new Set(
      ((await PreferenceModel.find({ userId: { $in: people }, reviewEmails: false }).select('userId -_id').lean()) as unknown as { userId: string }[]).map(
        (entry) => entry.userId
      )
    );
    const url = full.kind.startsWith('agenda_')
      ? `${appOrigin()}/?workspaceId=${encodeURIComponent(workspace.id)}&view=agenda`
      : `${appOrigin()}/?workspaceId=${encodeURIComponent(workspace.id)}${full.recordId ? `&recordId=${encodeURIComponent(full.recordId)}` : ''}`;
    const results = await Promise.allSettled(
      workspace.members
        .filter((person) => people.includes(person.userId) && !optedOut.has(person.userId) && person.email)
        .map((person) => sendAuthEmail({ to: person.email, ...noticeEmail({ recipientName: person.name || 'there', notice: full, url }) }))
    );
    const failed = results.filter((result) => result.status === 'rejected');
    if (failed.length) console.error('Minutes record email failed:', failed.length, (failed[0] as PromiseRejectedResult).reason?.name || 'Error');
    return people.length;
  } catch (error) {
    console.error('Minutes notice failed:', error instanceof Error ? error.name : 'Error');
    return 0;
  }
}
