import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import QuoteModel from '@/models/MinutesQuote';
import { authenticated, apiError, HttpError, methodNotAllowed, scopedWorkspace } from '@/lib/minutes/server';
import { stringField } from '@/lib/minutes/validation';
import { likeSummaries } from '@/lib/minutes/favoritesServer';
function instant(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) || Number.isNaN(Date.parse(value)))
    throw new HttpError(400, 'Choose a valid date and time.');
  return value;
}
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const user = await authenticated(req, res);
    if (!['GET', 'POST', 'PATCH'].includes(req.method || '')) return methodNotAllowed(res, ['GET', 'POST', 'PATCH']);
    const { workspace, member } = await scopedWorkspace(req.method === 'GET' ? req.query.workspaceId : req.body.workspaceId, user.id);
    const now = new Date().toISOString();
    if (req.method === 'GET') {
      const active = await QuoteModel.find({ workspaceId: workspace.id, status: 'scheduled', startAt: { $lte: now }, endAt: { $gt: now } })
        .select('id text attribution startAt endAt -_id').sort({ startAt: -1 }).limit(5).lean();
      const scheduled = member.role === 'owner'
        ? await QuoteModel.find({ workspaceId: workspace.id, status: 'scheduled', endAt: { $gt: now } }).select('id text attribution startAt endAt -_id').sort({ startAt: 1 }).limit(25).lean()
        : [];
      const all = [...active, ...scheduled] as unknown as { id: string }[];
      const likes = await likeSummaries('quote', all.map((quote) => ({ id: quote.id, workspaceId: workspace.id })), user.id,
        new Map([[workspace.id, workspace]]));
      const withLikes = (list: unknown[]) => (list as { id: string }[]).map((quote) => ({ ...quote, likes: likes.get(quote.id) }));
      return res.json({ active: withLikes(active), scheduled: withLikes(scheduled) });
    }
    if (member.role !== 'owner') throw new HttpError(403, 'Only the workspace owner can schedule quotes.');
    if (req.method === 'PATCH') {
      if (typeof req.body.id !== 'string' || req.body.id.length > 100) throw new HttpError(400, 'Invalid quote.');
      const updated = await QuoteModel.updateOne({ id: req.body.id, workspaceId: workspace.id, status: 'scheduled' }, { $set: { status: 'cancelled' } });
      if (!updated.modifiedCount) throw new HttpError(404, 'Quote not found.');
      return res.json({ cancelled: req.body.id });
    }
    const text = stringField(req.body.text, 'quote', 1000, true);
    const attribution = stringField(req.body.attribution || '', 'attribution', 200);
    const startAt = instant(req.body.startAt);
    const endAt = instant(req.body.endAt);
    if (endAt <= startAt || Date.parse(endAt) - Date.parse(startAt) > 366 * 86400000)
      throw new HttpError(400, 'End time must follow start time by no more than one year.');
    const quote = await QuoteModel.create({ id: randomUUID(), workspaceId: workspace.id, ownerId: user.id,
      text, attribution, startAt, endAt, createdAt: now, status: 'scheduled' });
    return res.status(201).json({ quote: { id: quote.id, text, attribution, startAt, endAt } });
  } catch (error) { return apiError(res, error); }
}
