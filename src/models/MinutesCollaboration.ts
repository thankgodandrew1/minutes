import { Schema } from 'mongoose';
import { reusableModel } from '@/utils/model';
import { COMMENT_SECTIONS, SIGNOFF_ROLES } from '@/lib/minutes/collaboration';

/** Review comments on a record, visible only to its writers and reviewers. */
const commentSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    workspaceId: { type: String, required: true },
    recordId: { type: String, required: true },
    parentId: { type: String, default: null },
    section: { type: String, enum: COMMENT_SECTIONS, default: 'general' },
    quote: { type: String, default: '', maxlength: 300 },
    text: { type: String, required: true, maxlength: 2000 },
    authorId: { type: String, required: true },
    authorName: String,
    createdAt: String,
    resolvedAt: { type: String, default: null },
    resolvedByName: { type: String, default: null },
  },
  { versionKey: false, collection: 'minutes_comments' }
);
commentSchema.index({ workspaceId: 1, recordId: 1, createdAt: 1 });
export const CommentModel = reusableModel('MinutesComment', commentSchema);

/** Chairperson and secretary sign-off of one approval of a record. */
const signoffSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    workspaceId: { type: String, required: true },
    recordId: { type: String, required: true },
    approvalAt: { type: String, required: true },
    role: { type: String, enum: SIGNOFF_ROLES, required: true },
    userId: { type: String, required: true },
    name: String,
    at: String,
  },
  { versionKey: false, collection: 'minutes_signoffs' }
);
signoffSchema.index({ recordId: 1, approvalAt: 1, role: 1 }, { unique: true });
signoffSchema.index({ recordId: 1, approvalAt: 1, userId: 1 }, { unique: true });
export const SignoffModel = reusableModel('MinutesSignoff', signoffSchema);

/** Items people propose for the next meeting of a space. */
const agendaSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    workspaceId: { type: String, required: true, index: true },
    branchId: { type: String, default: null },
    subspaceId: { type: String, default: null },
    title: { type: String, required: true, maxlength: 200 },
    note: { type: String, default: '', maxlength: 1000 },
    proposerId: { type: String, required: true },
    proposerName: String,
    createdAt: String,
    status: { type: String, enum: ['proposed', 'scheduled', 'declined'], default: 'proposed' },
    decidedByName: { type: String, default: null },
    decidedAt: { type: String, default: null },
  },
  { versionKey: false, collection: 'minutes_agenda_items' }
);
export const AgendaModel = reusableModel('MinutesAgendaItem', agendaSchema);
