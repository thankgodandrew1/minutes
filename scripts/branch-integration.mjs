import assert from 'node:assert/strict';
import { pilotFixtures } from './lib/pilot-fixtures.mjs';
import { MINUTES_COLLECTIONS } from '../src/lib/minutes/storage.ts';

const test = await pilotFixtures('branches');
const { request, pass } = test;
try {
  const owner = await test.createActor('Owner');
  const parentAdmin = await test.createActor('Parent administrator');
  const secretary = await test.createActor('Child secretary');
  const reader = await test.createActor('Child member');
  pass('four independent verified accounts authenticate');
  for (const collection of [
    'individuals',
    'organizations',
    'families',
    'entries',
  ])
    await test.sentinel(collection, {
      userId: `auth0|${test.run}`,
      email: owner.email,
      title: 'Preserved legacy record',
      fullName: 'Legacy identity',
      createdAt: new Date(),
    });
  const initial = await request('/api/minutes/workspaces', { actor: owner });
  assert.deepEqual(initial.data.workspaces, []);
  pass(
    'matching a legacy email does not migrate accounts or transfer ownership'
  );
  const organization = await test.createWorkspace(owner, 'Organization');
  const personal = await test.createWorkspace(owner, 'Personal', 'personal');
  const group = await test.createWorkspace(owner, 'Family', 'group');
  const foreign = await test.createWorkspace(
    parentAdmin,
    'Separate organization'
  );
  const ownSpaces = await request('/api/minutes/workspaces', { actor: owner });
  assert.equal(ownSpaces.data.workspaces.length, 3);
  assert.ok(
    ownSpaces.data.workspaces.every(
      (workspace) => workspace.members[0].userId === owner.id
    )
  );
  assert.equal(
    await test.db
      .collection(MINUTES_COLLECTIONS.workspaces)
      .countDocuments({
        id: { $in: [organization.id, personal.id, group.id] },
      }),
    3
  );
  pass(
    'organization, family, and personal workspaces persist in the dedicated collection'
  );
  let revision = 0;
  async function branch(
    name,
    parentId = null,
    actor = owner,
    workspaceId = organization.id
  ) {
    const result = await request('/api/minutes/branches', {
      actor,
      method: 'POST',
      body: {
        workspaceId,
        name,
        location: 'Pilot test',
        parentId,
        ...(workspaceId === organization.id
          ? { branchRevision: revision }
          : {}),
      },
    });
    assert.equal(result.status, 201, result.data?.error);
    if (workspaceId === organization.id) revision = result.data.branchRevision;
    return result.data.branch;
  }
  const region = await branch('West');
  const state = await branch('Lagos', region.id);
  const local = await branch('Ikeja', state.id);
  const unit = await branch('Operations', local.id);
  const desk = await branch('Records desk', unit.id);
  const other = await branch('Other root');
  const foreignBranch = await branch(
    'Foreign branch',
    null,
    parentAdmin,
    foreign.id
  );
  assert.equal(desk.parentId, unit.id);
  pass('five hierarchy levels retain their parent IDs');
  assert.equal(
    (
      await request('/api/minutes/branches', {
        method: 'POST',
        body: {
          workspaceId: organization.id,
          name: ' lagos ',
          location: '',
          parentId: region.id,
        },
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request('/api/minutes/branches', {
        method: 'POST',
        body: {
          workspaceId: organization.id,
          name: 'Foreign parent',
          location: '',
          parentId: foreignBranch.id,
        },
      })
    ).status,
    400
  );
  pass('duplicate siblings and cross-organization parents are rejected');
  for (const parentId of [region.id, desk.id])
    assert.equal(
      (
        await request('/api/minutes/branches', {
          method: 'PATCH',
          body: {
            workspaceId: organization.id,
            id: region.id,
            name: region.name,
            location: '',
            parentId,
            branchRevision: revision,
          },
        })
      ).status,
      400
    );
  pass('self-parent and descendant cycles are rejected');
  async function invite(actor, role, branchIds) {
    const result = await request('/api/minutes/invitations', {
      method: 'POST',
      body: {
        workspaceId: organization.id,
        email: actor.email,
        role,
        branchIds,
      },
    });
    assert.equal(result.status, 201, result.data?.error);
    const token = new URL(result.data.url).pathname.split('/').pop();
    const accepted = await request('/api/minutes/invitations', {
      actor,
      method: 'POST',
      body: { action: 'accept', token },
    });
    assert.equal(accepted.status, 200);
  }
  await invite(parentAdmin, 'branch_admin', [region.id]);
  await invite(secretary, 'secretary', [local.id]);
  await invite(reader, 'member', [local.id]);
  pass('branch roles are assigned through verified invitations');
  assert.equal(
    (
      await request('/api/minutes/branches', {
        actor: parentAdmin,
        method: 'POST',
        body: {
          workspaceId: organization.id,
          name: 'Unauthorized',
          location: '',
          parentId: region.id,
        },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await request('/api/minutes/branches', {
        actor: parentAdmin,
        method: 'PATCH',
        body: {
          workspaceId: organization.id,
          id: local.id,
          name: 'Unauthorized rename',
          location: '',
          parentId: region.id,
        },
      })
    ).status,
    403
  );
  pass('branch administrators cannot change the headquarters hierarchy');
  const content = (title) => ({
    title,
    type: 'meeting',
    date: new Date().toISOString().slice(0, 10),
    venue: '',
    chairperson: '',
    secretary: '',
    attendees: '',
    agenda: '',
    discussion: 'Scoped integration fixture',
    decisions: '',
    actions: [],
    nextMeeting: '',
  });
  async function createRecord(
    actor,
    branchId,
    title,
    visibility = 'branch',
    workspaceId = organization.id
  ) {
    const result = await request('/api/minutes/records', {
      actor,
      method: 'POST',
      body: { workspaceId, branchId, visibility, content: content(title) },
    });
    assert.equal(result.status, 201, result.data?.error);
    return result.data.record;
  }
  // Headquarters reads and reviews branch records but does not write them, so
  // branch writers author these fixtures. A temporary grant lets the parent
  // administrator write the deep record; it is revoked straight afterwards.
  const parentRecord = await createRecord(
    parentAdmin,
    region.id,
    'Parent record'
  );
  let childRecord = await createRecord(secretary, local.id, 'Child record');
  const deskGrant = (access) =>
    request('/api/minutes/scope-members', {
      actor: owner,
      method: 'PATCH',
      body: {
        workspaceId: organization.id,
        userId: parentAdmin.id,
        scope: 'branch',
        scopeId: desk.id,
        access,
      },
    });
  assert.equal((await deskGrant('editor')).status, 200);
  const deepRecord = await createRecord(
    parentAdmin,
    desk.id,
    'Deep descendant record'
  );
  assert.equal((await deskGrant(null)).status, 200);
  const privateDraft = await createRecord(
    secretary,
    local.id,
    'Private author draft',
    'private'
  );
  await createRecord(
    owner,
    null,
    'Personal preserved record',
    'private',
    personal.id
  );
  await createRecord(owner, null, 'Family record', 'private', group.id);
  const childGet = `/api/minutes/records?workspaceId=${organization.id}&id=${childRecord.id}`;
  assert.equal((await request(childGet, { actor: parentAdmin })).status, 404);
  assert.equal((await request(childGet, { actor: reader })).status, 404);
  assert.equal(
    (
      await request(
        `/api/minutes/records?workspaceId=${organization.id}&id=${deepRecord.id}`,
        { actor: secretary }
      )
    ).status,
    404
  );
  const visibleToParent = await request(
    `/api/minutes/records?workspaceId=${organization.id}`,
    { actor: parentAdmin }
  );
  assert.deepEqual(
    visibleToParent.data.records.map((record) => record.id),
    [parentRecord.id]
  );
  pass(
    'database queries and direct record URLs deny descendant and private drafts'
  );
  for (const [actor, branchId] of [
    [parentAdmin, local.id],
    [secretary, desk.id],
    [secretary, region.id],
  ])
    assert.equal(
      (
        await request('/api/minutes/records', {
          actor,
          method: 'POST',
          body: {
            workspaceId: organization.id,
            branchId,
            content: content('Denied descendant creation'),
          },
        })
      ).status,
      403
    );
  assert.equal(
    (
      await request('/api/minutes/records', {
        actor: parentAdmin,
        method: 'PATCH',
        body: {
          workspaceId: organization.id,
          id: childRecord.id,
          action: 'save',
          revision: childRecord.revision,
          content: content('Denied edit'),
        },
      })
    ).status,
    404
  );
  pass('record creation and editing require exact branch scope');
  assert.equal(
    (
      await request(`/api/minutes/records?workspaceId=${foreign.id}`, {
        actor: owner,
      })
    ).status,
    404
  );
  assert.equal(
    (
      await request(`/api/minutes/records?workspaceId=${personal.id}`, {
        actor: secretary,
      })
    ).status,
    404
  );
  pass('ownership or membership in one workspace grants no access to another');
  async function act(record, action, actor, visibility) {
    const result = await request('/api/minutes/records', {
      actor,
      method: 'PATCH',
      body: {
        workspaceId: record.workspaceId,
        id: record.id,
        revision: record.revision,
        action,
        ...(visibility ? { visibility } : {}),
      },
    });
    assert.equal(result.status, 200, result.data?.error);
    return result.data.record;
  }
  childRecord = await act(childRecord, 'submit', secretary);
  childRecord = await act(childRecord, 'approve', owner);
  childRecord = await act(childRecord, 'publish', owner, 'branch');
  assert.equal((await request(childGet, { actor: reader })).status, 200);
  assert.equal((await request(childGet, { actor: parentAdmin })).status, 404);
  pass(
    'published child minutes reach exact child members but not parent administrators'
  );
  let approvedParent = await act(parentRecord, 'submit', parentAdmin);
  approvedParent = await act(approvedParent, 'approve', parentAdmin);
  for (const visibility of ['workspace', 'public'])
    assert.equal(
      (
        await request('/api/minutes/records', {
          actor: parentAdmin,
          method: 'PATCH',
          body: {
            workspaceId: organization.id,
            id: approvedParent.id,
            revision: approvedParent.revision,
            action: 'publish',
            visibility,
          },
        })
      ).status,
      403
    );
  await act(approvedParent, 'publish', parentAdmin, 'branch');
  pass(
    'branch publishing cannot widen distribution to the organization or public'
  );
  const moved = await request('/api/minutes/branches', {
    method: 'PATCH',
    body: {
      workspaceId: organization.id,
      id: local.id,
      name: 'Ikeja Central',
      location: 'Renamed pilot location',
      parentId: other.id,
      branchRevision: revision,
    },
  });
  assert.equal(moved.status, 200);
  revision = moved.data.branchRevision;
  assert.equal((await request(childGet, { actor: reader })).status, 200);
  assert.equal((await request(childGet, { actor: parentAdmin })).status, 404);
  assert.equal(
    (await request(childGet, { actor: secretary })).data.record.branchId,
    local.id
  );
  pass(
    'renaming/reparenting preserves records and explicit membership without granting inherited access'
  );
  const parallel = await Promise.all(
    ['Concurrent A', 'Concurrent B'].map((name) =>
      request('/api/minutes/branches', {
        method: 'POST',
        body: {
          workspaceId: organization.id,
          name,
          location: '',
          parentId: null,
          branchRevision: revision,
        },
      })
    )
  );
  assert.deepEqual(parallel.map((result) => result.status).sort(), [201, 409]);
  pass('concurrent hierarchy changes cannot silently overwrite each other');
  async function access(actor, role, branchIds, acting = owner) {
    return request('/api/minutes/members', {
      actor: acting,
      method: 'PATCH',
      body: { workspaceId: organization.id, userId: actor.id, role, branchIds },
    });
  }
  assert.equal(
    (await access(secretary, 'head_admin', [], parentAdmin)).status,
    403
  );
  assert.equal((await access(owner, 'member', [], parentAdmin)).status, 403);
  assert.equal(
    (await access(secretary, 'secretary', [foreignBranch.id])).status,
    400
  );
  pass(
    'members cannot escalate their role, alter ownership, or acquire foreign branches'
  );
  assert.equal(
    (await access(secretary, 'secretary', [local.id, desk.id])).status,
    200
  );
  assert.equal(
    (
      await request(
        `/api/minutes/records?workspaceId=${organization.id}&id=${deepRecord.id}`,
        { actor: secretary }
      )
    ).status,
    404
  ); // still an unpublished draft by another author
  const secretDeep = await createRecord(
    secretary,
    desk.id,
    'Explicit second assignment'
  );
  assert.equal(secretDeep.branchId, desk.id);
  pass('a writer can be explicitly assigned several exact branches');
  assert.equal((await access(secretary, 'member', [])).status, 200);
  const privateGet = `/api/minutes/records?workspaceId=${organization.id}&id=${privateDraft.id}`;
  assert.equal((await request(privateGet, { actor: secretary })).status, 404);
  assert.equal(
    (
      await request('/api/minutes/records', {
        actor: secretary,
        method: 'PATCH',
        body: {
          workspaceId: organization.id,
          id: privateDraft.id,
          action: 'save',
          revision: privateDraft.revision,
          content: content('Denied former author'),
        },
      })
    ).status,
    404
  );
  pass('revoking branch membership immediately removes former-author access');
  assert.equal((await access(secretary, 'member', [local.id])).status, 200);
  assert.equal((await request(privateGet, { actor: secretary })).status, 200);
  assert.equal(
    (
      await request('/api/minutes/records', {
        actor: secretary,
        method: 'PATCH',
        body: {
          workspaceId: organization.id,
          id: privateDraft.id,
          action: 'save',
          revision: privateDraft.revision,
          content: content('Denied demoted edit'),
        },
      })
    ).status,
    403
  );
  pass('a demoted author may read their assigned draft but cannot edit it');
  await test.assertLegacyUnchanged();
  assert.equal(
    await test.db
      .collection(MINUTES_COLLECTIONS.records)
      .countDocuments({
        workspaceId: { $in: [organization.id, personal.id, group.id] },
      }),
    7
  );
  pass(
    'all new records coexist with byte-equivalent legacy fixtures without migration'
  );
} finally {
  await test.cleanup();
}
