import { Schema } from 'mongoose';
import { reusableModel } from '@/utils/model';

// Reused models keep their schema during Next.js hot reloads.
function indexOnce(
  schema: Schema,
  fields: Record<string, 1 | -1>,
  options?: { expireAfterSeconds?: number }
) {
  if (
    !schema
      .indexes()
      .some(([existing]) => JSON.stringify(existing) === JSON.stringify(fields))
  )
    schema.index(fields, options);
}

export const OperatorGrant = reusableModel(
  'MinutesOperatorGrant',
  new Schema(
    {
      userId: { type: String, required: true, unique: true },
      email: { type: String, required: true },
      role: {
        type: String,
        enum: ['owner', 'operations', 'support', 'auditor'],
        required: true,
      },
      status: {
        type: String,
        enum: ['pending', 'active', 'disabled'],
        required: true,
      },
      setupCodeHash: { type: String, default: null, select: false },
      setupExpiresAt: { type: Date, default: null, select: false },
      passwordHash: { type: String, default: null, select: false },
      totpSecret: { type: String, default: null, select: false },
      lastTotpStep: { type: Number, default: -1, select: false },
      failedAttempts: { type: Number, default: 0, select: false },
      lockedUntil: { type: Date, default: null, select: false },
      grantedBy: { type: String, required: true },
      createdAt: { type: Date, required: true },
      updatedAt: { type: Date, required: true },
    },
    { collection: 'minutes_operator_grants', versionKey: false }
  )
);

export const OperatorSession = reusableModel(
  'MinutesOperatorSession',
  new Schema(
    {
      tokenHash: { type: String, required: true, unique: true },
      userId: { type: String, required: true },
      kind: { type: String, enum: ['independent'], required: true },
      createdAt: { type: Date, required: true },
      expiresAt: { type: Date, required: true },
    },
    { collection: 'minutes_operator_sessions', versionKey: false }
  )
);
indexOnce(OperatorSession.schema, { expiresAt: 1 }, { expireAfterSeconds: 0 });
indexOnce(OperatorSession.schema, { userId: 1 });

export const OperatorAttempt = reusableModel(
  'MinutesOperatorAttempt',
  new Schema(
    {
      addressHash: { type: String, required: true },
      at: { type: Date, required: true },
      expiresAt: { type: Date, required: true },
    },
    { collection: 'minutes_operator_attempts', versionKey: false }
  )
);
indexOnce(OperatorAttempt.schema, { addressHash: 1, at: -1 });
indexOnce(OperatorAttempt.schema, { expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OperatorAudit = reusableModel(
  'MinutesOperatorAudit',
  new Schema(
    {
      id: { type: String, required: true, unique: true },
      at: { type: Date, required: true },
      actorId: { type: String, required: true },
      action: { type: String, required: true },
      targetType: { type: String, default: null },
      targetId: { type: String, default: null },
      reason: { type: String, default: '' },
      outcome: {
        type: String,
        enum: ['attempted', 'succeeded', 'failed'],
        required: true,
      },
    },
    { collection: 'minutes_operator_audit', versionKey: false }
  )
);
indexOnce(OperatorAudit.schema, { at: -1, id: -1 });

export const OperatorCase = reusableModel(
  'MinutesOperatorCase',
  new Schema(
    {
      id: { type: String, required: true, unique: true },
      title: { type: String, required: true, maxlength: 160 },
      source: {
        type: String,
        enum: ['customer', 'operator', 'guest'],
        default: 'operator',
      },
      category: {
        type: String,
        enum: ['bug', 'account', 'billing', 'idea', 'other'],
        default: 'other',
      },
      workspaceId: { type: String, default: null },
      accountId: { type: String, default: null },
      reporterId: { type: String, default: null },
      reporterName: { type: String, default: null },
      reporterEmail: { type: String, default: null },
      guestEmail: { type: String, default: null },
      status: {
        type: String,
        enum: ['open', 'waiting', 'resolved'],
        required: true,
      },
      priority: { type: String, enum: ['normal', 'urgent'], required: true },
      assigneeId: { type: String, default: null },
      unreadCount: { type: Number, default: 0, min: 0 },
      resolvedAt: { type: Date, default: null },
      resolvedBy: { type: String, default: null },
      notes: [
        {
          _id: false,
          at: Date,
          authorId: String,
          authorType: { type: String, enum: ['customer', 'operator'] },
          visibility: { type: String, enum: ['customer', 'internal'] },
          text: { type: String, maxlength: 2000 },
        },
      ],
      createdAt: { type: Date, required: true },
      updatedAt: { type: Date, required: true },
    },
    { collection: 'minutes_operator_cases', versionKey: false }
  )
);
indexOnce(OperatorCase.schema, { status: 1, updatedAt: -1 });
indexOnce(OperatorCase.schema, { reporterId: 1, updatedAt: -1 });
indexOnce(OperatorCase.schema, { status: 1, assigneeId: 1, createdAt: 1 });

export const OperatorGuestRequest = reusableModel(
  'MinutesOperatorGuestRequest',
  new Schema(
    {
      tokenHash: { type: String, required: true, unique: true },
      caseId: { type: String, required: true },
      verifiedAt: { type: Date, default: null },
      addressHash: { type: String, required: true },
      emailHash: { type: String, required: true },
      email: { type: String, required: true },
      name: { type: String, required: true },
      title: { type: String, required: true },
      message: { type: String, required: true },
      category: { type: String, required: true },
      createdAt: { type: Date, required: true },
      expiresAt: { type: Date, required: true },
    },
    { collection: 'minutes_operator_guest_requests', versionKey: false }
  )
);
indexOnce(
  OperatorGuestRequest.schema,
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);
indexOnce(OperatorGuestRequest.schema, { addressHash: 1, createdAt: -1 });
indexOnce(OperatorGuestRequest.schema, { emailHash: 1, createdAt: -1 });

export const OperatorGuestLink = reusableModel(
  'MinutesOperatorGuestLink',
  new Schema(
    {
      tokenHash: { type: String, required: true, unique: true },
      caseId: { type: String, required: true },
      email: { type: String, required: true },
      expiresAt: { type: Date, required: true },
    },
    { collection: 'minutes_operator_guest_links', versionKey: false }
  )
);
indexOnce(
  OperatorGuestLink.schema,
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

export const OperatorMail = reusableModel(
  'MinutesOperatorMail',
  new Schema(
    {
      key: { type: String, required: true, unique: true },
      to: { type: String, required: true },
      subject: { type: String, required: true },
      text: { type: String, required: true },
      html: { type: String, required: true },
      status: {
        type: String,
        enum: ['pending', 'sending', 'sent', 'failed'],
        required: true,
      },
      attempts: { type: Number, required: true },
      nextAttemptAt: { type: Date, required: true },
      leaseUntil: { type: Date, default: null },
      createdAt: { type: Date, required: true },
      sentAt: { type: Date, default: null },
    },
    { collection: 'minutes_operator_mail', versionKey: false }
  )
);
indexOnce(OperatorMail.schema, { status: 1, nextAttemptAt: 1 });

export const OperatorIncident = reusableModel(
  'MinutesOperatorIncident',
  new Schema(
    {
      id: { type: String, required: true, unique: true },
      title: { type: String, required: true, maxlength: 160 },
      severity: {
        type: String,
        enum: ['minor', 'major', 'critical'],
        required: true,
      },
      status: {
        type: String,
        enum: ['investigating', 'monitoring', 'resolved'],
        required: true,
      },
      resolvedAt: { type: Date, default: null },
      resolvedBy: { type: String, default: null },
      updates: [
        {
          _id: false,
          at: Date,
          authorId: String,
          text: { type: String, maxlength: 2000 },
        },
      ],
      createdAt: { type: Date, required: true },
      updatedAt: { type: Date, required: true },
    },
    { collection: 'minutes_operator_incidents', versionKey: false }
  )
);
indexOnce(OperatorIncident.schema, { status: 1, updatedAt: -1 });

export const OperatorBackupCheck = reusableModel(
  'MinutesOperatorBackupCheck',
  new Schema(
    {
      id: { type: String, required: true, unique: true },
      at: { type: Date, required: true },
      backupAt: { type: Date, required: true },
      restoredAt: { type: Date, default: null },
      environment: { type: String, required: true, maxlength: 100 },
      result: {
        type: String,
        enum: ['passed', 'failed', 'not_tested'],
        required: true,
      },
      evidence: { type: String, required: true, maxlength: 500 },
      actorId: { type: String, required: true },
    },
    { collection: 'minutes_operator_backup_checks', versionKey: false }
  )
);
indexOnce(OperatorBackupCheck.schema, { at: -1 });

export const OperatorFlag = reusableModel(
  'MinutesOperatorFlag',
  new Schema(
    {
      key: {
        type: String,
        enum: ['new_workspaces', 'uploads', 'ai_drafting'],
        required: true,
        unique: true,
      },
      enabled: { type: Boolean, required: true },
      reason: { type: String, required: true, maxlength: 300 },
      changedBy: { type: String, required: true },
      changedAt: { type: Date, required: true },
    },
    { collection: 'minutes_operator_flags', versionKey: false }
  )
);
