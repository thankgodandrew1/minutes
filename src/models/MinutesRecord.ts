import mongoose, { Schema } from 'mongoose';
import { MINUTES_COLLECTIONS } from '@/lib/minutes/storage';
import {
  APPROVAL_STATES,
  PUBLICATION_STATES,
  VISIBILITIES,
} from '@/lib/minutes/states';
const stateSchema = new Schema(
  {
    approval: { type: String, enum: APPROVAL_STATES },
    publication: { type: String, enum: PUBLICATION_STATES },
    visibility: { type: String, enum: VISIBILITIES },
  },
  { _id: false }
);
const schema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    lastOfflineMutationId: String,
    correctionOfId: { type: String },
    correctionReason: { type: String, maxlength: 1000 },
    workspaceId: { type: String, required: true, index: true },
    branchId: { type: String, default: null },
    subspaceId: { type: String, default: null },
    authorId: { type: String, required: true },
    authorName: String,
    title: String,
    type: { type: String, enum: ['meeting', 'event'] },
    date: String,
    venue: String,
    chairperson: String,
    secretary: String,
    attendees: String,
    agenda: String,
    discussion: String,
    decisions: String,
    actions: [
      {
        _id: false,
        id: String,
        title: String,
        assignee: String,
        assigneeIds: [String],
        dueDate: String,
        done: Boolean,
      },
    ],
    nextMeeting: String,
    visibility: {
      type: String,
      enum: VISIBILITIES,
      default: 'private',
    },
    approval: {
      type: String,
      enum: APPROVAL_STATES,
      default: 'draft',
    },
    publication: {
      type: String,
      enum: PUBLICATION_STATES,
      default: 'draft',
    },
    createdAt: String,
    reviewNote: { type: String, default: '', maxlength: 2000 },
    // No default: records saved before routing existed must keep reading as headquarters-reviewed.
    reviewBy: { type: String, enum: ['space', 'headquarters'] },
    updatedAt: String,
    revision: { type: Number, default: 1 },
    history: [
      {
        _id: false,
        at: String,
        by: String,
        action: String,
        content: Schema.Types.Mixed,
        actorId: String,
        state: { type: stateSchema, default: undefined },
        note: { type: String, maxlength: 2000 },
      },
    ],
  },
  { versionKey: false, collection: MINUTES_COLLECTIONS.records }
);
schema.index({ publication: 1, approval: 1, visibility: 1 });
schema.index({ workspaceId: 1, branchId: 1, updatedAt: -1 });
schema.index({ workspaceId: 1, subspaceId: 1, updatedAt: -1 });
schema.index({ workspaceId: 1, authorId: 1 });
schema.index({ workspaceId: 1, correctionOfId: 1 }, {
  unique: true,
  partialFilterExpression: { correctionOfId: { $type: 'string' } },
});
export default mongoose.models.MinutesRecord ||
  mongoose.model('MinutesRecord', schema);
