export const APPROVAL_STATES = [
  'draft',
  'pending',
  'approved',
  'changes_requested',
] as const;
export const PUBLICATION_STATES = ['draft', 'published', 'archived'] as const;
/** Content can change only in these approval states, and only while unpublished. */
export const EDITABLE_APPROVALS = ['draft', 'changes_requested'] as const;
export const VISIBILITIES = [
  'private',
  'branch',
  'subspace',
  'workspace',
  'public',
] as const;
export const RECORD_ACTIONS = [
  'save',
  'submit',
  'approve',
  'request_changes',
  'publish',
  'archive',
  'unpublish',
  'set_visibility',
] as const;
export const approvalLabels = {
  draft: 'Draft',
  pending: 'In review',
  approved: 'Approved',
  changes_requested: 'Changes requested',
};
export const publicationLabels = {
  draft: 'Unpublished',
  published: 'Published',
  archived: 'Archived',
};
export const visibilityLabels = {
  private: 'Private',
  branch: 'Branch only',
  subspace: 'Subspace only',
  workspace: 'Workspace',
  public: 'Public',
};
