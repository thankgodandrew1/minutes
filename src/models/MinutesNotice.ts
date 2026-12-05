import { Schema } from 'mongoose';
import { reusableModel } from '@/utils/model';
import { NOTICE_KINDS } from '@/lib/minutes/notices';

/** Updates on records a person writes or reviews. Kept for 180 days. */
const schema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true },
    workspaceId: { type: String, required: true },
    workspaceName: { type: String, default: '' },
    recordId: { type: String, default: null },
    kind: { type: String, enum: NOTICE_KINDS, required: true },
    actorId: { type: String, required: true },
    actorName: { type: String, default: '' },
    title: { type: String, default: '', maxlength: 300 },
    text: { type: String, default: '', maxlength: 2000 },
    createdAt: { type: Date, required: true },
    readAt: { type: Date, default: null },
  },
  { versionKey: false, collection: 'minutes_notices' }
);
schema.index({ userId: 1, createdAt: -1 });
schema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 86400 });
export default reusableModel('MinutesNotice', schema);
