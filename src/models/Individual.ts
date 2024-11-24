import mongoose, { Document, Schema, Model, models } from 'mongoose';

export interface IIndividual extends Document {
  userId: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  dateOfBirth: Date;
  homeAddress: string;
  createdAt: Date;
  updatedAt: Date;
}

const IndividualSchema: Schema<IIndividual> = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    fullName: { type: String, required: true },
    email: { type: String, required: true },
    phoneNumber: { type: String, required: true },
    dateOfBirth: { type: Date, required: true },
    homeAddress: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const Individual: Model<IIndividual> =
  models.Individual ||
  mongoose.model<IIndividual>('Individual', IndividualSchema);

export default Individual;
