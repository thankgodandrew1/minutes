import mongoose, { Schema } from 'mongoose';
const schema = new Schema({
  workspaceId: { type: String, required: true },
  recordId: { type: String, required: true },
  actionId: { type: String, required: true },
  userId: { type: String, required: true },
  done: { type: Boolean, required: true },
  updatedAt: { type: String, required: true },
}, { versionKey: false, collection: 'minutes_task_progress' });
schema.index({ recordId: 1, actionId: 1, userId: 1 }, { unique: true });
schema.index({ workspaceId: 1, userId: 1 });
export default mongoose.models.MinutesTaskProgress || mongoose.model('MinutesTaskProgress', schema);
