import type { NextApiRequest, NextApiResponse } from 'next';
import WorkspaceModel from '@/models/MinutesWorkspace';
import RecordModel from '@/models/MinutesRecord';
import AttachmentModel from '@/models/MinutesAttachment';
import QuoteModel from '@/models/MinutesQuote';
import FavoriteModel from '@/models/MinutesFavorite';
import {
  authenticated,
  apiError,
  HttpError,
  methodNotAllowed,
  scopedWorkspace,
} from '@/lib/minutes/server';
import { canRead, membership } from '@/lib/minutes/permissions';
import { MEDIA_MIME } from '@/lib/minutes/attachments';
import { FavoriteError, parseFavoriteKind } from '@/lib/minutes/favorites';
import { likeSummaries } from '@/lib/minutes/favoritesServer';
import type { MinutesRecord, Workspace } from '@/lib/minutes/types';

type Attachment = {
  id: string;
  workspaceId: string;
  recordId: string;
  filename: string;
  mime: string;
  caption?: string;
  createdAt: string;
};
type Quote = {
  id: string;
  workspaceId: string;
  text: string;
  attribution: string;
  startAt: string;
  endAt: string;
  status: string;
};

/** A memory is a shared photo or video on a record the person can still read. */
async function readableMemory(
  id: string,
  workspace: Workspace,
  userId: string
) {
  const attachment = (await AttachmentModel.findOne({
    id,
    workspaceId: workspace.id,
    shareInMemories: true,
    mime: { $in: MEDIA_MIME },
  }).lean()) as unknown as Attachment | null;
  if (!attachment) return null;
  const record = (await RecordModel.findOne({
    id: attachment.recordId,
    workspaceId: workspace.id,
  }).lean()) as unknown as MinutesRecord | null;
  const member = membership(workspace, userId);
  return record && member && canRead(record, member) ? attachment : null;
}
/** Members see a quote while it is showing; the owner also sees scheduled ones. */
async function visibleQuote(id: string, workspace: Workspace, userId: string) {
  const quote = (await QuoteModel.findOne({
    id,
    workspaceId: workspace.id,
    status: 'scheduled',
  }).lean()) as unknown as Quote | null;
  if (!quote) return null;
  const now = new Date().toISOString();
  const owner = membership(workspace, userId)?.role === 'owner';
  return (quote.startAt <= now && quote.endAt > now) ||
    (owner && quote.endAt > now)
    ? quote
    : null;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await authenticated(req, res);
    if (req.method === 'GET') {
      // Your favorites across every workspace you still belong to, still readable by you.
      const rows = (await FavoriteModel.find({ userId: user.id })
        .sort({ createdAt: -1 })
        .lean()) as unknown as {
        kind: string;
        itemId: string;
        workspaceId: string;
        createdAt: string;
      }[];
      const workspaces = (await WorkspaceModel.find({
        'members.userId': user.id,
      }).lean()) as unknown as Workspace[];
      const byWorkspace = new Map(workspaces.map((space) => [space.id, space]));
      const savedAt = new Map(rows.map((row) => [row.itemId, row.createdAt]));
      const memoryIds = rows
        .filter(
          (row) => row.kind === 'memory' && byWorkspace.has(row.workspaceId)
        )
        .map((row) => row.itemId);
      const quoteIds = rows
        .filter(
          (row) => row.kind === 'quote' && byWorkspace.has(row.workspaceId)
        )
        .map((row) => row.itemId);
      const attachments = (await AttachmentModel.find({
        id: { $in: memoryIds },
        shareInMemories: true,
        mime: { $in: MEDIA_MIME },
      })
        .select('id workspaceId recordId filename mime caption createdAt -_id')
        .lean()) as unknown as Attachment[];
      const records = (await RecordModel.find({
        id: { $in: attachments.map((item) => item.recordId) },
      }).lean()) as unknown as MinutesRecord[];
      const memories = attachments.flatMap((item) => {
        const space = byWorkspace.get(item.workspaceId);
        const record = records.find(
          (entry) =>
            entry.id === item.recordId && entry.workspaceId === item.workspaceId
        );
        const member = space && membership(space, user.id);
        if (!space || !record || !member || !canRead(record, member)) return [];
        return [
          {
            id: item.id,
            recordId: record.id,
            workspaceId: space.id,
            workspaceName: space.name,
            recordTitle: record.title,
            recordDate: record.date,
            filename: item.filename,
            mime: item.mime,
            caption: item.caption || '',
            savedAt: savedAt.get(item.id),
          },
        ];
      });
      // Saved quotes stay in favorites after their showing window ends; cancelled ones do not.
      const quotes = (
        (await QuoteModel.find({ id: { $in: quoteIds }, status: 'scheduled' })
          .select('id workspaceId text attribution startAt endAt -_id')
          .lean()) as unknown as Quote[]
      )
        .filter((quote) => byWorkspace.has(quote.workspaceId))
        .map((quote) => ({
          ...quote,
          workspaceName: byWorkspace.get(quote.workspaceId)!.name,
          savedAt: savedAt.get(quote.id),
        }));
      const memoryLikes = await likeSummaries(
        'memory',
        memories,
        user.id,
        byWorkspace
      );
      const quoteLikes = await likeSummaries(
        'quote',
        quotes,
        user.id,
        byWorkspace
      );
      const newest = (a: { savedAt?: string }, b: { savedAt?: string }) =>
        (b.savedAt || '').localeCompare(a.savedAt || '');
      return res.json({
        memories: memories
          .map((item) => ({ ...item, likes: memoryLikes.get(item.id) }))
          .sort(newest),
        quotes: quotes
          .map((quote) => ({ ...quote, likes: quoteLikes.get(quote.id) }))
          .sort(newest),
      });
    }
    if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);
    const { workspace } = await scopedWorkspace(req.body.workspaceId, user.id);
    const kind = parseFavoriteKind(req.body.kind);
    if (typeof req.body.itemId !== 'string' || req.body.itemId.length > 100)
      throw new HttpError(400, 'Invalid item.');
    if (typeof req.body.favorite !== 'boolean')
      throw new HttpError(400, 'Say whether to add or remove the favorite.');
    const itemId: string = req.body.itemId;
    const visible =
      kind === 'memory'
        ? await readableMemory(itemId, workspace, user.id)
        : await visibleQuote(itemId, workspace, user.id);
    if (req.body.favorite) {
      if (!visible)
        throw new HttpError(
          404,
          kind === 'memory' ? 'Memory not found.' : 'Quote not found.'
        );
      await FavoriteModel.updateOne(
        { kind, itemId, userId: user.id },
        {
          $setOnInsert: {
            workspaceId: workspace.id,
            createdAt: new Date().toISOString(),
          },
        },
        { upsert: true }
      );
    } else {
      // Removing your own favorite always works, even after the item is no longer visible.
      await FavoriteModel.deleteOne({
        kind,
        itemId,
        userId: user.id,
        workspaceId: workspace.id,
      });
    }
    const likes = visible
      ? (
          await likeSummaries(
            kind,
            [{ id: itemId, workspaceId: workspace.id }],
            user.id,
            new Map([[workspace.id, workspace]])
          )
        ).get(itemId)
      : { count: 0, liked: false, names: [], others: 0 };
    return res.json({ kind, itemId, likes });
  } catch (error) {
    if (error instanceof FavoriteError)
      return res.status(400).json({ error: error.message });
    return apiError(res, error);
  }
}
