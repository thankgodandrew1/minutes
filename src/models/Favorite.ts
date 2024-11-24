import mongoose from 'mongoose';

const favoriteSchema = new mongoose.Schema(
  {
    userSub: { type: String, required: true },
    quoteId: { type: String, required: true },
  },
  { timestamps: true }
);

export default mongoose.models.Favorite ||
  mongoose.model('Favorite', favoriteSchema);
