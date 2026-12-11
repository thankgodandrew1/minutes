import { randomUUID } from 'node:crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import WorkspaceModel from '@/models/MinutesWorkspace';
import { OperatorCase } from '@/models/MinutesOperator';
import { notifyCustomer, notifyTeam } from '@/lib/operator/supportMail';
import {
  authenticated,
  apiError,
  HttpError,
  methodNotAllowed,
} from '@/lib/minutes/server';

const pageSize = 20;
const categories = ['bug', 'account', 'billing', 'idea', 'other'] as const;

function textField(value: unknown, label: string, max: number) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
    throw new HttpError(400, `${label} must be 1–${max} characters.`);
  return value.trim();
}

function customerView(row: Record<string, unknown>, detail = false) {
  const notes = Array.isArray(row.notes)
    ? row.notes.filter(
        (note): note is Record<string, unknown> =>
          !!note && typeof note === 'object' && note.visibility === 'customer'
      )
    : [];
  return {
    id: row.id,
    title: row.title,
    category: row.category || 'other',
    workspaceId: row.workspaceId || null,
    status: row.status,
    unreadCount: row.unreadCount || 0,
    resolvedAt: row.resolvedAt || null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...(detail
      ? {
          messages: notes.map(({ at, authorType, text }) => ({
            at,
            authorType,
            text,
          })),
        }
      : {}),
  };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const user = await authenticated(req, res);
    if (req.method === 'GET') {
      if (typeof req.query.id === 'string') {
        const filter = { id: req.query.id, reporterId: user.id };
        if (typeof req.query.since === 'string') {
          const since = new Date(req.query.since);
          if (!Number.isNaN(since.getTime())) {
            const current = await OperatorCase.findOne(filter)
              .select('updatedAt -_id')
              .lean();
            if (!current || Array.isArray(current))
              throw new HttpError(404, 'Case not found.');
            if (new Date(current.updatedAt).getTime() <= since.getTime())
              return res.json({ unchanged: true });
          }
        }
        const row = await OperatorCase.findOne(filter).select('-_id').lean();
        if (!row || Array.isArray(row))
          throw new HttpError(404, 'Case not found.');
        return res.json({ case: customerView(row, true) });
      }
      const pageValue = Number(req.query.page || 1);
      const page =
        Number.isInteger(pageValue) && pageValue > 0 && pageValue <= 10000
          ? pageValue
          : 1;
      const filter = { reporterId: user.id };
      const [rows, total, unreadCases] = await Promise.all([
        OperatorCase.find(filter)
          .sort({ updatedAt: -1, id: -1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize)
          .select(
            'id title category workspaceId status unreadCount resolvedAt createdAt updatedAt -_id'
          )
          .lean(),
        OperatorCase.countDocuments(filter),
        OperatorCase.countDocuments({
          reporterId: user.id,
          unreadCount: { $gt: 0 },
        }),
      ]);
      return res.json({
        rows: rows.map((row) => customerView(row)),
        total,
        unreadCases,
        page,
        pageSize,
      });
    }
    if (req.method === 'POST') {
      const title = textField(req.body?.title, 'Title', 160);
      const note = textField(req.body?.message, 'Description', 2000);
      const category = categories.includes(req.body?.category)
        ? req.body.category
        : 'other';
      const workspaceId = req.body?.workspaceId
        ? textField(req.body.workspaceId, 'Workspace', 100)
        : null;
      if (
        workspaceId &&
        !(await WorkspaceModel.exists({
          id: workspaceId,
          'members.userId': user.id,
        }))
      )
        throw new HttpError(404, 'Workspace not found.');
      const since = new Date(Date.now() - 24 * 60 * 60_000);
      if (
        (await OperatorCase.countDocuments({
          reporterId: user.id,
          createdAt: { $gte: since },
        })) >= 10
      )
        throw new HttpError(
          429,
          'You have reached today’s support request limit.'
        );
      const now = new Date();
      const id = randomUUID();
      await OperatorCase.create({
        id,
        title,
        source: 'customer',
        category,
        workspaceId,
        accountId: user.id,
        reporterId: user.id,
        reporterName: user.name,
        reporterEmail: user.email,
        status: 'open',
        priority: 'normal',
        assigneeId: null,
        unreadCount: 0,
        notes: [
          {
            at: now,
            authorId: user.id,
            authorType: 'customer',
            visibility: 'customer',
            text: note,
          },
        ],
        createdAt: now,
        updatedAt: now,
      });
      await Promise.allSettled([
        notifyTeam(id, title, 'new'),
        notifyCustomer(id, user.email, title, 'received'),
      ]);
      return res.status(201).json({ id });
    }
    if (req.method === 'PATCH') {
      const id = textField(req.body?.id, 'Case ID', 100);
      if (req.body?.action === 'read') {
        const result = await OperatorCase.updateOne(
          { id, reporterId: user.id },
          { $set: { unreadCount: 0 } }
        );
        if (!result.matchedCount) throw new HttpError(404, 'Case not found.');
        return res.json({ ok: true });
      }
      const note = textField(req.body?.message, 'Reply', 2000);
      const row = await OperatorCase.findOne({ id, reporterId: user.id });
      if (!row) throw new HttpError(404, 'Case not found.');
      if (row.notes.length >= 500)
        throw new HttpError(
          409,
          'This conversation is full. Open a new request.'
        );
      if (
        row.notes.filter(
          (item: { authorType?: string; at?: Date }) =>
            item.authorType === 'customer' &&
            item.at &&
            new Date(item.at).getTime() >= Date.now() - 24 * 60 * 60_000
        ).length >= 30
      )
        throw new HttpError(429, 'Please wait before sending more replies.');
      await OperatorCase.updateOne(
        { id, reporterId: user.id },
        {
          $set: {
            status: 'open',
            resolvedAt: null,
            resolvedBy: null,
            updatedAt: new Date(),
          },
          $push: {
            notes: {
              at: new Date(),
              authorId: user.id,
              authorType: 'customer',
              visibility: 'customer',
              text: note,
            },
          },
        }
      );
      await notifyTeam(id, row.title, 'reply', row.assigneeId).catch(() => {});
      return res.json({ ok: true });
    }
    return methodNotAllowed(res, ['GET', 'POST', 'PATCH']);
  } catch (error) {
    return apiError(res, error);
  }
}
