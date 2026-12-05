import { Schema } from 'mongoose';
import { reusableModel } from '@/utils/model';

/** Which reminders and digests each person has already been sent. Entries expire after 120 days. */
const schema = new Schema(
  {
    userId: { type: String, required: true },
    key: { type: String, required: true },
    sentAt: { type: Date, required: true },
  },
  { versionKey: false, collection: 'minutes_reminder_log' }
);
schema.index({ userId: 1, key: 1 }, { unique: true });
schema.index({ sentAt: 1 }, { expireAfterSeconds: 120 * 86400 });
export default reusableModel('MinutesReminderLog', schema);
