// src/models/Organization.ts
import mongoose, { Document, Schema, Model, models } from 'mongoose';

export interface IOrganization extends Document {
  userId: string;
  organizationName: string;
  email: string;
  phoneNumber: string;
  address: string;
  industryType: string;
  websiteURL: string;
  contactPersonName: string;
  contactPersonEmail: string;
  contactPersonPhoneNumber: string;
  createdAt: Date;
  updatedAt: Date;
}

const OrganizationSchema: Schema<IOrganization> = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    organizationName: { type: String, required: true },
    email: { type: String, required: true },
    phoneNumber: { type: String, required: true },
    address: { type: String, required: true },
    industryType: { type: String, required: true },
    websiteURL: { type: String, required: true },
    contactPersonName: { type: String, required: true },
    contactPersonEmail: { type: String, required: true },
    contactPersonPhoneNumber: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const Organization: Model<IOrganization> =
  models.Organization ||
  mongoose.model<IOrganization>('Organization', OrganizationSchema);

export default Organization;
