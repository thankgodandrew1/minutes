import type { ReactNode } from 'react';
import {
  FiArrowRight,
  FiCheckCircle,
  FiEdit3,
  FiFileText,
  FiLayers,
  FiMail,
  FiShield,
  FiTarget,
} from 'react-icons/fi';
import {
  branchAccess,
  isHeadquarters,
  membership,
  subspaceAccess,
} from '@/lib/minutes/permissions';
import {
  roleLabels,
  type MinutesRecord,
  type Workspace,
} from '@/lib/minutes/types';
import type { MinutesGoal } from '@/lib/minutes/goals';
import { formatDate, initials } from './shared';
import { AvatarFace, AvatarPicker } from './Avatar';
import { Badged, BadgeShelf, roleName } from './PersonBadges';
import { recognitionsFor } from '@/lib/minutes/badges';
import { accessLabels, type Identity } from './context';

const kindLabels = {
  organization: 'Organization',
  group: 'Family & group',
  personal: 'Personal',
};

export default function ProfileView({
  demo,
  identity,
  workspaces,
  records,
  goals,
  currentWorkspaceId,
  onOpenWorkspace,
  onOpenRecord,
  actions,
  children,
  notify,
}: {
  notify: (message: string) => void;
  demo: boolean;
  identity: Identity;
  workspaces: Workspace[];
  records: MinutesRecord[];
  goals: MinutesGoal[];
  currentWorkspaceId: string;
  onOpenWorkspace: (id: string) => void;
  onOpenRecord: (record: MinutesRecord) => void;
  actions: ReactNode;
  /** Extra panels shown at the end of the main column. */
  children?: ReactNode;
}) {
  const authored = records.filter((record) => record.authorId === identity.id);
  const current = workspaces.find((space) => space.id === currentWorkspaceId);
  const currentRole = current && membership(current, identity.id)?.role;
  const recognitions = recognitionsFor(identity.id, records, goals);
  const earned = recognitions.filter((item) => item.earned).length;
  const approvedByMe = records.filter((record) =>
    record.history.some(
      (event) => event.action === 'approve' && event.actorId === identity.id
    )
  );
  const myTasks = records.flatMap((record) =>
    record.actions
      .filter(
        (action) => action.assigneeIds?.includes(identity.id) && !action.done
      )
      .map((action) => ({ action, record }))
  );
  const myMilestones = goals.flatMap((goal) =>
    goal.milestones.filter(
      (item) => item.assigneeIds.includes(identity.id) && !item.done
    )
  );
  const spacesFor = (space: Workspace) => {
    const me = membership(space, identity.id);
    if (!me) return [];
    if (isHeadquarters(me)) return [];
    return [
      ...space.branches
        .filter((branch) => branchAccess(me, branch.id))
        .map(
          (branch) =>
            `${branch.name} · ${accessLabels[branchAccess(me, branch.id)!]}`
        ),
      ...(space.subspaces || [])
        .filter((item) => subspaceAccess(me, item.id))
        .map(
          (item) =>
            `${item.name} · ${accessLabels[subspaceAccess(me, item.id)!]}`
        ),
    ];
  };

  return (
    <div className="mn-profile-layout">
      <section className="mn-profile-card">
        <Badged large role={currentRole} roleLabel={current && currentRole && roleName(current.kind, currentRole)}>
          <span className="mn-profile-avatar"><AvatarFace userId={identity.id} name={identity.name} /></span>
        </Badged>
        <h2>{identity.name}</h2>
        <p>
          <FiMail /> {identity.email}
        </p>
        {demo && <span className="mn-demo-chip">DEMO PERSON</span>}
        <AvatarPicker userId={identity.id} name={identity.name} demo={demo} notify={notify} />
        <div className="mn-profile-actions">{actions}</div>
      </section>
      <div className="mn-profile-main">
        <section className="mn-profile-stats" aria-label="Your activity">
          <div>
            <FiEdit3 />
            <strong>{authored.length}</strong>
            <span>records written</span>
          </div>
          <div>
            <FiCheckCircle />
            <strong>{approvedByMe.length}</strong>
            <span>records approved</span>
          </div>
          <div>
            <FiFileText />
            <strong>{myTasks.length}</strong>
            <span>open action items</span>
          </div>
          <div>
            <FiTarget />
            <strong>{myMilestones.length}</strong>
            <span>milestones to do</span>
          </div>
        </section>
        <section className="mn-panel mn-profile-section">
          <div className="mn-panel-heading">
            <h2>
              Badges{' '}
              <span className="mn-count">
                {earned} of {recognitions.length}
              </span>
            </h2>
            <p>Earned by keeping good records. Counted from the records and goals you can see.</p>
          </div>
          <BadgeShelf items={recognitions} />
        </section>
        <section className="mn-panel mn-profile-section">
          <div className="mn-panel-heading">
            <h2>
              Your workspaces{' '}
              <span className="mn-count">{workspaces.length}</span>
            </h2>
          </div>
          <ul className="mn-profile-spaces">
            {workspaces.map((space) => {
              const me = membership(space, identity.id);
              const scoped = spacesFor(space);
              return (
                <li key={space.id}>
                  <span className="mn-workspace-avatar">
                    {initials(space.name)}
                  </span>
                  <span className="mn-profile-space-name">
                    <strong>{space.name}</strong>
                    <small>
                      {kindLabels[space.kind]} ·{' '}
                      {me
                        ? space.kind === 'group' && me.role === 'head_admin'
                          ? 'Group administrator'
                          : roleLabels[me.role]
                        : 'Not a member'}
                    </small>
                    {!!scoped.length && (
                      <span className="mn-chip-row">
                        {scoped.map((label) => (
                          <span key={label} className="mn-access-chip">
                            <FiLayers /> {label}
                          </span>
                        ))}
                      </span>
                    )}
                    {me && isHeadquarters(me) && space.kind !== 'personal' && (
                      <span className="mn-chip-row">
                        <span className="mn-access-chip">
                          <FiShield /> Oversight of the whole workspace
                        </span>
                      </span>
                    )}
                  </span>
                  {space.id === currentWorkspaceId ? (
                    <span className="mn-branch-tag">Current</span>
                  ) : (
                    <button
                      className="mn-text-button"
                      onClick={() => onOpenWorkspace(space.id)}
                    >
                      Open <FiArrowRight />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
        <section className="mn-panel mn-profile-section">
          <div className="mn-panel-heading">
            <h2>
              Assigned to you <span className="mn-count">{myTasks.length}</span>
            </h2>
            {!demo && (
              <p>Action items from records in the workspace you have open.</p>
            )}
          </div>
          {myTasks.length ? (
            <ul className="mn-profile-tasks">
              {myTasks.map(({ action, record }) => (
                <li key={`${record.id}-${action.id}`}>
                  <button onClick={() => onOpenRecord(record)}>
                    <span>
                      <strong>{action.title}</strong>
                      <small>{record.title}</small>
                    </span>
                    <span>
                      {action.dueDate
                        ? `Due ${formatDate(action.dueDate)}`
                        : 'No due date'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mn-table-footer">
              Nothing assigned to you right now.
            </p>
          )}
        </section>
        {children}
      </div>
    </div>
  );
}
