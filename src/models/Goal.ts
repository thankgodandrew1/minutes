import mongoose, { Document, Schema, Model, models } from 'mongoose';

export interface IGoal extends Document {
  userId: string;
  title: string;
  description: string;
  deadline: string;
  status: string;
  tasks: string[];
  priority: string;
  category: string;
  createdAt: Date;
  updatedAt: Date;
}

const GoalSchema: Schema<IGoal> = new Schema(
  {
    userId: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    deadline: { type: String, required: true },
    status: { type: String, required: true },
    tasks: { type: [String], default: [] },
    priority: { type: String, required: true },
    category: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
  }
);

const Goal: Model<IGoal> =
  models.Goal || mongoose.model<IGoal>('Goal', GoalSchema);

export default Goal;
