import { Schema } from 'mongoose';
import { reusableModel } from '@/utils/model';

const schema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    workspaceId: { type: String, required: true, index: true },
    witnessId: { type: String, required: true, index: true },
    userId: { type: String, required: true },
    probability: { type: Number, required: true, min: 1, max: 99 },
    expectedGroupProbability: { type: Number, required: true, min: 1, max: 99 },
    signal: { type: String, default: '', maxlength: 500 },
    createdAt: { type: String, required: true },
  },
  { collection: 'minutes_chorus', versionKey: false }
);

schema.index({ witnessId: 1, userId: 1 }, { unique: true });
schema.index({ workspaceId: 1, witnessId: 1 });
export default reusableModel('MinutesChorus', schema);
