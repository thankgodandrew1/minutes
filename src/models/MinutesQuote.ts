import mongoose, { Schema } from 'mongoose';
const schema = new Schema({
  id: { type: String, unique: true, required: true },
  workspaceId: { type: String, required: true, index: true },
  ownerId: { type: String, required: true },
  text: { type: String, required: true, maxlength: 1000 },
  attribution: { type: String, maxlength: 200, default: '' },
  startAt: { type: String, required: true },
  endAt: { type: String, required: true },
  createdAt: { type: String, required: true },
  status: { type: String, enum: ['scheduled', 'cancelled'], default: 'scheduled' },
}, { versionKey: false, collection: 'minutes_workspace_quotes' });
schema.index({ workspaceId: 1, status: 1, startAt: 1, endAt: 1 });
export default mongoose.models.MinutesQuote || mongoose.model('MinutesQuote', schema);
