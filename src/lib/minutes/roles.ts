import type { WorkspaceKind } from './types';

export const ROLE_IDS = [
  'owner',
  'head_admin',
  'branch_admin',
  'secretary',
  'member',
] as const;
export type RoleId = (typeof ROLE_IDS)[number];
export type PresetPermission =
  | 'workspace_oversight'
  | 'create_record'
  | 'edit_any_record'
  | 'edit_branch_record'
  | 'edit_own_record'
  | 'review_record'
  | 'publish_workspace'
  | 'publish_branch'
  | 'archive_record'
  | 'manage_members'
  | 'grant_administrator'
  | 'manage_branches'
  | 'view_record_history';
// History is a writer/reviewer capability, not part of ordinary published-record access.
interface RolePreset {
  label: string;
  description: string;
  scope: string;
  permissions: readonly PresetPermission[];
}
const administration: readonly PresetPermission[] = [
  'workspace_oversight',
  'create_record',
  'edit_any_record',
  'review_record',
  'publish_workspace',
  'publish_branch',
  'archive_record',
  'manage_members',
  'manage_branches',
  'view_record_history',
];

/** Fixed, code-defined presets. Member payloads cannot add permissions or roles. */
export const ROLE_PRESETS: Readonly<Record<RoleId, RolePreset>> = {
  owner: {
    label: 'Owner',
    description:
      'Workspace oversight, headquarters records, review decisions, publishing, and administrator assignment.',
    scope: 'Entire workspace',
    permissions: [...administration, 'grant_administrator'],
  },
  head_admin: {
    label: 'Headquarters admin',
    description:
      'Oversee every branch, review and publish headquarters records and anything branches send to headquarters, and manage branches. Branches decide on their own records.',
    scope: 'Entire workspace',
    permissions: administration,
  },
  branch_admin: {
    label: 'Branch admin',
    description:
      'Review, approve, publish, unpublish and archive their branch’s own records, and manage its members and invitations. Records sent to headquarters are reviewed there.',
    scope: 'Exact assigned branches',
    permissions: [
      'create_record',
      'edit_branch_record',
      'publish_branch',
      'view_record_history',
    ],
  },
  secretary: {
    label: 'Secretary',
    description: 'Create records, edit own drafts, and submit them for review.',
    scope: 'Own records in exact assigned branches',
    permissions: ['create_record', 'edit_own_record', 'view_record_history'],
  },
  member: {
    label: 'Member',
    description:
      'Read published records for an allowed audience; no creation, approval, or publishing rights.',
    scope: 'Permitted records',
    permissions: [],
  },
};
export const roleLabels: Record<RoleId, string> = {
  owner: ROLE_PRESETS.owner.label,
  head_admin: ROLE_PRESETS.head_admin.label,
  branch_admin: ROLE_PRESETS.branch_admin.label,
  secretary: ROLE_PRESETS.secretary.label,
  member: ROLE_PRESETS.member.label,
};
export function hasPresetPermission(
  role: RoleId,
  permission: PresetPermission
) {
  return (
    ROLE_IDS.includes(role) &&
    ROLE_PRESETS[role].permissions.includes(permission)
  );
}
export function assignableRoles(
  kind: WorkspaceKind,
  actorRole: RoleId
): RoleId[] {
  if (kind === 'organization' && actorRole === 'branch_admin')
    return ['member', 'secretary', 'branch_admin'];
  if (kind === 'personal' || !hasPresetPermission(actorRole, 'manage_members'))
    return [];
  return [
    'member',
    ...(kind === 'organization'
      ? (['secretary', 'branch_admin'] as const)
      : []),
    ...(hasPresetPermission(actorRole, 'grant_administrator')
      ? (['head_admin'] as const)
      : []),
  ];
}
