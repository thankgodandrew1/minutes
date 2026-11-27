import { Schema } from 'mongoose';
import { reusableModel } from '@/utils/model';

const schema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    workspaceId: { type: String, required: true, index: true },
    sourceRecordId: { type: String, required: true, index: true },
    question: { type: String, required: true, maxlength: 300 },
    probability: { type: Number, required: true, min: 1, max: 99 },
    reviewAt: { type: String, required: true },
    successCriteria: { type: String, required: true, maxlength: 1200 },
    reasoning: { type: String, default: '', maxlength: 2000 },
    alternative: { type: String, default: '', maxlength: 1200 },
    createdById: { type: String, required: true },
    createdByName: String,
    createdAt: String,
    status: {
      type: String,
      enum: ['open', 'resolved', 'indeterminate'],
      default: 'open',
    },
    chorusCount: { type: Number, default: 0 },
    outcome: {
      type: String,
      enum: ['yes', 'no', 'indeterminate', null],
      default: null,
    },
    evidenceRecordId: { type: String, default: null },
    resolutionNote: { type: String, default: '' },
    resolvedById: { type: String, default: null },
    resolvedByName: { type: String, default: null },
    resolvedAt: { type: String, default: null },
  },
  { collection: 'minutes_future_witnesses', versionKey: false }
);
schema.index({ workspaceId: 1, sourceRecordId: 1, createdAt: -1 });
schema.index({ workspaceId: 1, status: 1, reviewAt: 1 });
export default reusableModel('MinutesFutureWitness', schema);
