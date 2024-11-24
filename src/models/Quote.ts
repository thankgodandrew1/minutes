import mongoose, { Document, Schema, Model, models } from 'mongoose';

export interface IQuote extends Document {
  userId: string;
  quoteText: string;
  authorName: string;
  tags: string[];
  backgroundColor: string;
  createdAt: Date;
  updatedAt: Date;
  likes: string[];
}

const quoteSchema: Schema<IQuote> = new Schema(
  {
    userId: { type: String, required: true },
    quoteText: { type: String, required: true },
    authorName: { type: String, required: true },
    tags: { type: [String], default: [] },
    backgroundColor: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
    likes: { type: [String], default: [] },
  },
  { timestamps: true }
);

const Quote: Model<IQuote> =
  models.Quote || mongoose.model<IQuote>('Quote', quoteSchema);

export default Quote;
