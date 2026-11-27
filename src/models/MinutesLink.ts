import { Schema } from 'mongoose';
import { reusableModel } from '@/utils/model';

const schema = new Schema({
  id: { type: String, required: true, unique: true },
  fromWorkspaceId: { type: String, required: true, index: true },
  fromRecordId: { type: String, required: true, index: true },
  targetWorkspaceId: { type: String, required: true },
  targetKind: { type: String, required: true, enum: ['record', 'action', 'goal', 'media'] },
  targetId: { type: String, required: true },
  targetRecordId: String,
  relation: { type: String, required: true, enum: ['implements', 'evidences', 'continues', 'related'] },
  note: { type: String, default: '', maxlength: 500 },
  creatorId: { type: String, required: true },
  creatorName: String,
  createdAt: String,
}, { versionKey: false, collection: 'minutes_links' });
schema.index({ fromWorkspaceId: 1, fromRecordId: 1, createdAt: -1 });
schema.index({ targetWorkspaceId: 1, targetKind: 1, targetId: 1 });
schema.index({ fromRecordId: 1, targetWorkspaceId: 1, targetKind: 1, targetId: 1, relation: 1 }, { unique: true });
export default reusableModel('MinutesLink', schema);
