import { Schema } from 'mongoose';
import { reusableModel } from '@/utils/model';
import { AVATAR_COLOR_IDS, AVATAR_ICONS, AVATAR_IMAGE_LIMIT } from '@/lib/minutes/avatars';

/** One profile picture or icon per person, shown in every workspace they belong to. */
const schema = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    kind: { type: String, enum: ['image', 'icon'], required: true },
    image: { type: String, maxlength: AVATAR_IMAGE_LIMIT },
    icon: { type: String, enum: [...AVATAR_ICONS] },
    color: { type: String, enum: AVATAR_COLOR_IDS },
    updatedAt: String,
  },
  { versionKey: false, collection: 'minutes_avatars' }
);
export default reusableModel('MinutesAvatar', schema);
