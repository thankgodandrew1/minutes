import mongoose, { Schema } from 'mongoose';
import { MINUTES_COLLECTIONS } from '@/lib/minutes/storage';
import { ROLE_IDS } from '@/lib/minutes/roles';
const schema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    kind: {
      type: String,
      enum: ['organization', 'group', 'personal'],
      required: true,
    },
    members: [
      {
        _id: false,
        userId: String,
        name: String,
        email: String,
        role: {
          type: String,
          enum: ROLE_IDS,
        },
        branchIds: [String],
        branchGrants: [{ _id: false, branchId: String, access: { type: String, enum: ['viewer', 'editor', 'admin'] } }],
        subspaceGrants: [{ _id: false, subspaceId: String, access: { type: String, enum: ['viewer', 'editor', 'admin'] } }],
      },
    ],
    branches: [
      {
        _id: false,
        id: String,
        name: String,
        location: String,
        parentId: { type: String, default: null },
      },
    ],
    subspaces: [{ _id: false, id: String, name: String, createdAt: String }],
    subspaceRevision: { type: Number, default: 0, min: 0 },
    branchRevision: { type: Number, default: 0, min: 0 },
    spaceWriteRevision: { type: Number, default: 0, min: 0, select: false },
    description: { type: String, default: '', maxlength: 300 },
    printColor: { type: String, enum: ['purple', 'navy', 'green', 'maroon', 'teal', 'charcoal'], default: 'purple' },
    // Off until the owner turns it on: drafting sends the notes someone pastes to an AI provider.
    aiDrafting: { type: Boolean, default: false },
    createdAt: { type: String, required: true },
    invitations: { type: [Schema.Types.Mixed], default: [], select: false },
  },
  { versionKey: false, collection: MINUTES_COLLECTIONS.workspaces }
);
schema.index({ 'members.userId': 1 });
schema.index({ kind: 1, createdAt: -1 });
export default mongoose.models.MinutesWorkspace ||
  mongoose.model('MinutesWorkspace', schema);
