import { randomUUID } from 'node:crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import mongoose from 'mongoose';
import { appOrigin, emailConfigured } from '@/lib/auth/config';
import { clientAddress } from '@/lib/auth/clientAddress';
import { apiError, HttpError, methodNotAllowed } from '@/lib/minutes/server';
import { connectToDatabase } from '@/utils/db';
import {
  OperatorCase,
  OperatorGuestLink,
  OperatorGuestRequest,
} from '@/models/MinutesOperator';
import {
  guestLink,
  notifyCustomer,
  notifyTeam,
  queueMail,
  supportHash,
  supportToken,
} from '@/lib/operator/supportMail';

const categories = ['bug', 'account', 'billing', 'idea', 'other'];
function field(value: unknown, label: string, max: number) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
    throw new HttpError(400, `${label} must be 1–${max} characters.`);
  return value.trim();
}
function sameOrigin(req: NextApiRequest) {
  if (
    req.headers.origin !== appOrigin() ||
    !req.headers['content-type']?.startsWith('application/json')
  )
    throw new HttpError(403, 'Request origin is not allowed.');
}
function view(row: {
  id: string;
  title: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  notes: Array<{
    at: Date;
    authorType: string;
    visibility: string;
    text: string;
  }>;
}) {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    messages: row.notes
      .filter((note) => note.visibility === 'customer')
      .map(({ at, authorType, text }) => ({ at, authorType, text })),
  };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    if (!['GET', 'POST', 'PATCH'].includes(req.method || ''))
      return methodNotAllowed(res, ['GET', 'POST', 'PATCH']);
    if (req.method !== 'GET') sameOrigin(req);
    await connectToDatabase();
    if (req.method === 'POST' && req.body?.action === 'request') {
      if (!emailConfigured())
        throw new HttpError(503, 'Support email is temporarily unavailable.');
      const email = field(req.body.email, 'Email', 320).toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
        throw new HttpError(400, 'Enter a valid email address.');
      const name = field(req.body.name, 'Name', 100);
      const title = field(req.body.title, 'Title', 160);
      const message = field(req.body.message, 'Description', 2000);
      const category = categories.includes(req.body.category)
        ? req.body.category
        : 'account';
      const addressHash = supportHash(
        clientAddress(req.socket.remoteAddress, req.headers['x-forwarded-for'])
      );
      const emailHash = supportHash(email);
      const hour = new Date(Date.now() - 60 * 60_000);
      const day = new Date(Date.now() - 24 * 60 * 60_000);
      if (
        (await OperatorGuestRequest.countDocuments({
          emailHash,
          createdAt: { $gte: hour },
        })) >= 3 ||
        (await OperatorGuestRequest.countDocuments({
          addressHash,
          createdAt: { $gte: day },
        })) >= 6
      )
        throw new HttpError(429, 'Too many requests. Please try again later.');
      const token = supportToken();
      await OperatorGuestRequest.create({
        tokenHash: supportHash(token),
        caseId: randomUUID(),
        addressHash,
        emailHash,
        email,
        name,
        title,
        message,
        category,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
      });
      await queueMail(
        email,
        'Confirm your Minutes support request',
        'Confirm your request',
        'Open this link within 24 hours to confirm your email and send your request to Minutes support.',
        `${appOrigin()}/support/guest?verify=${encodeURIComponent(token)}`,
        'Confirm request'
      );
      return res.json({ ok: true });
    }
    if (req.method === 'POST' && req.body?.action === 'verify') {
      const token = field(req.body.token, 'Verification link', 100);
      const pending =
        (await OperatorGuestRequest.findOneAndUpdate(
          {
            tokenHash: supportHash(token),
            expiresAt: { $gt: new Date() },
            verifiedAt: null,
          },
          { $set: { verifiedAt: new Date() } },
          { new: true }
        )) ||
        (await OperatorGuestRequest.findOne({
          tokenHash: supportHash(token),
          expiresAt: { $gt: new Date() },
        }));
      if (!pending)
        throw new HttpError(
          400,
          'This link expired or was already used. Please send a new request.'
        );
      const account = await mongoose.connection
        .db!.collection('minutes_auth_users')
        .findOne(
          { email: pending.email, emailVerified: true },
          { projection: { _id: 1, name: 1 } }
        );
      const id = pending.caseId;
      const now = new Date();
      const creation = await OperatorCase.updateOne(
        { id },
        {
          $setOnInsert: {
            id,
            title: pending.title,
            source: 'guest',
            category: pending.category,
            accountId: account?._id ? String(account._id) : null,
            reporterId: account?._id ? String(account._id) : null,
            reporterName: account?.name || pending.name,
            reporterEmail: pending.email,
            guestEmail: pending.email,
            status: 'open',
            priority: 'normal',
            assigneeId: null,
            notes: [
              {
                at: now,
                authorType: 'customer',
                visibility: 'customer',
                text: pending.message,
              },
            ],
            createdAt: now,
            updatedAt: now,
          },
        },
        { upsert: true }
      );
      const url = await guestLink(id, pending.email);
      if (creation.upsertedCount) {
        // The first confirmation announces the case; later uses of the link only renew access.
        await Promise.allSettled([
          notifyTeam(id, pending.title, 'new'),
          notifyCustomer(id, pending.email, pending.title, 'received', true),
        ]);
      }
      return res.status(201).json({ url });
    }
    const token = req.method === 'GET' ? req.query.token : req.body?.token;
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token))
      throw new HttpError(401, 'This access link is invalid.');
    const link = await OperatorGuestLink.findOne({
      tokenHash: supportHash(token),
      expiresAt: { $gt: new Date() },
    });
    if (!link) throw new HttpError(401, 'This access link expired.');
    const row = await OperatorCase.findOne({
      id: link.caseId,
      guestEmail: link.email,
    });
    if (!row) throw new HttpError(404, 'Case not found.');
    if (req.method === 'GET') return res.json({ case: view(row) });
    if (req.method === 'PATCH') {
      const message = field(req.body.message, 'Reply', 2000);
      if (row.notes.length >= 500)
        throw new HttpError(
          409,
          'This conversation is full. Open a new request.'
        );
      const recent = row.notes.filter(
        (note: { authorType?: string; at?: Date }) =>
          note.authorType === 'customer' &&
          note.at &&
          new Date(note.at).getTime() >= Date.now() - 24 * 60 * 60_000
      ).length;
      if (recent >= 30)
        throw new HttpError(429, 'Please wait before sending more replies.');
      const changed = await OperatorCase.findOneAndUpdate(
        { id: row.id, updatedAt: row.updatedAt },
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
              authorType: 'customer',
              visibility: 'customer',
              text: message,
            },
          },
        },
        { new: true }
      );
      if (!changed)
        throw new HttpError(409, 'This case changed. Refresh and try again.');
      await notifyTeam(row.id, row.title, 'reply', row.assigneeId).catch(
        () => {}
      );
      return res.json({ ok: true });
    }
    return methodNotAllowed(res, ['GET', 'POST', 'PATCH']);
  } catch (error) {
    return apiError(res, error);
  }
}
