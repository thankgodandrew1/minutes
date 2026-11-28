import { Schema } from 'mongoose';
import { reusableModel } from '@/utils/model';

const schema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    workspaceId: { type: String, required: true, index: true },
    sourceRecordId: { type: String, required: true, index: true },
    kind: {
      type: String,
      required: true,
      enum: ['tripwire', 'alternative', 'letter'],
    },
    heading: { type: String, required: true, maxlength: 300 },
    body: { type: String, required: true, maxlength: 3000 },
    reviewAt: { type: String, required: true },
    createdAt: { type: String, required: true },
    createdById: { type: String, required: true },
    createdByName: { type: String, required: true },
    status: {
      type: String,
      required: true,
      enum: ['open', 'triggered', 'dismissed', 'revisited', 'retired'],
      default: 'open',
    },
    evidenceRecordId: { type: String, default: null },
    resolutionNote: { type: String, default: '' },
    resolvedAt: { type: String, default: null },
    resolvedById: { type: String, default: null },
    resolvedByName: { type: String, default: null },
  },
  { collection: 'minutes_time_bridge', versionKey: false }
);

schema.index({ workspaceId: 1, sourceRecordId: 1, reviewAt: 1 });
schema.index({ workspaceId: 1, status: 1, reviewAt: 1 });
export default reusableModel('MinutesTimeBridge', schema);
