import { Schema } from 'mongoose';
import { reusableModel } from '@/utils/model';

/** The activity log. Entries are append-only: nothing in the app edits or deletes them. */
const schema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    workspaceId: { type: String, required: true },
    at: { type: String, required: true },
    actorId: String,
    actorName: String,
    action: { type: String, required: true },
    summary: { type: String, required: true, maxlength: 600 },
    targetType: String,
    targetId: { type: String, default: null },
    branchId: { type: String, default: null },
    subspaceId: { type: String, default: null },
  },
  { versionKey: false, collection: 'minutes_audit' }
);
schema.index({ workspaceId: 1, at: -1 });
export default reusableModel('MinutesAudit', schema);
