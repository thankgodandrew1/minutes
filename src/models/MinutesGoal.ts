import mongoose, { Schema } from 'mongoose';
import { VISIBILITIES } from '@/lib/minutes/states';
const schema = new Schema({
  id: { type: String, required: true, unique: true }, workspaceId: { type: String, required: true, index: true },
  branchId: { type: String, default: null }, subspaceId: { type: String, default: null },
  creatorId: { type: String, required: true }, title: { type: String, required: true }, description: String,
  targetDate: String, visibility: { type: String, enum: VISIBILITIES, required: true },
  status: { type: String, enum: ['active', 'paused', 'completed'], default: 'active' },
  milestones: [{ _id: false, id: String, title: String, assigneeIds: [String], done: Boolean }],
  revision: { type: Number, default: 1 }, createdAt: String, updatedAt: String,
}, { versionKey: false, collection: 'minutes_goals' });
schema.index({ workspaceId: 1, branchId: 1, subspaceId: 1, updatedAt: -1 });
export default mongoose.models.MinutesGoal || mongoose.model('MinutesGoal', schema);
