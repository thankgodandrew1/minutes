import mongoose, { Schema } from 'mongoose';
const schema = new Schema({
  id: { type: String, required: true, unique: true },
  workspaceId: { type: String, required: true, index: true },
  recordId: { type: String, required: true, index: true },
  storageId: { type: Schema.Types.ObjectId, required: true, select: false },
  filename: { type: String, required: true },
  mime: { type: String, required: true },
  size: { type: Number, required: true },
  uploaderId: { type: String, required: true },
  createdAt: { type: String, required: true },
  shareInMemories: { type: Boolean, default: false },
}, { versionKey: false, collection: 'minutes_attachments' });
schema.index({ workspaceId: 1, recordId: 1, createdAt: -1 });
schema.index({ workspaceId: 1, shareInMemories: 1, createdAt: -1 });
const AttachmentModel = mongoose.models.MinutesAttachment || mongoose.model('MinutesAttachment', schema);
export default AttachmentModel;
/** Total attachment bytes across the deployment, compared with MINUTES_FILE_STORAGE_MB. */
export async function storedAttachmentBytes(): Promise<number> {
  const [total] = await AttachmentModel.aggregate([{ $group: { _id: null, bytes: { $sum: '$size' } } }]);
  return total?.bytes || 0;
}
