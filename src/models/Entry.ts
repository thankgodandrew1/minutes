import mongoose, { Document, Schema, Model, models } from 'mongoose';

export interface IEntry extends Document {
  userId: string;
  title: string;
  description: string;
  content: string;
  date: string;
  tags: string[];
  updatedAt: Date;
  createdAt: Date;
}

const EntrySchema: Schema<IEntry> = new Schema(
  {
    userId: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    content: { type: String, required: true },
    date: { type: String, required: true },
    tags: [{ type: String, required: true }],
    updatedAt: { type: Date, default: Date.now },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const Entry: Model<IEntry> =
  models.Entry || mongoose.model<IEntry>('Entry', EntrySchema);

export default Entry;
