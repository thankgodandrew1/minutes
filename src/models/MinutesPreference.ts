import { Schema } from 'mongoose';
import { reusableModel } from '@/utils/model';

/** Personal settings that follow a person across workspaces. Missing means the defaults (all on). */
const schema = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    voteEmails: { type: Boolean, default: true },
    reminderEmails: { type: Boolean, default: true },
    weeklyDigest: { type: Boolean, default: true },
    reviewEmails: { type: Boolean, default: true },
    updatedAt: String,
  },
  { versionKey: false, collection: 'minutes_preferences' }
);
export default reusableModel('MinutesPreference', schema);
