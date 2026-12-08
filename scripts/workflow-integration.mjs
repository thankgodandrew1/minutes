import assert from 'node:assert/strict';
import { pilotFixtures } from './lib/pilot-fixtures.mjs';

const test = await pilotFixtures('workflow');
const { request, pass } = test;
const state = (record) => ({
  approval: record.approval,
  publication: record.publication,
  visibility: record.visibility,
});
try {
  const owner = await test.createActor('Owner');
  const admin = await test.createActor('Branch administrator');
  const secretary = await test.createActor('Secretary');
  const reader = await test.createActor('Member');
  const workspace = await test.createWorkspace(
    owner,
    'Role and workflow pilot'
  );
  const branchIds = [];
  for (const name of ['Lagos', 'Abuja']) {
    const response = await request('/api/minutes/branches', {
      method: 'POST',
      body: { workspaceId: workspace.id, name, location: '', parentId: null },
    });
    assert.equal(response.status, 201);
    branchIds.push(response.data.branch.id);
  }
  async function access(actor, role, ids, acting = owner, extra = {}) {
    return request('/api/minutes/members', {
      actor: acting,
      method: 'PATCH',
      body: {
        workspaceId: workspace.id,
        userId: actor.id,
        role,
        branchIds: ids,
        ...extra,
      },
    });
  }
  for (const [actor, role, ids] of [
    [admin, 'branch_admin', [branchIds[0]]],
    [secretary, 'secretary', [branchIds[0]]],
    [reader, 'member', [branchIds[1]]],
  ]) {
    const invite = await request('/api/minutes/invitations', {
      method: 'POST',
      body: {
        workspaceId: workspace.id,
        email: actor.email,
        role,
        branchIds: ids,
      },
    });
    assert.equal(invite.status, 201);
    const token = new URL(invite.data.url).pathname.split('/').pop();
    assert.equal(
      (
        await request('/api/minutes/invitations', {
          actor,
          method: 'POST',
          body: { action: 'accept', token },
        })
      ).status,
      200
    );
  }
  pass(
    'fixed owner, branch administrator, secretary, and member roles are assigned'
  );
  assert.equal((await access(reader, 'director', [branchIds[0]])).status, 400);
  assert.equal(
    (
      await access(reader, 'member', [branchIds[0]], owner, {
        permissions: ['publish_workspace'],
      })
    ).status,
    400
  );
  assert.equal(
    (
      await request('/api/minutes/invitations', {
        method: 'POST',
        body: {
          workspaceId: workspace.id,
          email: `unused-${test.run}@example.invalid`,
          role: 'member',
          branchIds: [],
          grants: ['review_record'],
        },
      })
    ).status,
    400
  );
  pass(
    'custom roles and configurable grants are rejected by member and invitation APIs'
  );
  const content = {
    title: 'Workflow independence',
    type: 'meeting',
    date: new Date().toISOString().slice(0, 10),
    venue: '',
    chairperson: '',
    secretary: '',
    attendees: '',
    agenda: '',
    discussion: 'Confidential preliminary note',
    decisions: '',
    actions: [],
    nextMeeting: '',
  };
  const created = await request('/api/minutes/records', {
    actor: secretary,
    method: 'POST',
    body: {
      workspaceId: workspace.id,
      branchId: branchIds[0],
      visibility: 'private',
      approval: 'approved',
      publication: 'published',
      content,
    },
  });
  assert.equal(created.status, 201);
  let record = created.data.record;
  assert.deepEqual(state(record), {
    approval: 'draft',
    publication: 'draft',
    visibility: 'private',
  });
  pass('new records cannot forge approval or publication');
  const patch = (current, action, actor = owner, extra = {}) =>
    request('/api/minutes/records', {
      actor,
      method: 'PATCH',
      body: {
        workspaceId: workspace.id,
        id: current.id,
        revision: current.revision,
        action,
        ...extra,
      },
    });
  async function act(action, actor = owner, extra = {}) {
    const result = await patch(record, action, actor, extra);
    assert.equal(
      result.status,
      200,
      `${action}: ${result.data?.error || result.status}`
    );
    record = result.data.record;
    return record;
  }
  const get = (current, actor = owner) =>
    request(
      `/api/minutes/records?workspaceId=${workspace.id}&id=${current.id}`,
      { actor }
    );
  const publicStatus = async (current) =>
    (await request(`/public/${current.id}`, { actor: null })).status;
  assert.equal(
    (
      await request('/api/minutes/records', {
        actor: reader,
        method: 'POST',
        body: { workspaceId: workspace.id, branchId: branchIds[1], content },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await patch(record, 'set_visibility', secretary, {
        visibility: 'workspace',
      })
    ).status,
    403
  );
  await act('set_visibility', secretary, { visibility: 'branch' });
  await act('save', secretary, {
    content: {
      ...content,
      title: 'Writer draft',
      approval: 'approved',
      publication: 'published',
      visibility: 'public',
    },
  });
  assert.deepEqual(state(record), {
    approval: 'draft',
    publication: 'draft',
    visibility: 'branch',
  });
  pass(
    'a writer can prepare restricted drafts, while member writing and injected state fields are denied'
  );
  await act('submit', secretary, { reviewBy: 'headquarters' });
  assert.deepEqual(state(record), {
    approval: 'pending',
    publication: 'draft',
    visibility: 'branch',
  });
  assert.equal((await patch(record, 'approve', secretary)).status, 403);
  assert.equal((await patch(record, 'approve', admin)).status, 403);
  assert.equal(
    (await patch(record, 'save', secretary, { content })).status,
    403
  );
  pass(
    'submission changes only approval; reviewing drafts are locked and non-reviewer approval is denied'
  );
  assert.equal(
    (await patch(record, 'request_changes', owner, { note: ' ' })).status,
    400
  );
  await act('request_changes', owner, {
    note: 'Remove the preliminary note and clarify the resolution.',
  });
  assert.deepEqual(state(record), {
    approval: 'changes_requested',
    publication: 'draft',
    visibility: 'branch',
  });
  assert.ok(record.reviewNote.includes('clarify'));
  await act('save', secretary, {
    content: {
      ...content,
      title: 'Final minutes',
      discussion: 'Approved final notes',
      decisions: 'Resolution clarified.',
    },
  });
  assert.equal(record.approval, 'changes_requested');
  await act('submit', secretary, { reviewBy: 'headquarters' });
  assert.equal(record.reviewNote, '');
  pass(
    'review feedback is preserved in history and corrected content must be resubmitted'
  );
  await act('set_visibility', owner, { visibility: 'public' });
  assert.deepEqual(state(record), {
    approval: 'pending',
    publication: 'draft',
    visibility: 'public',
  });
  assert.equal(await publicStatus(record), 404);
  assert.equal((await patch(record, 'publish')).status, 403);
  await act('approve');
  assert.deepEqual(state(record), {
    approval: 'approved',
    publication: 'draft',
    visibility: 'public',
  });
  assert.equal(await publicStatus(record), 404);
  pass(
    'public visibility and approval do not independently expose an unpublished record'
  );
  assert.equal(
    (await patch(record, 'save', secretary, { content })).status,
    403
  );
  assert.equal(
    (
      await patch(record, 'set_visibility', secretary, {
        visibility: 'private',
      })
    ).status,
    403
  );
  await act('set_visibility', owner, { visibility: 'private' });
  assert.equal(
    (await patch(record, 'publish', owner, { visibility: 'public' })).status,
    400
  );
  await act('publish');
  assert.deepEqual(state(record), {
    approval: 'approved',
    publication: 'published',
    visibility: 'private',
  });
  assert.equal(await publicStatus(record), 404);
  assert.equal((await get(record, reader)).status, 404);
  pass(
    'approved private records can be published privately, and publication cannot also change the audience'
  );
  await act('set_visibility', owner, { visibility: 'workspace' });
  const memberRead = await get(record, reader);
  assert.equal(memberRead.status, 200);
  assert.deepEqual(memberRead.data.record.history, []);
  assert.equal(memberRead.data.record.historyVisible, false);
  assert.ok(
    !JSON.stringify(memberRead.data).includes('Confidential preliminary note')
  );
  assert.equal(await publicStatus(record), 404);
  const authorRead = await get(record, secretary);
  assert.ok(
    JSON.stringify(authorRead.data.record.history).includes(
      'Confidential preliminary note'
    )
  );
  pass(
    'workspace audience changes preserve approval/publication while hiding draft history from published readers'
  );
  await act('set_visibility', owner, { visibility: 'public' });
  assert.equal(await publicStatus(record), 200);
  await act('unpublish');
  assert.deepEqual(state(record), {
    approval: 'approved',
    publication: 'draft',
    visibility: 'public',
  });
  assert.equal(await publicStatus(record), 404);
  assert.equal((await patch(record, 'save', owner, { content })).status, 403);
  pass(
    'unpublishing removes public access but preserves approval, visibility, and the content lock'
  );
  await act('publish');
  await act('archive');
  assert.deepEqual(state(record), {
    approval: 'approved',
    publication: 'archived',
    visibility: 'public',
  });
  assert.equal(await publicStatus(record), 404);
  assert.equal((await patch(record, 'publish')).status, 403);
  assert.equal(
    (await patch(record, 'set_visibility', owner, { visibility: 'private' }))
      .status,
    403
  );
  pass(
    'archive changes only publication and archived records cannot be republished or redistributed'
  );
  assert.equal(record.history.length, record.revision);
  assert.ok(
    record.history.every(
      (event) =>
        event.actorId &&
        event.state &&
        ['draft', 'pending', 'approved', 'changes_requested'].includes(
          event.state.approval
        )
    )
  );
  assert.ok(record.history.some((event) => event.note?.includes('clarify')));
  pass(
    'every accepted operation records the actor, feedback, and independent state snapshot'
  );
  const own = await request('/api/minutes/records', {
    actor: admin,
    method: 'POST',
    body: {
      workspaceId: workspace.id,
      branchId: branchIds[0],
      visibility: 'branch',
      content: { ...content, title: 'Branch-approved record' },
    },
  });
  assert.equal(own.status, 201);
  let branchRecord = own.data.record;
  for (const [action, actor] of [
    ['submit', admin],
    ['approve', admin],
  ]) {
    const result = await patch(branchRecord, action, actor);
    assert.equal(result.status, 200);
    branchRecord = result.data.record;
  }
  assert.equal(
    (
      await patch(branchRecord, 'set_visibility', admin, {
        visibility: 'workspace',
      })
    ).status,
    403
  );
  assert.equal(
    (await patch(branchRecord, 'publish', admin, { visibility: 'public' }))
      .status,
    403
  );
  const published = await patch(branchRecord, 'publish', admin);
  assert.equal(published.status, 200);
  branchRecord = published.data.record;
  assert.equal((await get(branchRecord, reader)).status, 404);
  assert.equal((await access(reader, 'member', [branchIds[0]])).status, 200);
  assert.equal((await get(branchRecord, reader)).status, 200);
  pass(
    'branch administrators publish only to their branch; member access follows exact assignments'
  );
  assert.equal((await access(secretary, 'head_admin', [])).status, 200);
  const pending = await request('/api/minutes/records', {
    actor: admin,
    method: 'POST',
    body: {
      workspaceId: workspace.id,
      branchId: branchIds[0],
      content: { ...content, title: 'Headquarters review' },
    },
  });
  assert.equal(pending.status, 201);
  let reviewed = (await patch(pending.data.record, 'submit', admin, { reviewBy: 'headquarters' })).data
    .record;
  const hqApproval = await patch(reviewed, 'approve', secretary);
  assert.equal(hqApproval.status, 200);
  reviewed = hqApproval.data.record;
  assert.deepEqual(state(reviewed), {
    approval: 'approved',
    publication: 'draft',
    visibility: 'branch',
  });
  assert.equal((await access(reader, 'head_admin', [], secretary)).status, 403);
  assert.equal((await access(owner, 'member', [], secretary)).status, 403);
  pass(
    'the headquarters preset can review without receiving the owner’s administrator-grant authority'
  );
  assert.equal(
    (await patch(reviewed, 'set_visibility', owner, { visibility: 'everyone' }))
      .status,
    400
  );
  assert.equal(
    (await patch(reviewed, 'approve_and_publish', owner)).status,
    400
  );
  assert.equal(
    (
      await patch(reviewed, 'set_visibility', owner, {
        visibility: 'public',
        revision: 1,
      })
    ).status,
    409
  );
  pass(
    'invalid audiences, combined actions, and stale workflow writes are rejected'
  );
} finally {
  await test.cleanup();
}
