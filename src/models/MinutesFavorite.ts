import { Schema } from 'mongoose';
import { reusableModel } from '@/utils/model';
import { FAVORITE_KINDS } from '@/lib/minutes/favorites';

// One row per person per liked memory or quote. Separate from the legacy `favorites` collection.
const schema = new Schema(
  {
    workspaceId: { type: String, required: true },
    kind: { type: String, enum: FAVORITE_KINDS, required: true },
    itemId: { type: String, required: true },
    userId: { type: String, required: true },
    createdAt: { type: String, required: true },
  },
  { versionKey: false, collection: 'minutes_favorites' }
);
schema.index({ kind: 1, itemId: 1, userId: 1 }, { unique: true });
schema.index({ userId: 1, createdAt: -1 });
schema.index({ workspaceId: 1 });
export default reusableModel('MinutesFavorite', schema);
