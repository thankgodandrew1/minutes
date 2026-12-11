import { useState, type FormEvent } from 'react';
import {
  FiCheck,
  FiChevronRight,
  FiCopy,
  FiEdit3,
  FiFileText,
  FiLayers,
  FiMail,
  FiPlus,
  FiShield,
  FiTrash2,
  FiUserPlus,
  FiX,
} from 'react-icons/fi';
import { branchRows } from '@/lib/minutes/branches';
import {
  branchAccess,
  canCreate,
  isHeadquarters,
  subspaceAccess,
} from '@/lib/minutes/permissions';
import { approvalLabels, publicationLabels } from '@/lib/minutes/states';
import {
  roleLabels,
  type Branch,
  type Member,
  type MinutesRecord,
  type Role,
} from '@/lib/minutes/types';
import type { InvitationSummary } from '@/lib/minutes/invitations';
import { Dialog, formatDate, request, useConfirm } from './shared';
import { AvatarFace } from './Avatar';
import { Badged, roleName } from './PersonBadges';
import { activeRecently, lastActivity } from '@/lib/minutes/badges';
import {
  accessHelp,
  accessLabels,
  type Access,
  type ViewContext,
} from './context';

type Kind = 'branch' | 'subspace';
interface Space {
  id: string;
  name: string;
  detail: string;
  path: string;
  depth: number;
  branch?: Branch;
}
const ACCESS: Access[] = ['viewer', 'editor', 'admin'];
const COLORS = [
  '#7052ce',
  '#2a9d8f',
  '#e76f51',
  '#e9a23b',
  '#4a7fd4',
  '#c2508e',
];
/** Branch invitations carry a role preset; subspace invitations carry an explicit grant. */
const branchRoleFor: Record<Access, Role> = {
  viewer: 'member',
  editor: 'secretary',
  admin: 'branch_admin',
};

export function accessIn(
  person: Member,
  kind: Kind,
  id: string
): Access | undefined {
  return kind === 'branch'
    ? branchAccess(person, id)
    : subspaceAccess(person, id);
}
/** Mirrors the server's scope-members change for the local demo. */
function applyGrant(
  person: Member,
  kind: Kind,
  id: string,
  access: Access | null
): Member {
  if (kind === 'branch')
    return {
      ...person,
      branchIds: access
        ? person.branchIds
        : person.branchIds.filter((branchId) => branchId !== id),
      branchGrants: [
        ...(person.branchGrants || []).filter((grant) => grant.branchId !== id),
        ...(access ? [{ branchId: id, access }] : []),
      ],
    };
  return {
    ...person,
    subspaceGrants: [
      ...(person.subspaceGrants || []).filter(
        (grant) => grant.subspaceId !== id
      ),
      ...(access ? [{ subspaceId: id, access }] : []),
    ],
  };
}
function nameFromEmail(email: string) {
  return email
    .split('@')[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');
}

export default function SpacesView({
  ctx,
  kind,
  records,
  invitations,
  setInvitations,
  onAddBranch,
  onEditBranch,
  onNewRecord,
  onShowRecords,
  onOpenRecord,
  onDeleteSpace,
}: {
  ctx: ViewContext;
  kind: Kind;
  records: MinutesRecord[];
  invitations: InvitationSummary[];
  setInvitations: (
    update: (all: InvitationSummary[]) => InvitationSummary[]
  ) => void;
  onAddBranch: () => void;
  onEditBranch: (branch: Branch) => void;
  onNewRecord: (spaceId: string) => void;
  onShowRecords: (spaceId: string) => void;
  onOpenRecord: (record: MinutesRecord) => void;
  onDeleteSpace: (kind: Kind, id: string, destination: string | null, confirmName: string) => Promise<boolean>;
}) {
  const confirm = useConfirm();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const { workspace, member, demo, run, notify, busy, updateWorkspace } = ctx;
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [spaceName, setSpaceName] = useState('');
  const [addUserId, setAddUserId] = useState('');
  const [addAccess, setAddAccess] = useState<Access>('viewer');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteAccess, setInviteAccess] = useState<Access>('viewer');
  const [inviteLink, setInviteLink] = useState('');
  const headquarters = !!member && isHeadquarters(member);
  const noun = kind === 'branch' ? 'branch' : 'subspace';

  const spaces: Space[] =
    kind === 'branch'
      ? branchRows(workspace.branches).map(({ branch, depth, path }) => ({
          id: branch.id,
          name: branch.name,
          detail: branch.location || 'Location not set',
          path,
          depth,
          branch,
        }))
      : (workspace.subspaces || [])
          // Subspace names stay private to the people who were granted access.
          .filter(
            (space) =>
              headquarters || (member && subspaceAccess(member, space.id))
          )
          .map((space) => ({
            id: space.id,
            name: space.name,
            detail: `Created ${formatDate(space.createdAt, true)}`,
            path: space.name,
            depth: 0,
          }));
  const open = spaces.find((space) => space.id === openId);
  const canManage = (spaceId: string) =>
    !!member && (headquarters || accessIn(member, kind, spaceId) === 'admin');
  const inSpace = (record: MinutesRecord, spaceId: string) =>
    kind === 'branch'
      ? record.branchId === spaceId
      : record.subspaceId === spaceId;
  const people = (spaceId: string) =>
    workspace.members.filter(
      (person) => !isHeadquarters(person) && accessIn(person, kind, spaceId)
    );
  const oversight = workspace.members.filter((person) =>
    isHeadquarters(person)
  );

  function openSpace(id: string) {
    setOpenId(id);
    setAddUserId('');
    setInviteEmail('');
    setInviteLink('');
  }
  async function setAccess(
    person: Member,
    spaceId: string,
    access: Access | null
  ) {
    const place = spaces.find((space) => space.id === spaceId)?.name || `this ${noun}`;
    const current = accessIn(person, kind, spaceId);
    const ok = await confirm(
      access === null
        ? { title: `Remove ${person.name} from ${place}?`, message: 'They lose access to its restricted records straight away.', confirmLabel: 'Remove', danger: true }
        : current
          ? { title: `Change ${person.name}'s access in ${place}?`, message: `${accessLabels[current]} becomes ${accessLabels[access]}: ${accessHelp[access].toLowerCase()}.`, confirmLabel: 'Change access' }
          : { title: `Give ${person.name} access to ${place}?`, message: `${accessLabels[access]}: ${accessHelp[access].toLowerCase()}.`, confirmLabel: 'Give access' }
    );
    if (!ok) return false;
    await run(async () => {
      if (demo) {
        updateWorkspace((space) => ({
          ...space,
          members: space.members.map((entry) =>
            entry.userId === person.userId ? applyGrant(entry, kind, spaceId, access) : entry
          ),
        }));
      } else {
        const result = await request('scope-members', 'PATCH', {
          workspaceId: workspace.id,
          userId: person.userId,
          scope: kind,
          scopeId: spaceId,
          access,
        });
        // The answer is the person as you may see them; null means they left your view.
        updateWorkspace((space) => ({
          ...space,
          members: result.member
            ? space.members.map((entry) => (entry.userId === person.userId ? result.member : entry))
            : space.members.filter((entry) => entry.userId !== person.userId),
        }));
      }
      notify(
        access
          ? `${person.name} ${accessLabels[access].toLowerCase()} in ${open?.name || `this ${noun}`}.`
          : `${person.name} no longer has access to ${open?.name || `this ${noun}`}.`
      );
    });
    return true;
  }
  async function createSubspace(event: FormEvent) {
    event.preventDefault();
    if (!(await confirm({
      title: `Create the subspace “${spaceName.trim()}”?`,
      message: 'Only the people you add, and group administrators, will see it.',
      confirmLabel: 'Create subspace',
    }))) return;
    await run(async () => {
      const result = demo
        ? {
            subspace: {
              id: crypto.randomUUID(),
              name: spaceName.trim(),
              createdAt: new Date().toISOString(),
            },
          }
        : await request('subspaces', 'POST', {
            workspaceId: workspace.id,
            name: spaceName,
          });
      updateWorkspace((space) => ({
        ...space,
        subspaces: [...(space.subspaces || []), result.subspace],
        subspaceRevision:
          result.subspaceRevision || (space.subspaceRevision || 0) + 1,
      }));
      setCreating(false);
      setSpaceName('');
      notify(
        `${result.subspace.name} created. Add the people who belong in it.`
      );
      openSpace(result.subspace.id);
    });
  }
  async function invite(event: FormEvent, spaceId: string) {
    event.preventDefault();
    const email = inviteEmail.trim().toLowerCase();
    const place = spaces.find((space) => space.id === spaceId)?.name || `this ${noun}`;
    // Someone already in the workspace gets the access directly. In the demo the full member
    // list is searched, as the server does for people outside the inviter's view.
    const existing = (demo ? ctx.allMembers : workspace.members).find(
      (person) => person.email.toLowerCase() === email
    );
    if (existing) {
      if (isHeadquarters(existing)) {
        notify(
          `${existing.name} already sees every ${noun} through headquarters oversight.`
        );
        return;
      }
      await setAccess(existing, spaceId, inviteAccess);
      setInviteEmail('');
      return;
    }
    if (!(await confirm({
      title: `Invite ${email} to ${place}?`,
      message: `${accessLabels[inviteAccess]}: ${accessHelp[inviteAccess].toLowerCase()}. ${demo ? 'In the demo they join straight away.' : 'They get a private link that works once and expires in 7 days.'}`,
      confirmLabel: 'Invite',
    }))) return;
    await run(async () => {
      if (demo) {
        const joined: Member = {
          userId: `demo-${crypto.randomUUID()}`,
          name: nameFromEmail(email) || email,
          email,
          role: kind === 'branch' ? branchRoleFor[inviteAccess] : 'member',
          branchIds: kind === 'branch' ? [spaceId] : [],
          ...(kind === 'subspace'
            ? {
                subspaceGrants: [{ subspaceId: spaceId, access: inviteAccess }],
              }
            : {}),
        };
        updateWorkspace((space) => ({
          ...space,
          members: [...space.members, joined],
        }));
        setInviteEmail('');
        notify(
          `${joined.name} joined. In a real workspace they get an email with a private link that expires in 7 days.`
        );
        return;
      }
      const result = await request('invitations', 'POST', {
        workspaceId: workspace.id,
        email,
        ...(kind === 'branch'
          ? { role: branchRoleFor[inviteAccess], branchIds: [spaceId] }
          : {
              role: 'member',
              branchIds: [],
              subspaceGrants: [{ subspaceId: spaceId, access: inviteAccess }],
            }),
      });
      if (result.added) {
        const joined: Member | null = result.member;
        if (joined)
          updateWorkspace((space) => ({
            ...space,
            members: space.members.some((person) => person.userId === joined.userId)
              ? space.members.map((person) => (person.userId === joined.userId ? joined : person))
              : [...space.members, joined],
          }));
        setInviteEmail('');
        notify(`${joined?.name || email} was already in this workspace and now has access to ${place}.`);
        return;
      }
      setInviteLink(result.url);
      if (result.emailed) notify(`We emailed the invitation to ${email}. You can also share the link below.`);
      setInvitations((all) => [
        ...all.filter((item) => item.email !== email),
        result.invitation,
      ]);
    });
  }
  async function revoke(invitation: InvitationSummary) {
    if (!(await confirm({
      title: `Revoke the invitation for ${invitation.email}?`,
      message: 'The link stops working immediately. You can invite them again later.',
      confirmLabel: 'Revoke',
      danger: true,
    }))) return;
    await run(async () => {
      if (!demo)
        await request('invitations', 'POST', {
          workspaceId: workspace.id,
          action: 'revoke',
          invitationId: invitation.id,
        });
      setInvitations((all) => all.filter((item) => item.id !== invitation.id));
      notify(`Invitation for ${invitation.email} revoked.`);
    });
  }

  return (
    <>
      <div className="mn-space-toolbar">
        <p>
          {kind === 'branch'
            ? 'Each branch has its own people. Parent branches do not see child branch records unless someone is added there too.'
            : 'Subspaces keep part of the group private: only the people you add can see what is shared there.'}
        </p>
        {headquarters &&
          (kind === 'branch' ? (
            <button className="mn-button mn-primary" onClick={onAddBranch}>
              <FiPlus /> Add branch
            </button>
          ) : (
            <button
              className="mn-button mn-primary"
              onClick={() => setCreating(true)}
            >
              <FiPlus /> New subspace
            </button>
          ))}
      </div>
      {spaces.length ? (
        <div className="mn-space-grid">
          {spaces.map((space, index) => {
            const members = people(space.id);
            const mine =
              member &&
              (headquarters
                ? 'Headquarters'
                : accessIn(member, kind, space.id));
            const count = records.filter((record) =>
              inSpace(record, space.id)
            ).length;
            return (
              <article className="mn-space-card" key={space.id}>
                <header>
                  <span
                    className="mn-space-mark"
                    style={{ background: COLORS[index % COLORS.length] }}
                  >
                    {space.name.slice(0, 1)}
                  </span>
                  <span
                    className={`mn-access-chip ${mine ? '' : 'mn-access-none'}`}
                  >
                    {mine === 'Headquarters' ? (
                      <>
                        <FiShield /> Oversight
                      </>
                    ) : mine ? (
                      accessLabels[mine as Access]
                    ) : (
                      'Not a member'
                    )}
                  </span>
                </header>
                <h3>{space.name}</h3>
                <p className="mn-space-detail">
                  {kind === 'branch' && space.depth > 0
                    ? `${space.path} · `
                    : ''}
                  {space.detail}
                </p>
                <div className="mn-space-stats">
                  <span>
                    <strong>{count}</strong>{' '}
                    {count === 1 ? 'record' : 'records'}
                  </span>
                  <span>
                    <strong>{members.length}</strong>{' '}
                    {members.length === 1 ? 'person' : 'people'}
                  </span>
                </div>
                <div
                  className="mn-avatar-stack"
                  aria-label={`${members.length} people`}
                >
                  {members.slice(0, 5).map((person) => (
                    <span
                      key={person.userId}
                      className="mn-avatar"
                      title={person.name}
                    >
                      <AvatarFace userId={person.userId} name={person.name} />
                    </span>
                  ))}
                  {members.length > 5 && (
                    <span className="mn-avatar mn-avatar-more">
                      +{members.length - 5}
                    </span>
                  )}
                  {!members.length && (
                    <span className="mn-space-empty-people">
                      No one added yet
                    </span>
                  )}
                </div>
                <footer>
                  <button
                    className="mn-button mn-primary"
                    onClick={() => openSpace(space.id)}
                  >
                    {canManage(space.id) ? (
                      <>
                        <FiUserPlus /> People & access
                      </>
                    ) : (
                      'Open'
                    )}
                  </button>
                  <button
                    className="mn-text-button"
                    onClick={() => onShowRecords(space.id)}
                  >
                    Records <FiChevronRight />
                  </button>
                </footer>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="mn-panel mn-empty">
          <FiLayers />
          <h3>
            {kind === 'branch'
              ? 'Your organization, connected'
              : 'Make room for smaller circles'}
          </h3>
          <p>
            {kind === 'branch'
              ? 'Add branches, then add the people who run them.'
              : headquarters
                ? 'Create a subspace — a reunion committee, a savings circle — and invite the people who belong there.'
                : 'You have not been added to a subspace yet.'}
          </p>
          {headquarters && kind === 'subspace' && (
            <button
              className="mn-button mn-primary"
              onClick={() => setCreating(true)}
            >
              <FiPlus /> New subspace
            </button>
          )}
        </div>
      )}

      {creating && (
        <Dialog title="New subspace" onClose={() => setCreating(false)}>
          <form className="mn-editor" onSubmit={createSubspace}>
            <p>
              A subspace is a private corner of the group. Only the people you
              add — and group administrators — can see its records and goals.
            </p>
            <label>
              Name
              <input
                required
                autoFocus
                maxLength={100}
                value={spaceName}
                placeholder="e.g. Family reunion 2027"
                onChange={(event) => setSpaceName(event.target.value)}
              />
            </label>
            <div className="mn-dialog-footer">
              <button
                type="button"
                className="mn-button mn-secondary"
                onClick={() => setCreating(false)}
              >
                Cancel
              </button>
              <button className="mn-button mn-primary" disabled={busy}>
                Create subspace
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {open && (
        <Dialog title={open.name} onClose={() => setOpenId(null)} wide>
          <div className="mn-space-detail-panel">
            <p className="mn-space-detail">
              {kind === 'branch'
                ? `${open.path} · ${open.detail}`
                : open.detail}
              {kind === 'branch' && open.branch && canManage(open.id) && (
                <button
                  className="mn-text-button"
                  onClick={() => {
                    setOpenId(null);
                    onEditBranch(open.branch!);
                  }}
                >
                  <FiEdit3 /> Edit branch
                </button>
              )}
            </p>

            <section className="mn-space-section">
              <h3>
                People with access{' '}
                <span className="mn-count">{people(open.id).length}</span>
              </h3>
              <ul className="mn-people-list">
                {people(open.id).map((person) => {
                  const access = accessIn(person, kind, open.id)!;
                  return (
                    <li key={person.userId}>
                      <Badged role={person.role} roleLabel={roleName(ctx.workspace.kind, person.role)} active={activeRecently(lastActivity(person.userId, records))}>
                        <span className="mn-avatar"><AvatarFace userId={person.userId} name={person.name} /></span>
                      </Badged>
                      <span className="mn-people-name">
                        <strong>
                          {person.name}
                          {person.userId === ctx.identity.id ? ' (you)' : ''}
                        </strong>
                        <small>{person.email}</small>
                      </span>
                      {canManage(open.id) &&
                      person.userId !== ctx.identity.id ? (
                        <>
                          <select
                            aria-label={`${person.name} access`}
                            value={access}
                            disabled={busy}
                            onChange={(event) =>
                              setAccess(
                                person,
                                open.id,
                                event.target.value as Access
                              )
                            }
                          >
                            {ACCESS.map((level) => (
                              <option key={level} value={level}>
                                {accessLabels[level]}
                              </option>
                            ))}
                          </select>
                          <button
                            className="mn-icon-button"
                            aria-label={`Remove ${person.name}`}
                            disabled={busy}
                            onClick={() => setAccess(person, open.id, null)}
                          >
                            <FiX />
                          </button>
                        </>
                      ) : (
                        <span className="mn-access-chip">
                          {accessLabels[access]}
                        </span>
                      )}
                    </li>
                  );
                })}
                {!people(open.id).length && (
                  <li className="mn-people-empty">
                    No one has been added to this {noun} yet.
                  </li>
                )}
              </ul>
              <p className="mn-oversight-note">
                <FiShield />
                {oversight.length
                  ? `${oversight.map((person) => person.name).join(', ')} ${kind === 'branch' ? 'can read and review every branch from headquarters.' : 'see every subspace as group administrators.'}`
                  : kind === 'branch'
                    ? 'Headquarters can read and review the records in this branch.'
                    : 'Group administrators can see every subspace.'}
              </p>
            </section>

            {canManage(open.id) && (
              <div className="mn-space-forms">
                <form
                  className="mn-space-section"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const person = workspace.members.find(
                      (entry) => entry.userId === addUserId
                    );
                    if (person)
                      setAccess(person, open.id, addAccess).then(() =>
                        setAddUserId('')
                      );
                  }}
                >
                  <h3>
                    <FiUserPlus /> Add someone already here
                  </h3>
                  <label>
                    Person
                    <select
                      required
                      value={addUserId}
                      onChange={(event) => setAddUserId(event.target.value)}
                    >
                      <option value="">Choose a member…</option>
                      {workspace.members
                        .filter(
                          (person) =>
                            !isHeadquarters(person) &&
                            !accessIn(person, kind, open.id)
                        )
                        .map((person) => (
                          <option key={person.userId} value={person.userId}>
                            {person.name} · {roleLabels[person.role]}
                          </option>
                        ))}
                    </select>
                  </label>
                  <AccessPicker
                    value={addAccess}
                    onChange={setAddAccess}
                    name="add-access"
                  />
                  <button
                    className="mn-button mn-secondary"
                    disabled={busy || !addUserId}
                  >
                    Add to {open.name}
                  </button>
                </form>
                <form
                  className="mn-space-section"
                  onSubmit={(event) => invite(event, open.id)}
                >
                  <h3>
                    <FiMail /> Invite by email
                  </h3>
                  <label>
                    Email address
                    <input
                      type="email"
                      required
                      maxLength={254}
                      value={inviteEmail}
                      placeholder="name@example.com"
                      onChange={(event) => {
                        setInviteEmail(event.target.value);
                        setInviteLink('');
                      }}
                    />
                  </label>
                  <AccessPicker
                    value={inviteAccess}
                    onChange={setInviteAccess}
                    name="invite-access"
                  />
                  <button className="mn-button mn-primary" disabled={busy}>
                    Invite to {open.name}
                  </button>
                  {inviteLink && (
                    <div className="mn-invite-link">
                      <p>
                        Send this link to {inviteEmail}. Only that verified
                        email can use it, within 7 days. They will see{' '}
                        {open.name} and nothing else that is restricted.
                      </p>
                      <div>
                        <input
                          readOnly
                          value={inviteLink}
                          onFocus={(event) => event.target.select()}
                        />
                        <button
                          type="button"
                          className="mn-button mn-secondary"
                          onClick={() =>
                            run(async () => {
                              await navigator.clipboard.writeText(inviteLink);
                              notify('Invitation link copied.');
                            })
                          }
                        >
                          <FiCopy /> Copy
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              </div>
            )}

            {canManage(open.id) &&
              (() => {
                const pending = invitations.filter((item) =>
                  kind === 'branch'
                    ? item.branchIds.includes(open.id)
                    : item.subspaceGrants?.some(
                        (grant) => grant.subspaceId === open.id
                      )
                );
                return pending.length ? (
                  <section className="mn-space-section">
                    <h3>
                      Waiting to join{' '}
                      <span className="mn-count">{pending.length}</span>
                    </h3>
                    <ul className="mn-people-list">
                      {pending.map((item) => {
                        const access =
                          kind === 'branch'
                            ? (Object.keys(branchRoleFor) as Access[]).find(
                                (level) => branchRoleFor[level] === item.role
                              ) || 'viewer'
                            : item.subspaceGrants.find(
                                (grant) => grant.subspaceId === open.id
                              )?.access || 'viewer';
                        return (
                          <li key={item.id}>
                            <span className="mn-avatar">
                              <FiMail />
                            </span>
                            <span className="mn-people-name">
                              <strong>{item.email}</strong>
                              <small>
                                {accessLabels[access]} · expires{' '}
                                {formatDate(item.expiresAt)}
                              </small>
                            </span>
                            {item.canRevoke && (
                              <button
                                className="mn-button mn-secondary"
                                disabled={busy}
                                onClick={() => revoke(item)}
                              >
                                Revoke
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ) : null;
              })()}

            <section className="mn-space-section">
              <div className="mn-space-section-heading">
                <h3>
                  <FiFileText /> Records in {open.name}
                </h3>
                {member &&
                  canCreate(
                    member,
                    kind === 'branch' ? open.id : null,
                    kind === 'subspace' ? open.id : null
                  ) && (
                    <button
                      className="mn-button mn-secondary"
                      onClick={() => {
                        setOpenId(null);
                        onNewRecord(open.id);
                      }}
                    >
                      <FiPlus /> New record here
                    </button>
                  )}
              </div>
              <ul className="mn-space-records">
                {records
                  .filter((record) => inSpace(record, open.id))
                  .slice(0, 6)
                  .map((record) => (
                    <li key={record.id}>
                      <button
                        onClick={() => {
                          setOpenId(null);
                          onOpenRecord(record);
                        }}
                      >
                        <span>
                          <strong>{record.title}</strong>
                          <small>
                            {formatDate(record.date, true)} ·{' '}
                            {record.authorName}
                          </small>
                        </span>
                        <span className="mn-space-record-state">
                          {record.approval === 'approved'
                            ? publicationLabels[record.publication]
                            : approvalLabels[record.approval]}
                          {record.approval === 'approved' &&
                            record.publication === 'published' && <FiCheck />}
                        </span>
                      </button>
                    </li>
                  ))}
                {!records.some((record) => inSpace(record, open.id)) && (
                  <li className="mn-people-empty">
                    No records you can see here yet.
                  </li>
                )}
              </ul>
            </section>
            {headquarters && (
              <section className="mn-space-section mn-danger-zone">
                <h3><FiTrash2 /> Delete this {noun}</h3>
                <p>
                  Only {kind === 'branch' ? 'headquarters' : 'group administrators'} can do this. Its records are kept and
                  moved; everyone loses access to the {noun} itself.
                </p>
                <button type="button" className="mn-button mn-danger-outline" onClick={() => setDeletingId(open.id)}>
                  Delete {open.name}…
                </button>
              </section>
            )}
          </div>
        </Dialog>
      )}
      {deletingId && (() => {
        const target = spaces.find((space) => space.id === deletingId);
        if (!target) return null;
        return (
          <DeleteSpaceDialog
            kind={kind}
            name={target.name}
            others={spaces.filter((space) => space.id !== target.id)}
            hasChildren={kind === 'branch' && workspace.branches.some((branch) => branch.parentId === target.id)}
            records={records.filter((record) => inSpace(record, target.id)).length}
            people={people(target.id).length}
            invitations={invitations.filter((item) => kind === 'branch'
              ? item.branchIds.includes(target.id)
              : item.subspaceGrants?.some((grant) => grant.subspaceId === target.id)).length}
            busy={busy}
            onCancel={() => setDeletingId(null)}
            onDelete={async (destination, typed) => {
              if (await onDeleteSpace(kind, target.id, destination, typed)) {
                setDeletingId(null);
                setOpenId(null);
              }
            }}
          />
        );
      })()}
    </>
  );
}

/** Two steps: review the effect, then type the name to confirm. */
function DeleteSpaceDialog({
  kind,
  name,
  others,
  hasChildren,
  records,
  people,
  invitations,
  busy,
  onCancel,
  onDelete,
}: {
  kind: Kind;
  name: string;
  others: Space[];
  hasChildren: boolean;
  records: number;
  people: number;
  invitations: number;
  busy: boolean;
  onCancel: () => void;
  onDelete: (destination: string | null, typed: string) => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [destination, setDestination] = useState('');
  const [typed, setTyped] = useState('');
  const noun = kind === 'branch' ? 'branch' : 'subspace';
  return (
    <Dialog title={`Delete ${name}?`} onClose={onCancel} eyebrow={`STEP ${step} OF 2`}>
      {step === 1 ? (
        <div className="mn-editor mn-delete-space">
          {hasChildren ? (
            <p className="mn-alert" role="alert">
              Move or delete the branches under {name} first. A branch with branches under it cannot be deleted.
            </p>
          ) : (
            <>
              <ul className="mn-impact-list">
                <li><strong>{records}</strong> {records === 1 ? 'record is' : 'records are'} kept with their goals and files. {kind === 'branch' ? 'All its records become private wherever they move.' : 'Records restricted to this subspace become private when moved.'}</li>
                <li><strong>{people}</strong> {people === 1 ? 'person loses' : 'people lose'} access to this {noun}.</li>
                {invitations > 0 && <li><strong>{invitations}</strong> pending {invitations === 1 ? 'invitation is' : 'invitations are'} cancelled.</li>}
              </ul>
              <label>
                Move its records to
                <select value={destination} onChange={(event) => setDestination(event.target.value)}>
                  <option value="">{kind === 'branch' ? 'Headquarters — all records become private' : 'The whole group — restricted records become private'}</option>
                  {others.map((space) => (
                    <option key={space.id} value={space.id}>{space.name} — {kind === 'branch' ? 'all records become private' : 'restricted records become private'}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          <div className="mn-dialog-footer">
            <button type="button" className="mn-button mn-secondary" onClick={onCancel}>Cancel</button>
            {!hasChildren && (
              <button type="button" className="mn-button mn-danger" onClick={() => setStep(2)}>Continue</button>
            )}
          </div>
        </div>
      ) : (
        <form
          className="mn-editor mn-delete-space"
          onSubmit={(event) => {
            event.preventDefault();
            if (typed.trim() === name) onDelete(destination || null, typed.trim());
          }}
        >
          <p>This cannot be undone. To confirm, type the {noun} name exactly: <strong>{name}</strong></p>
          <label>
            {noun[0].toUpperCase() + noun.slice(1)} name
            <input autoFocus value={typed} placeholder={name} onChange={(event) => setTyped(event.target.value)} />
          </label>
          <div className="mn-dialog-footer">
            <button type="button" className="mn-button mn-secondary" onClick={() => setStep(1)}>Back</button>
            <button className="mn-button mn-danger" disabled={busy || typed.trim() !== name}>
              Delete {noun} permanently
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function AccessPicker({
  value,
  onChange,
  name,
}: {
  value: Access;
  onChange: (value: Access) => void;
  name: string;
}) {
  return (
    <fieldset className="mn-access-picker">
      <legend>Access</legend>
      {ACCESS.map((level) => (
        <label key={level} className={value === level ? 'mn-selected' : ''}>
          <input
            type="radio"
            name={name}
            value={level}
            checked={value === level}
            onChange={() => onChange(level)}
          />
          <strong>{accessLabels[level]}</strong>
          <small>{accessHelp[level]}</small>
        </label>
      ))}
    </fieldset>
  );
}
