import type { NextApiRequest, NextApiResponse } from 'next';
import { createHash } from 'crypto';
import CalendarFeedModel from '@/models/MinutesCalendarFeed';
import WorkspaceModel from '@/models/MinutesWorkspace';
import RecordModel from '@/models/MinutesRecord';
import ProgressModel from '@/models/MinutesTaskProgress';
import GoalModel from '@/models/MinutesGoal';
import ResolutionModel from '@/models/MinutesResolution';
import { connectToDatabase } from '@/utils/db';
import { appOrigin } from '@/lib/auth/config';
import { canRead, membership, readableRecordsFilter } from '@/lib/minutes/permissions';
import { canReadGoal, type MinutesGoal } from '@/lib/minutes/goals';
import { canReadResolution, resolutionView, settle, type MinutesResolution } from '@/lib/minutes/resolutions';
import { workspaceForMember } from '@/lib/minutes/spaces';
import { buildCalendar, collectCalendarEvents } from '@/lib/minutes/calendar';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';

// Calendar apps poll every few hours; a leaked link should not become a fast scraping tool.
const recent = new Map<string, number[]>();
function limited(key: string) {
  const now = Date.now();
  const hits = (recent.get(key) || []).filter((time) => now - time < 3600000);
  hits.push(now);
  recent.set(key, hits);
  if (recent.size > 5000) recent.clear();
  return hits.length > 60;
}

/**
 * The private calendar feed. The secret in the link is the only credential, so it is long, stored
 * only as a hash, and every request re-applies the person's current permissions.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).end();
  }
  const token = String(req.query.token || '').replace(/\.ics$/, '');
  if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !process.env.MONGODB_URI) return res.status(404).end();
  const tokenHash = createHash('sha256').update(token).digest('hex');
  if (limited(tokenHash)) return res.status(429).setHeader('Retry-After', '3600').end();
  try {
    await connectToDatabase();
    const feed = (await CalendarFeedModel.findOne({ tokenHash }).lean()) as { userId: string; lastUsedAt?: string | null } | null;
    if (!feed) return res.status(404).end();
    const userId = feed.userId;
    const workspaces = (await WorkspaceModel.find({ 'members.userId': userId }).lean()) as unknown as Workspace[];
    const spaces = workspaces.map((workspace) => ({ workspace, member: membership(workspace, userId)! }));
    const records: MinutesRecord[] = [];
    for (const { workspace, member } of spaces) {
      const found = (await RecordModel.find({ ...readableRecordsFilter(workspace.id, member), publication: { $ne: 'archived' } })
        .select('-history')
        .sort({ date: -1 })
        .limit(500)
        .lean()) as unknown as MinutesRecord[];
      records.push(...found.filter((record) => canRead(record, member)));
    }
    const progress = (await ProgressModel.find({ userId, recordId: { $in: records.map((record) => record.id) } })
      .select('recordId actionId userId done -_id')
      .lean()) as unknown as { recordId: string; actionId: string; userId: string; done: boolean }[];
    const ids = workspaces.map((workspace) => workspace.id);
    const goals = ((await GoalModel.find({ workspaceId: { $in: ids }, status: 'active' }).lean()) as unknown as MinutesGoal[]).filter((goal) => {
      const entry = spaces.find((space) => space.workspace.id === goal.workspaceId);
      return !!entry && canReadGoal(goal, entry.member);
    });
    const now = new Date();
    const resolutions = ((await ResolutionModel.find({ workspaceId: { $in: ids }, status: 'open' }).lean()) as unknown as MinutesResolution[]).flatMap(
      (resolution) => {
        const entry = spaces.find((space) => space.workspace.id === resolution.workspaceId);
        if (!entry || !canReadResolution(resolution, entry.member)) return [];
        const current = { ...resolution, ...(settle(resolution, entry.workspace, now) || {}) };
        return [resolutionView(current, entry.workspace, userId, workspaceForMember(entry.workspace, userId).members)];
      }
    );
    const name = spaces[0]?.member.name || 'you';
    const events = collectCalendarEvents({
      userId,
      origin: appOrigin(),
      today: now.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' }),
      spaces,
      records,
      progress,
      resolutions,
      goals,
    });
    if (!feed.lastUsedAt || now.getTime() - new Date(feed.lastUsedAt).getTime() > 3600000)
      await CalendarFeedModel.updateOne({ tokenHash }, { $set: { lastUsedAt: now.toISOString() } });
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="minutes.ics"');
    return res.status(200).send(buildCalendar(`Minutes — ${name}`, events, now));
  } catch (error) {
    console.error('Minutes calendar error:', error instanceof Error ? error.name : 'Unknown error');
    return res.status(500).end();
  }
}
