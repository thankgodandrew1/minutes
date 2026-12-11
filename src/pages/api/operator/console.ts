import { randomUUID } from 'node:crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import mongoose from 'mongoose';
import WorkspaceModel from '@/models/MinutesWorkspace';
import RecordModel from '@/models/MinutesRecord';
import AttachmentModel from '@/models/MinutesAttachment';
import {
  OperatorAudit,
  OperatorBackupCheck,
  OperatorCase,
  OperatorFlag,
  OperatorGrant,
  OperatorIncident,
  OperatorMail,
} from '@/models/MinutesOperator';
import { apiError, HttpError, methodNotAllowed } from '@/lib/minutes/server';
import {
  auditOperator,
  invalidateOperatorSessions,
  requireOperator,
} from '@/lib/operator/server';
import {
  canOperate,
  operatorText,
  validOperatorRole,
  type OperatorAction,
} from '@/lib/operator/policy';
import { hashToken, newSetupCode } from '@/lib/operator/totp';
import { featureKeys, featureList } from '@/lib/operator/flags';
import { emailConfigured } from '@/lib/auth/config';
import { notifyCustomer, notifyTeam } from '@/lib/operator/supportMail';

const pageOf = (value: unknown) => {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 && page <= 10000 ? page : 1;
};
const searchOf = (value: unknown) =>
  typeof value === 'string' ? value.trim().slice(0, 80) : '';
const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pageSize = 25;
const idField = (value: unknown) => operatorText(value, 'ID', 100);
const authId = (value: unknown) => {
  const id = input(() => idField(value));
  if (!/^[a-f0-9]{24}$/i.test(id))
    throw new HttpError(400, 'Invalid account ID.');
  return { id, objectId: new mongoose.Types.ObjectId(id) };
};
const noteField = (value: unknown) => operatorText(value, 'Note', 2000);
const reasonField = (value: unknown) => operatorText(value, 'Reason', 300);
const emailField = (value: unknown) => {
  const email = input(() =>
    operatorText(value, 'Customer email', 320)
  ).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    throw new HttpError(400, 'Enter a valid customer email.');
  return email;
};
const dateField = (value: unknown, label: string) => {
  const date = new Date(typeof value === 'string' ? value : '');
  if (Number.isNaN(date.getTime()))
    throw new HttpError(400, `${label} must be a valid date.`);
  return date;
};
function check(value: unknown, choices: readonly string[], label: string) {
  if (typeof value !== 'string' || !choices.includes(value))
    throw new HttpError(400, `Invalid ${label}.`);
  return value;
}
function input(fn: () => string) {
  try {
    return fn();
  } catch (error) {
    throw new HttpError(
      400,
      error instanceof Error ? error.message : 'Invalid input.'
    );
  }
}

async function customerByEmail(email: string) {
  const account = await mongoose.connection
    .db!.collection('minutes_auth_users')
    .findOne({ email }, { projection: { _id: 1, name: 1, email: 1 } });
  if (!account?._id) throw new HttpError(404, 'Customer not found.');
  return {
    id: String(account._id),
    name: String(account.name || 'Unnamed customer'),
    email: String(account.email || email),
  };
}

async function caseContext(email: string) {
  const account = await customerByEmail(email);
  const workspaces = await WorkspaceModel.find({ 'members.userId': account.id })
    .select('id name -_id')
    .lean();
  return { account, workspaces };
}

async function enrichCases(rows: Array<Record<string, unknown>>) {
  const accountIds = Array.from(
    new Set(
      rows.flatMap((row) =>
        [row.reporterId, row.accountId].filter(
          (value): value is string =>
            typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value)
        )
      )
    )
  );
  const workspaceIds = Array.from(
    new Set(
      rows
        .map((row) => row.workspaceId)
        .filter(
          (value): value is string => typeof value === 'string' && !!value
        )
    )
  );
  const assigneeIds = Array.from(
    new Set(
      rows
        .map((row) => row.assigneeId)
        .filter(
          (value): value is string => typeof value === 'string' && !!value
        )
    )
  );
  const [accounts, workspaces, assignees] = await Promise.all([
    accountIds.length
      ? mongoose.connection
          .db!.collection('minutes_auth_users')
          .find(
            {
              _id: {
                $in: accountIds.map((id) => new mongoose.Types.ObjectId(id)),
              },
            },
            { projection: { _id: 1, name: 1, email: 1 } }
          )
          .toArray()
      : [],
    workspaceIds.length
      ? WorkspaceModel.find({ id: { $in: workspaceIds } })
          .select('id name -_id')
          .lean()
      : [],
    assigneeIds.length
      ? OperatorGrant.find({ userId: { $in: assigneeIds } })
          .select('userId email -_id')
          .lean()
      : [],
  ]);
  const accountMap = new Map(accounts.map((item) => [String(item._id), item]));
  const workspaceMap = new Map(
    workspaces.map((item) => [String(item.id), String(item.name)])
  );
  const assigneeMap = new Map(
    assignees.map((item) => [String(item.userId), String(item.email)])
  );
  return rows.map((row) => {
    const id = String(row.reporterId || row.accountId || '');
    const account = accountMap.get(id);
    return {
      ...row,
      reporter:
        id || row.reporterEmail
          ? {
              id,
              name: String(
                account?.name || row.reporterName || 'Unnamed customer'
              ),
              email: String(account?.email || row.reporterEmail || ''),
            }
          : null,
      workspaceName: workspaceMap.get(String(row.workspaceId || '')) || null,
      assigneeEmail: assigneeMap.get(String(row.assigneeId || '')) || null,
    };
  });
}

async function summary() {
  const db = mongoose.connection.db!;
  const started = Date.now();
  await db.admin().ping();
  const [
    accounts,
    workspaces,
    records,
    files,
    openCases,
    activeIncidents,
    queuedMail,
    failedMail,
    lastBackup,
    recentAudit,
  ] = await Promise.all([
    db.collection('minutes_auth_users').estimatedDocumentCount(),
    WorkspaceModel.estimatedDocumentCount(),
    RecordModel.estimatedDocumentCount(),
    AttachmentModel.aggregate([
      { $group: { _id: null, count: { $sum: 1 }, bytes: { $sum: '$size' } } },
    ]),
    OperatorCase.countDocuments({ status: { $ne: 'resolved' } }),
    OperatorIncident.countDocuments({ status: { $ne: 'resolved' } }),
    OperatorMail.countDocuments({ status: { $in: ['pending', 'sending'] } }),
    OperatorMail.countDocuments({ status: 'failed' }),
    OperatorBackupCheck.findOne().sort({ at: -1 }).select('-_id').lean(),
    OperatorAudit.find()
      .sort({ at: -1, id: -1 })
      .limit(8)
      .select('-_id')
      .lean(),
  ]);
  return {
    accounts,
    workspaces,
    records,
    files: files[0] || { count: 0, bytes: 0 },
    openCases,
    activeIncidents,
    queuedMail,
    failedMail,
    lastBackup,
    recentAudit,
    databaseMs: Date.now() - started,
    version:
      process.env.RENDER_GIT_COMMIT ||
      process.env.VERCEL_GIT_COMMIT_SHA ||
      process.env.MINUTES_RELEASE ||
      'unknown',
    emailConfigured: emailConfigured(),
    aiConfigured: !!process.env.ANTHROPIC_API_KEY,
  };
}

async function listing(section: string, req: NextApiRequest) {
  const page = pageOf(req.query.page);
  const skip = (page - 1) * pageSize;
  const q = searchOf(req.query.q);
  const pattern = q ? new RegExp(escapeRegex(q), 'i') : null;
  if (section === 'overview') return { summary: await summary() };
  if (section === 'workspaces') {
    const filter = pattern ? { $or: [{ name: pattern }, { id: pattern }] } : {};
    const [rows, total] = await Promise.all([
      WorkspaceModel.find(filter)
        .sort({ createdAt: -1, id: -1 })
        .skip(skip)
        .limit(pageSize)
        .select('id name kind createdAt members.userId -_id')
        .lean(),
      WorkspaceModel.countDocuments(filter),
    ]);
    const spaces = rows as unknown as {
      id: string;
      name: string;
      kind: string;
      createdAt: string;
      members?: unknown[];
    }[];
    const ids = spaces.map((space) => space.id);
    const [recordMetrics, fileMetrics] = ids.length
      ? await Promise.all([
          RecordModel.aggregate([
            { $match: { workspaceId: { $in: ids } } },
            {
              $group: {
                _id: '$workspaceId',
                count: { $sum: 1 },
                lastUpdated: { $max: '$updatedAt' },
              },
            },
          ]),
          AttachmentModel.aggregate([
            { $match: { workspaceId: { $in: ids } } },
            {
              $group: {
                _id: '$workspaceId',
                count: { $sum: 1 },
                bytes: { $sum: '$size' },
              },
            },
          ]),
        ])
      : [[], []];
    const recordsById = new Map(recordMetrics.map((item) => [item._id, item]));
    const filesById = new Map(fileMetrics.map((item) => [item._id, item]));
    return {
      rows: spaces.map((space) => ({
        id: space.id,
        name: space.name,
        kind: space.kind,
        createdAt: space.createdAt,
        memberCount: space.members?.length || 0,
        recordCount: recordsById.get(space.id)?.count || 0,
        fileCount: filesById.get(space.id)?.count || 0,
        fileBytes: filesById.get(space.id)?.bytes || 0,
        lastRecordAt: recordsById.get(space.id)?.lastUpdated || null,
      })),
      total,
      page,
    };
  }
  if (section === 'accounts') {
    const filter = pattern
      ? { $or: [{ email: pattern }, { name: pattern }] }
      : {};
    const db = mongoose.connection.db!;
    const [rows, total] = await Promise.all([
      db
        .collection('minutes_auth_users')
        .find(filter, {
          projection: {
            _id: 1,
            name: 1,
            email: 1,
            emailVerified: 1,
            createdAt: 1,
          },
        })
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(pageSize)
        .toArray(),
      db.collection('minutes_auth_users').countDocuments(filter),
    ]);
    return {
      rows: rows.map(({ _id, ...account }) => ({
        ...account,
        id: String(_id),
      })),
      total,
      page,
    };
  }
  if (section === 'case_context') {
    if (typeof req.query.email !== 'string')
      throw new HttpError(400, 'Enter a customer email.');
    return caseContext(emailField(req.query.email));
  }
  if (section === 'case_agents') {
    const rows = await OperatorGrant.find({
      status: 'active',
      role: { $in: ['owner', 'operations', 'support'] },
    })
      .sort({ email: 1 })
      .select('userId email -_id')
      .lean();
    return { rows };
  }
  if (section === 'cases') {
    if (typeof req.query.id === 'string') {
      const id = input(() => idField(req.query.id));
      if (typeof req.query.since === 'string') {
        const since = new Date(req.query.since);
        if (!Number.isNaN(since.getTime())) {
          const current = await OperatorCase.findOne({ id })
            .select('updatedAt -_id')
            .lean();
          if (!current || Array.isArray(current))
            throw new HttpError(404, 'Case not found.');
          if (new Date(current.updatedAt).getTime() <= since.getTime())
            return { unchanged: true };
        }
      }
      const row = await OperatorCase.findOne({
        id,
      })
        .select('-_id')
        .lean();
      if (!row || Array.isArray(row))
        throw new HttpError(404, 'Case not found.');
      return { case: (await enrichCases([row]))[0] };
    }
    const filter: Record<string, unknown> = {};
    if (pattern)
      filter.$or = [
        { title: pattern },
        { id: pattern },
        { reporterName: pattern },
        { reporterEmail: pattern },
        { workspaceId: pattern },
        { accountId: pattern },
      ];
    if (req.query.status === 'active') filter.status = { $ne: 'resolved' };
    else if (['open', 'waiting', 'resolved'].includes(String(req.query.status)))
      filter.status = req.query.status;
    if (['normal', 'urgent'].includes(String(req.query.priority)))
      filter.priority = req.query.priority;
    if (req.query.assignee === 'unassigned') filter.assigneeId = null;
    if (
      typeof req.query.assignee === 'string' &&
      /^[a-f0-9]{24}$/i.test(req.query.assignee)
    )
      filter.assigneeId = req.query.assignee;
    const overdue = {
      status: 'open',
      source: { $in: ['customer', 'guest'] },
      notes: {
        $not: {
          $elemMatch: { authorType: 'operator', visibility: 'customer' },
        },
      },
      $or: [
        {
          priority: 'urgent',
          createdAt: { $lt: new Date(Date.now() - 60 * 60_000) },
        },
        {
          priority: 'normal',
          createdAt: { $lt: new Date(Date.now() - 4 * 60 * 60_000) },
        },
      ],
    };
    if (req.query.queue === 'overdue') filter.$and = [overdue];
    if (req.query.queue === 'unassigned') {
      filter.assigneeId = null;
      filter.status = { $ne: 'resolved' };
    }
    const [rows, total, unassignedCount, overdueCount] = await Promise.all([
      OperatorCase.find(filter)
        .sort(
          req.query.queue === 'overdue'
            ? { createdAt: 1, id: 1 }
            : { updatedAt: -1, id: -1 }
        )
        .skip(skip)
        .limit(pageSize)
        .select(
          'id title source category workspaceId accountId reporterId reporterName reporterEmail status priority assigneeId createdAt updatedAt -_id'
        )
        .lean(),
      OperatorCase.countDocuments(filter),
      OperatorCase.countDocuments({
        assigneeId: null,
        status: { $ne: 'resolved' },
      }),
      OperatorCase.countDocuments(overdue),
    ]);
    return {
      rows: await enrichCases(rows),
      total,
      page,
      unassignedCount,
      overdueCount,
    };
  }
  if (section === 'incidents') {
    if (typeof req.query.id === 'string') {
      const row = await OperatorIncident.findOne({
        id: input(() => idField(req.query.id)),
      })
        .select('-_id')
        .lean();
      if (!row || Array.isArray(row))
        throw new HttpError(404, 'Incident not found.');
      return { incident: row };
    }
    const filter: Record<string, unknown> = pattern
      ? { $or: [{ title: pattern }, { id: pattern }] }
      : {};
    if (req.query.status === 'active') filter.status = { $ne: 'resolved' };
    else if (
      ['investigating', 'monitoring', 'resolved'].includes(
        String(req.query.status)
      )
    )
      filter.status = req.query.status;
    if (['minor', 'major', 'critical'].includes(String(req.query.severity)))
      filter.severity = req.query.severity;
    const [rows, total] = await Promise.all([
      OperatorIncident.find(filter)
        .sort({ updatedAt: -1, id: -1 })
        .skip(skip)
        .limit(pageSize)
        .select('id title severity status createdAt updatedAt -_id')
        .lean(),
      OperatorIncident.countDocuments(filter),
    ]);
    return { rows, total, page };
  }
  if (section === 'backup') {
    const [rows, total] = await Promise.all([
      OperatorBackupCheck.find()
        .sort({ at: -1 })
        .skip(skip)
        .limit(pageSize)
        .select('-_id')
        .lean(),
      OperatorBackupCheck.estimatedDocumentCount(),
    ]);
    return { rows, total, page };
  }
  if (section === 'audit') {
    const filter = pattern
      ? {
          $or: [
            { actorId: pattern },
            { action: pattern },
            { targetId: pattern },
          ],
        }
      : {};
    const [rows, total] = await Promise.all([
      OperatorAudit.find(filter)
        .sort({ at: -1, id: -1 })
        .skip(skip)
        .limit(pageSize)
        .select('-_id')
        .lean(),
      OperatorAudit.countDocuments(filter),
    ]);
    return { rows, total, page };
  }
  if (section === 'operators') {
    const rows = await OperatorGrant.find()
      .sort({ createdAt: -1 })
      .select('userId email role status grantedBy createdAt updatedAt -_id')
      .lean();
    return { rows, total: rows.length, page: 1 };
  }
  if (section === 'flags')
    return { rows: await featureList(), total: featureKeys.length, page: 1 };
  if (section === 'system')
    return {
      configuration: {
        release:
          process.env.RENDER_GIT_COMMIT ||
          process.env.VERCEL_GIT_COMMIT_SHA ||
          process.env.MINUTES_RELEASE ||
          'unknown',
        emailMode:
          process.env.AUTH_EMAIL_MODE === 'local'
            ? 'local preview'
            : process.env.AUTH_EMAIL_MODE === 'api' ||
                process.env.AUTH_EMAIL_MODE === 'smtp'
              ? 'delivery configured'
              : 'not configured',
        database: 'connected',
        aiDrafting: !!process.env.ANTHROPIC_API_KEY,
        backupAutomation: 'not connected',
        billing: 'not configured',
      },
    };
  throw new HttpError(400, 'Unknown console section.');
}

async function write(
  section: string,
  req: NextApiRequest,
  actor: { id: string; role: string }
) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new HttpError(400, 'Provide a JSON object.');
  if (section === 'cases') {
    const title = input(() => operatorText(body.title, 'Title', 160));
    const note = input(() => noteField(body.note));
    const category = ['bug', 'account', 'billing', 'idea', 'other'].includes(
      body.category
    )
      ? body.category
      : 'other';
    const customer = body.accountEmail
      ? await customerByEmail(emailField(body.accountEmail))
      : null;
    const workspaceId = body.workspaceId
      ? input(() => idField(body.workspaceId))
      : null;
    if (workspaceId && !customer)
      throw new HttpError(400, 'Find a customer before choosing a workspace.');
    if (
      workspaceId &&
      !(await WorkspaceModel.exists({
        id: workspaceId,
        ...(customer ? { 'members.userId': customer.id } : {}),
      }))
    )
      throw new HttpError(400, 'Workspace not found for this customer.');
    const id = randomUUID();
    const now = new Date();
    await auditOperator(actor.id, 'case.create', 'attempted', 'case', id);
    await OperatorCase.create({
      id,
      title,
      source: 'operator',
      category,
      workspaceId,
      accountId: customer?.id || null,
      reporterId: customer?.id || null,
      reporterName: customer?.name || null,
      reporterEmail: customer?.email || null,
      status: 'open',
      priority: body.priority === 'urgent' ? 'urgent' : 'normal',
      assigneeId: actor.id,
      unreadCount: customer && body.customerVisible === true ? 1 : 0,
      notes: [
        {
          at: now,
          authorId: actor.id,
          authorType: 'operator',
          visibility:
            customer && body.customerVisible === true ? 'customer' : 'internal',
          text: note,
        },
      ],
      createdAt: now,
      updatedAt: now,
    });
    await auditOperator(actor.id, 'case.create', 'succeeded', 'case', id);
    if (customer && body.customerVisible === true)
      await notifyCustomer(id, customer.email, title, 'reply').catch(() => {});
    return { id };
  }
  if (section === 'incidents') {
    const title = input(() => operatorText(body.title, 'Title', 160));
    const note = input(() => noteField(body.note));
    const severity = check(
      body.severity,
      ['minor', 'major', 'critical'],
      'severity'
    );
    const id = randomUUID();
    const now = new Date();
    await auditOperator(
      actor.id,
      'incident.create',
      'attempted',
      'incident',
      id
    );
    await OperatorIncident.create({
      id,
      title,
      severity,
      status: 'investigating',
      updates: [{ at: now, authorId: actor.id, text: note }],
      createdAt: now,
      updatedAt: now,
    });
    await auditOperator(
      actor.id,
      'incident.create',
      'succeeded',
      'incident',
      id
    );
    return { id };
  }
  if (section === 'backup') {
    const backupAt = dateField(body.backupAt, 'Backup date');
    const restoredAt = body.restoredAt
      ? dateField(body.restoredAt, 'Restore date')
      : null;
    const result = check(
      body.result,
      ['passed', 'failed', 'not_tested'],
      'result'
    );
    if (result === 'passed' && !restoredAt)
      throw new HttpError(400, 'A passed check needs a test restore date.');
    const environment = input(() =>
      operatorText(body.environment, 'Test environment', 100)
    );
    const evidence = input(() => operatorText(body.evidence, 'Evidence', 500));
    const id = randomUUID();
    await auditOperator(
      actor.id,
      'backup.check_recorded',
      'attempted',
      'backup_check',
      id
    );
    await OperatorBackupCheck.create({
      id,
      at: new Date(),
      backupAt,
      restoredAt,
      environment,
      result,
      evidence,
      actorId: actor.id,
    });
    await auditOperator(
      actor.id,
      'backup.check_recorded',
      'succeeded',
      'backup_check',
      id
    );
    return { id };
  }
  if (section === 'accounts' && body.action === 'revoke_sessions') {
    const { id, objectId } = authId(body.id);
    const reason = input(() => reasonField(body.reason));
    const db = mongoose.connection.db!;
    const account = await db
      .collection('minutes_auth_users')
      .findOne({ _id: objectId }, { projection: { _id: 1 } });
    if (!account) throw new HttpError(404, 'Account not found.');
    await auditOperator(
      actor.id,
      'account.sessions_revoked',
      'attempted',
      'account',
      id,
      reason
    );
    const result = await db
      .collection('minutes_auth_sessions')
      .deleteMany({ userId: { $in: [id, objectId] } });
    await auditOperator(
      actor.id,
      'account.sessions_revoked',
      'succeeded',
      'account',
      id,
      reason
    );
    return { revoked: result.deletedCount };
  }
  if (section === 'operators' && body.action === 'grant') {
    const email = input(() =>
      operatorText(body.email, 'Email', 320)
    ).toLowerCase();
    if (!validOperatorRole(body.role))
      throw new HttpError(400, 'Invalid operator role.');
    const db = mongoose.connection.db!;
    const account = await db
      .collection('minutes_auth_users')
      .findOne(
        { email },
        { projection: { _id: 1, email: 1, emailVerified: 1 } }
      );
    if (!account?._id || account.emailVerified !== true)
      throw new HttpError(
        400,
        'The account must exist and have a verified email.'
      );
    const userId = String(account._id);
    const existing = await OperatorGrant.findOne({ userId });
    if (existing && existing.status !== 'disabled')
      throw new HttpError(409, 'This person already has operator access.');
    const code = newSetupCode();
    const now = new Date();
    await auditOperator(
      actor.id,
      'operator.granted',
      'attempted',
      'operator',
      userId
    );
    await OperatorGrant.findOneAndUpdate(
      { userId },
      {
        $set: {
          email,
          role: body.role,
          status: 'pending',
          setupCodeHash: hashToken(code),
          setupExpiresAt: new Date(Date.now() + 24 * 60 * 60_000),
          passwordHash: null,
          totpSecret: null,
          lastTotpStep: -1,
          failedAttempts: 0,
          lockedUntil: null,
          grantedBy: actor.id,
          updatedAt: now,
        },
        $setOnInsert: { userId, createdAt: now },
      },
      { upsert: true }
    );
    await auditOperator(
      actor.id,
      'operator.granted',
      'succeeded',
      'operator',
      userId
    );
    return { setupCode: code, email };
  }
  throw new HttpError(400, 'Unknown action.');
}

async function change(
  section: string,
  req: NextApiRequest,
  actor: { id: string; role: string }
) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new HttpError(400, 'Provide a JSON object.');
  if (section === 'flags') {
    if (!featureKeys.includes(body.key))
      throw new HttpError(400, 'Unknown feature flag.');
    if (typeof body.enabled !== 'boolean')
      throw new HttpError(400, 'Choose enabled or paused.');
    const reason = input(() => reasonField(body.reason));
    await auditOperator(
      actor.id,
      'feature_flag.changed',
      'attempted',
      'feature_flag',
      body.key,
      reason
    );
    await OperatorFlag.findOneAndUpdate(
      { key: body.key },
      {
        $set: {
          enabled: body.enabled,
          reason,
          changedBy: actor.id,
          changedAt: new Date(),
        },
      },
      { upsert: true }
    );
    await auditOperator(
      actor.id,
      'feature_flag.changed',
      'succeeded',
      'feature_flag',
      body.key,
      reason
    );
    return { ok: true };
  }
  const id = input(() => idField(body.id));
  if (section === 'cases') {
    const changes: Record<string, unknown> = { updatedAt: new Date() };
    const existing = await OperatorCase.findOne({ id });
    if (!existing) throw new HttpError(404, 'Case not found.');
    if (
      body.expectedUpdatedAt !== undefined &&
      dateField(body.expectedUpdatedAt, 'Case version').getTime() !==
        existing.updatedAt.getTime()
    )
      throw new HttpError(
        409,
        'This case changed. Reload its details before saving.'
      );
    if (body.note && existing.notes.length >= 500)
      throw new HttpError(409, 'This conversation is full. Open a new case.');
    if (body.status !== undefined)
      changes.status = check(
        body.status,
        ['open', 'waiting', 'resolved'],
        'status'
      );
    if (body.priority !== undefined)
      changes.priority = check(body.priority, ['normal', 'urgent'], 'priority');
    if (body.assigneeId !== undefined)
      changes.assigneeId =
        body.assigneeId === null ? null : input(() => idField(body.assigneeId));
    if (
      typeof changes.assigneeId === 'string' &&
      !(await OperatorGrant.exists({
        userId: changes.assigneeId,
        status: 'active',
        role: { $in: ['owner', 'operations', 'support'] },
      }))
    )
      throw new HttpError(400, 'Choose an active support operator.');
    let customerId = existing.reporterId as string | null;
    if (body.accountEmail !== undefined) {
      const customer = await customerByEmail(emailField(body.accountEmail));
      if (
        existing.guestEmail &&
        existing.guestEmail !== customer.email.toLowerCase()
      )
        throw new HttpError(
          409,
          'A verified guest case cannot be linked to another email.'
        );
      if (customerId && customerId !== customer.id)
        throw new HttpError(
          409,
          'This case is already linked to another customer.'
        );
      customerId = customer.id;
      changes.accountId = customer.id;
      changes.reporterId = customer.id;
      changes.reporterName = customer.name;
      changes.reporterEmail = customer.email;
    }
    if (body.workspaceId !== undefined) {
      const workspaceId = body.workspaceId
        ? input(() => idField(body.workspaceId))
        : null;
      if (
        workspaceId &&
        !(await WorkspaceModel.exists({
          id: workspaceId,
          ...(customerId ? { 'members.userId': customerId } : {}),
        }))
      )
        throw new HttpError(400, 'Workspace not found for this customer.');
      changes.workspaceId = workspaceId;
    }
    const note = body.note ? input(() => noteField(body.note)) : null;
    if (Object.keys(changes).length === 1 && !note)
      throw new HttpError(400, 'Nothing to change.');
    const visibility = body.visibility === 'customer' ? 'customer' : 'internal';
    if (
      note &&
      visibility === 'customer' &&
      !customerId &&
      !existing.guestEmail
    )
      throw new HttpError(400, 'Link a customer before sending a reply.');
    const nextStatus =
      (changes.status as string | undefined) || existing.status;
    if (nextStatus === 'resolved' && existing.status !== 'resolved') {
      if (!note)
        throw new HttpError(400, 'Write a resolution before closing the case.');
      if ((customerId || existing.guestEmail) && visibility !== 'customer')
        throw new HttpError(400, 'Send the resolution to the customer.');
      changes.resolvedAt = new Date();
      changes.resolvedBy = actor.id;
    } else if (nextStatus !== 'resolved' && existing.status === 'resolved') {
      changes.resolvedAt = null;
      changes.resolvedBy = null;
    }
    if (
      nextStatus === 'waiting' &&
      existing.status !== 'waiting' &&
      (customerId || existing.guestEmail) &&
      (!note || visibility !== 'customer')
    )
      throw new HttpError(
        400,
        'Ask the customer what you need before marking the case as waiting.'
      );
    await auditOperator(actor.id, 'case.updated', 'attempted', 'case', id);
    const updated = await OperatorCase.findOneAndUpdate(
      { id, updatedAt: existing.updatedAt },
      {
        $set: changes,
        ...(note
          ? {
              $push: {
                notes: {
                  at: new Date(),
                  authorId: actor.id,
                  authorType: 'operator',
                  visibility,
                  text: note,
                },
              },
              ...(visibility === 'customer'
                ? { $inc: { unreadCount: 1 } }
                : {}),
            }
          : {}),
      },
      { new: true }
    );
    if (!updated)
      throw new HttpError(
        409,
        'This case changed. Reload its details before saving.'
      );
    await auditOperator(actor.id, 'case.updated', 'succeeded', 'case', id);
    if (changes.assigneeId && changes.assigneeId !== existing.assigneeId)
      await notifyTeam(
        id,
        updated.title,
        'assignment',
        String(changes.assigneeId)
      ).catch(() => {});
    if (note && visibility === 'customer' && updated.reporterEmail)
      await notifyCustomer(
        id,
        String(updated.reporterEmail),
        updated.title,
        nextStatus === 'resolved' ? 'resolved' : 'reply',
        updated.source === 'guest'
      ).catch(() => {});
    return { ok: true };
  }
  if (section === 'incidents') {
    const changes: Record<string, unknown> = { updatedAt: new Date() };
    const existing = await OperatorIncident.findOne({ id });
    if (!existing) throw new HttpError(404, 'Incident not found.');
    if (body.status !== undefined)
      changes.status = check(
        body.status,
        ['investigating', 'monitoring', 'resolved'],
        'status'
      );
    if (body.severity !== undefined)
      changes.severity = check(
        body.severity,
        ['minor', 'major', 'critical'],
        'severity'
      );
    const note = body.note ? input(() => noteField(body.note)) : null;
    if (Object.keys(changes).length === 1 && !note)
      throw new HttpError(400, 'Nothing to change.');
    const nextStatus =
      (changes.status as string | undefined) || existing.status;
    if (nextStatus === 'resolved' && existing.status !== 'resolved') {
      if (!note)
        throw new HttpError(400, 'Record the resolution in the timeline.');
      changes.resolvedAt = new Date();
      changes.resolvedBy = actor.id;
    } else if (nextStatus !== 'resolved' && existing.status === 'resolved') {
      changes.resolvedAt = null;
      changes.resolvedBy = null;
    }
    await auditOperator(
      actor.id,
      'incident.updated',
      'attempted',
      'incident',
      id
    );
    const updated = await OperatorIncident.findOneAndUpdate(
      { id },
      {
        $set: changes,
        ...(note
          ? {
              $push: {
                updates: { at: new Date(), authorId: actor.id, text: note },
              },
            }
          : {}),
      },
      { new: true }
    );
    if (!updated) throw new HttpError(404, 'Incident not found.');
    await auditOperator(
      actor.id,
      'incident.updated',
      'succeeded',
      'incident',
      id
    );
    return { ok: true };
  }
  if (section === 'operators') {
    const reason = input(() => reasonField(body.reason));
    if (id === actor.id)
      throw new HttpError(
        400,
        'Ask another platform owner to change your own grant.'
      );
    const target = await OperatorGrant.findOne({ userId: id });
    if (!target) throw new HttpError(404, 'Operator not found.');
    if (
      target.role === 'owner' &&
      (await OperatorGrant.countDocuments({
        role: 'owner',
        status: 'active',
      })) <= 1
    )
      throw new HttpError(409, 'Keep at least one active platform owner.');
    const next: Record<string, unknown> = { updatedAt: new Date() };
    if (body.action === 'disable') next.status = 'disabled';
    else if (body.action === 'role' && validOperatorRole(body.role))
      next.role = body.role;
    else throw new HttpError(400, 'Unknown grant change.');
    await auditOperator(
      actor.id,
      'operator.changed',
      'attempted',
      'operator',
      id,
      reason
    );
    await OperatorGrant.updateOne({ userId: id }, { $set: next });
    await invalidateOperatorSessions(id);
    await auditOperator(
      actor.id,
      'operator.changed',
      'succeeded',
      'operator',
      id,
      reason
    );
    return { ok: true };
  }
  throw new HttpError(400, 'Unknown action.');
}

const writeAction: Record<string, OperatorAction> = {
  cases: 'support',
  incidents: 'incidents',
  backup: 'backup',
  accounts: 'revoke_session',
  operators: 'grant',
  flags: 'incidents',
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const section =
      typeof req.query.section === 'string' ? req.query.section : 'overview';
    const action = req.method === 'GET' ? 'view' : writeAction[section];
    if (!action) throw new HttpError(400, 'Unknown console section.');
    const actor = await requireOperator(req, res, action);
    if (req.method === 'GET') {
      if (
        actor.role === 'support' &&
        !['cases', 'case_context', 'case_agents'].includes(section)
      )
        throw new HttpError(403, 'Support access is limited to cases.');
      if (
        actor.role === 'auditor' &&
        ['cases', 'case_context', 'case_agents'].includes(section)
      )
        throw new HttpError(
          403,
          'Case conversations are not available to auditors.'
        );
      if (section === 'operators' && !canOperate(actor.role, 'grant'))
        throw new HttpError(403, 'Only platform owners can list operators.');
      return res.json(await listing(section, req));
    }
    if (req.method === 'POST')
      return res.json(await write(section, req, actor));
    if (req.method === 'PATCH')
      return res.json(await change(section, req, actor));
    return methodNotAllowed(res, ['GET', 'POST', 'PATCH']);
  } catch (error) {
    return apiError(res, error);
  }
}
