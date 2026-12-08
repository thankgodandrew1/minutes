import { ROLE_IDS, ROLE_PRESETS } from '@/lib/minutes/roles';
import type { Role, WorkspaceKind } from '@/lib/minutes/types';
export default function RolePresets({
  kind,
  currentRole,
}: {
  kind: WorkspaceKind;
  currentRole: Role;
}) {
  const roles = ROLE_IDS.filter(
    (role) =>
      kind === 'organization' ||
      (kind === 'group'
        ? ['owner', 'head_admin', 'member'].includes(role)
        : role === 'owner')
  );
  return (
    <section className="mn-panel mn-role-presets">
      <div className="mn-panel-heading">
        <h2>Role presets</h2>
        <p>
          Fixed roles for this pilot. Each assignment belongs to this workspace;
          branch roles apply only to explicitly selected branches.
        </p>
      </div>
      <div className="mn-table-wrap">
        <table className="mn-role-table">
          <thead>
            <tr>
              <th>Role</th>
              <th>Access scope</th>
              <th>Responsibilities</th>
            </tr>
          </thead>
          <tbody>
            {roles.map((role) => (
              <tr key={role}>
                <td>
                  <strong>
                    {kind === 'group' && role === 'head_admin'
                      ? 'Group administrator'
                      : ROLE_PRESETS[role].label}
                  </strong>
                  {currentRole === role && (
                    <span className="mn-count">Your role</span>
                  )}
                </td>
                <td>
                  {kind === 'personal'
                    ? 'Personal space'
                    : ROLE_PRESETS[role].scope}
                </td>
                <td>
                  {kind === 'personal'
                    ? 'Create and preserve your own records, and explicitly choose what to publish.'
                    : ROLE_PRESETS[role].description}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
