import { Schema } from 'mongoose';
import { reusableModel } from '@/utils/model';

/** One private calendar link per person. Only a hash of the link's secret is stored. */
const schema = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    tokenHash: { type: String, required: true, unique: true },
    createdAt: String,
    lastUsedAt: { type: String, default: null },
  },
  { versionKey: false, collection: 'minutes_calendar_feeds' }
);
export default reusableModel('MinutesCalendarFeed', schema);
