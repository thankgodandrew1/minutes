import mongoose, { Document, Schema, Model, models } from 'mongoose';

export interface IFamily extends Document {
  userId: string;
  familyName: string;
  primaryContactName: string;
  primaryContactEmail: string;
  primaryContactPhoneNumber: string;
  homeAddress: string;
  numberOfFamilyMembers: number;
  familyMembers: { name: string; age: number }[];
  createdAt: Date;
  updatedAt: Date;
}

const FamilySchema: Schema<IFamily> = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    familyName: { type: String, required: true },
    primaryContactName: { type: String, required: true },
    primaryContactEmail: { type: String, required: true },
    primaryContactPhoneNumber: { type: String, required: true },
    homeAddress: { type: String, required: true },
    numberOfFamilyMembers: { type: Number, required: true },
    familyMembers: [
      {
        name: { type: String, required: true },
        age: { type: Number, required: true },
      },
    ],
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const Family: Model<IFamily> =
  models.Family || mongoose.model<IFamily>('Family', FamilySchema);

export default Family;
