import { Schema } from 'mongoose';
import { reusableModel } from '@/utils/model';
import { MAJORITIES, VOTE_CHOICES } from '@/lib/minutes/resolutions';

const schema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    workspaceId: { type: String, required: true, index: true },
    branchId: { type: String, default: null },
    subspaceId: { type: String, default: null },
    proposerId: { type: String, required: true },
    proposerName: String,
    title: { type: String, required: true, maxlength: 200 },
    motion: { type: String, required: true, maxlength: 4000 },
    majority: { type: String, enum: MAJORITIES, required: true },
    quorum: { type: Number, min: 0, max: 100, required: true },
    quorumBasis: { type: String, enum: ['ballots', 'attendance', 'both'], default: 'ballots' },
    secret: { type: Boolean, default: false },
    eligibleIds: [String],
    ballots: [{ _id: false, userId: String, choice: { type: String, enum: VOTE_CHOICES }, at: String, castById: String }],
    attendanceIds: [String],
    proxies: [{ _id: false, fromId: String, toId: String, at: String }],
    restrictedToHeadquarters: { type: Boolean, default: false },
    deletedSpaceName: String,
    opensAt: String,
    closesAt: { type: String, required: true },
    status: { type: String, enum: ['open', 'closed', 'withdrawn'], default: 'open' },
    outcome: { type: String, enum: ['carried', 'defeated', 'no_quorum', null], default: null },
    closedAt: { type: String, default: null },
    closedEarlyBy: { type: String, default: null },
    revision: { type: Number, default: 1 },
    createdAt: String,
    updatedAt: String,
  },
  { versionKey: false, collection: 'minutes_resolutions' }
);
schema.index({ workspaceId: 1, status: 1, closesAt: 1 });
export default reusableModel('MinutesResolution', schema);
