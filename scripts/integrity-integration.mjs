// Connected acceptance checks for pilot implementation choices 7–11:
// read scope, approved-content locks, atomic revisions/history, invitations and public pages.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { pilotFixtures } from './lib/pilot-fixtures.mjs';
import { MINUTES_COLLECTIONS } from '../src/lib/minutes/storage.ts';

const test = await pilotFixtures('integrity');
const { request, pass, db } = test;
const workspaces = db.collection(MINUTES_COLLECTIONS.workspaces);
const recordsCollection = db.collection(MINUTES_COLLECTIONS.records);
const CONTENT_FIELDS = [
  'title',
  'type',
  'date',
  'venue',
  'chairperson',
  'secretary',
  'attendees',
  'agenda',
  'discussion',
  'decisions',
  'actions',
  'nextMeeting',
];
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const tokenOf = (url) => new URL(url).pathname.split('/').pop();
const contentOf = (record) =>
  Object.fromEntries(CONTENT_FIELDS.map((field) => [field, record[field]]));
const content = (title, extra = {}) => ({
  title,
  type: 'meeting',
  date: '2026-11-24',
  venue: '',
  chairperson: '',
  secretary: '',
  attendees: '',
  agenda: '',
  discussion: '',
  decisions: '',
  actions: [],
  nextMeeting: '',
  ...extra,
});

try {
  const owner = await test.createActor('Owner');
  const head = await test.createActor('Headquarters administrator');
  const admin = await test.createActor('Branch administrator');
  const secretary = await test.createActor('Secretary');
  const readerA = await test.createActor('Branch A member');
  const readerB = await test.createActor('Branch B member');
  const workspace = await test.createWorkspace(owner, 'Integrity pilot');
  const W = workspace.id;
  const branch = {};
  for (const [key, name] of [
    ['a', 'Lagos'],
    ['b', 'Abuja'],
  ]) {
    const created = await request('/api/minutes/branches', {
      actor: owner,
      method: 'POST',
      body: { workspaceId: W, name, location: '', parentId: null },
    });
    assert.equal(created.status, 201);
    branch[key] = created.data.branch.id;
  }

  // ---- Choice 10: expiring, hashed, verified-email, atomic invitations ----
  const invite = (actor, email, role, branchIds = []) =>
    request('/api/minutes/invitations', {
      actor,
      method: 'POST',
      body: { workspaceId: W, email, role, branchIds },
    });
  const accept = (actor, token) =>
    request('/api/minutes/invitations', {
      actor,
      method: 'POST',
      body: { action: 'accept', token },
    });
  const listed = (actor) =>
    request(`/api/minutes/invitations?workspaceId=${W}`, { actor });
  const revoke = (actor, invitationId) =>
    request('/api/minutes/invitations', {
      actor,
      method: 'POST',
      body: { workspaceId: W, action: 'revoke', invitationId },
    });
  const stored = async () =>
    (await workspaces.findOne({ id: W })).invitations || [];
  const members = async () => (await workspaces.findOne({ id: W })).members;

  const headInvite = await invite(owner, head.email, 'head_admin');
  assert.equal(headInvite.status, 201);
  const headToken = tokenOf(headInvite.data.url);
  assert.match(headToken, /^[a-f0-9]{64}$/);
  const headStored = (await stored()).find((i) => i.email === head.email);
  assert.equal(headStored.tokenHash, sha256(headToken));
  assert.ok(!JSON.stringify(await stored()).includes(headToken));
  const lifetime = Date.parse(headStored.expiresAt) - Date.now();
  assert.ok(lifetime > 7 * 86400000 - 120000 && lifetime <= 7 * 86400000);
  pass(
    'invitation tokens are random, stored only as SHA-256 hashes, and expire after seven days'
  );

  const pending = await listed(owner);
  assert.equal(pending.status, 200);
  assert.deepEqual(
    pending.data.invitations.map((i) => i.email),
    [head.email]
  );
  assert.ok(!pending.text.includes(headToken));
  assert.ok(!pending.text.includes(headStored.tokenHash));
  assert.equal((await accept(readerA, headToken)).status, 404);
  assert.equal((await accept(null, headToken)).status, 401);
  assert.equal((await accept(head, 'not-a-token')).status, 404);
  pass(
    'administrators list pending invitations without tokens or hashes; other verified emails cannot use them'
  );

  const attempts = await Promise.all([
    accept(head, headToken),
    accept(head, headToken),
  ]);
  const statuses = attempts.map((a) => a.status).sort();
  assert.equal(statuses[0], 200);
  assert.ok([404, 409].includes(statuses[1]), `second accept: ${statuses[1]}`);
  const joined = (await members()).filter((m) => m.userId === head.id);
  assert.equal(joined.length, 1);
  assert.equal(joined[0].role, 'head_admin');
  assert.equal(
    (await stored()).some((i) => i.email === head.email),
    false
  );
  assert.equal((await accept(head, headToken)).status, 404);
  pass(
    'acceptance is atomic: concurrent attempts add one member and consume the invitation'
  );

  const firstB = await invite(owner, readerB.email, 'member', [branch.b]);
  const secondB = await invite(owner, readerB.email, 'member', [branch.b]);
  assert.equal(firstB.status, 201);
  assert.equal(secondB.status, 201);
  assert.equal(
    (await stored()).filter((i) => i.email === readerB.email).length,
    1
  );
  assert.equal((await accept(readerB, tokenOf(firstB.data.url))).status, 404);
  pass('reissuing an invitation replaces the earlier link');

  await workspaces.updateOne(
    { id: W, 'invitations.email': readerB.email },
    {
      $set: {
        'invitations.$.expiresAt': new Date(Date.now() - 1000).toISOString(),
      },
    }
  );
  assert.equal((await accept(readerB, tokenOf(secondB.data.url))).status, 404);
  assert.equal(
    (await listed(owner)).data.invitations.some(
      (i) => i.email === readerB.email
    ),
    false
  );
  const revocable = await invite(owner, readerA.email, 'member', [branch.a]);
  assert.equal(revocable.status, 201);
  assert.equal(
    (await stored()).some((i) => i.email === readerB.email),
    false
  );
  pass(
    'expired invitations cannot be accepted, are hidden, and are pruned when another invitation is issued'
  );

  const entry = (await listed(owner)).data.invitations.find(
    (i) => i.email === readerA.email
  );
  assert.equal((await revoke(owner, entry.id)).status, 200);
  assert.equal(
    (await accept(readerA, tokenOf(revocable.data.url))).status,
    404
  );
  assert.equal((await revoke(owner, entry.id)).status, 404);
  pass('revoked invitations stop working immediately');

  const candidate = `hq-candidate-${test.run}@example.invalid`;
  assert.equal((await invite(owner, candidate, 'head_admin')).status, 201);
  const candidateEntry = (await listed(head)).data.invitations.find(
    (i) => i.email === candidate
  );
  assert.equal(candidateEntry.canRevoke, false);
  assert.equal((await revoke(head, candidateEntry.id)).status, 403);
  assert.equal((await invite(head, candidate, 'member')).status, 409);
  assert.equal((await revoke(owner, candidateEntry.id)).status, 200);
  pass(
    'headquarters administrators cannot revoke or replace an owner-issued administrator invitation'
  );

  const assignments = [
    [admin, 'branch_admin', [branch.a]],
    [secretary, 'secretary', [branch.a]],
    [readerA, 'member', [branch.a]],
    [readerB, 'member', [branch.b]],
  ];
  for (const [actor, role, branchIds] of assignments) {
    const created = await invite(owner, actor.email, role, branchIds);
    assert.equal(created.status, 201);
    assert.equal((await accept(actor, tokenOf(created.data.url))).status, 200);
  }
  const branchBEditor = await request('/api/minutes/scope-members', {
    actor: owner, method: 'PATCH', body: { workspaceId: W, userId: readerB.id, scope: 'branch', scopeId: branch.b, access: 'editor' },
  });
  assert.equal(branchBEditor.status, 200, branchBEditor.data?.error);
  const current = await members();
  for (const [actor, role, branchIds] of assignments) {
    const found = current.find((m) => m.userId === actor.id);
    assert.equal(found.role, role);
    assert.deepEqual(found.branchIds, branchIds);
    assert.equal(found.email, actor.email);
  }
  assert.equal((await stored()).length, 0);
  assert.equal((await invite(owner, readerA.email, 'member')).status, 409);
  assert.equal((await listed(admin)).status, 200);
  for (const actor of [secretary, readerA])
    assert.equal((await listed(actor)).status, 403);
  assert.equal(
    (await invite(admin, `x-${test.run}@example.invalid`, 'member')).status,
    403
  );
  pass(
    'members receive exactly the invited role and branches; branch administrators manage only assigned-branch invitations'
  );

  // ---- Choice 7: explicit oversight and audience-limited reading ----
  const patch = (actor, record, action, extra = {}) =>
    request('/api/minutes/records', {
      actor,
      method: 'PATCH',
      body: {
        workspaceId: W,
        id: record.id,
        revision: record.revision,
        action,
        ...extra,
      },
    });
  async function step(actor, record, action, extra) {
    const result = await patch(actor, record, action, extra);
    assert.equal(result.status, 200, `${action}: ${result.data?.error}`);
    return result.data.record;
  }
  async function create(actor, branchId, visibility, body, steps = []) {
    const created = await request('/api/minutes/records', {
      actor,
      method: 'POST',
      body: { workspaceId: W, branchId, visibility, content: body },
    });
    assert.equal(created.status, 201, created.data?.error);
    let record = created.data.record;
    for (const [by, action, extra] of steps)
      record = await step(by, record, action, extra);
    return record;
  }
  const secret = `Draft-only wording ${test.run}`;
  const R = {
    secPrivateDraft: await create(
      secretary,
      branch.a,
      'private',
      content('Secretary private draft')
    ),
    secBranchDraft: await create(
      secretary,
      branch.a,
      'branch',
      content('Secretary branch draft')
    ),
    secPending: await create(
      secretary,
      branch.a,
      'branch',
      content('Secretary pending'),
      [[secretary, 'submit']]
    ),
    branchBDraft: await create(
      readerB,
      branch.b,
      'branch',
      content('Branch B draft')
    ),
    approvedUnpublished: await create(
      secretary,
      branch.a,
      'branch',
      content('Approved, not published'),
      [
        [secretary, 'submit', { reviewBy: 'headquarters' }],
        [head, 'approve'],
        [owner, 'set_visibility', { visibility: 'workspace' }],
      ]
    ),
    publishedBranchA: await create(
      secretary,
      branch.a,
      'branch',
      content('Published to branch A', { decisions: 'Branch A decision' }),
      [
        [secretary, 'submit'],
        [admin, 'approve'],
        [admin, 'publish'],
      ]
    ),
    publishedBranchB: await create(
      readerB,
      branch.b,
      'branch',
      content('Published to branch B'),
      [
        [readerB, 'submit'],
        [owner, 'approve'],
        [owner, 'publish'],
      ]
    ),
    publishedWorkspace: await create(
      owner,
      null,
      'workspace',
      content('Published to workspace'),
      [
        [owner, 'submit'],
        [head, 'approve'],
        [head, 'publish'],
      ]
    ),
    publishedPublic: await create(
      owner,
      null,
      'private',
      content('Public minutes', { discussion: secret }),
      [
        [
          owner,
          'save',
          {
            content: content('Public minutes', {
              discussion: 'Final public discussion',
              decisions: 'Public decision',
            }),
          },
        ],
        [owner, 'set_visibility', { visibility: 'public' }],
        [owner, 'submit'],
        [head, 'approve'],
        [owner, 'publish'],
      ]
    ),
    archived: await create(
      owner,
      null,
      'workspace',
      content('Archived minutes'),
      [
        [owner, 'submit'],
        [owner, 'approve'],
        [owner, 'publish'],
        [owner, 'archive'],
      ]
    ),
    hqPrivateDraft: await create(
      owner,
      null,
      'private',
      content('Headquarters private draft')
    ),
    publishedPrivate: await create(
      secretary,
      branch.a,
      'private',
      content('Published privately'),
      [
        [secretary, 'submit', { reviewBy: 'headquarters' }],
        [owner, 'approve'],
        [owner, 'publish'],
      ]
    ),
  };
  const keys = Object.keys(R);
  const keyOf = new Map(Object.entries(R).map(([key, r]) => [r.id, key]));
  async function assertReads(actor, expected) {
    const list = await request(`/api/minutes/records?workspaceId=${W}`, {
      actor,
    });
    assert.equal(list.status, 200);
    assert.deepEqual(
      list.data.records.map((r) => keyOf.get(r.id)).sort(),
      [...expected].sort(),
      `${actor.name}: listed records`
    );
    for (const key of keys) {
      const one = await request(
        `/api/minutes/records?workspaceId=${W}&id=${R[key].id}`,
        { actor }
      );
      assert.equal(
        one.status,
        expected.includes(key) ? 200 : 404,
        `${actor.name} → ${key}`
      );
    }
  }
  const published = ['publishedWorkspace', 'publishedPublic'];
  await assertReads(owner, keys);
  await assertReads(head, keys);
  pass(
    'owners and headquarters administrators read every workspace record, including private drafts and archives'
  );
  await assertReads(admin, [
    'secBranchDraft',
    'secPending',
    'approvedUnpublished',
    'publishedBranchA',
    ...published,
  ]);
  pass(
    'branch administrators read non-private records in their exact branch, never private drafts or other branches'
  );
  await assertReads(secretary, [
    'secPrivateDraft',
    'secBranchDraft',
    'secPending',
    'approvedUnpublished',
    'publishedBranchA',
    'publishedPrivate',
    ...published,
  ]);
  await assertReads(readerA, ['publishedBranchA', ...published]);
  await assertReads(readerB, ['branchBDraft', 'publishedBranchB', ...published]);
  pass(
    'secretaries and members read their own drafts and published records allowed by their audience only'
  );

  // ---- Choice 8: approved content is locked ----
  let locked = R.publishedBranchA;
  const before = await recordsCollection.findOne({ id: locked.id });
  for (const actor of [owner, head, admin, secretary])
    assert.equal(
      (
        await patch(actor, locked, 'save', {
          content: content('Rewritten decision'),
        })
      ).status,
      403,
      actor.name
    );
  locked = await step(admin, locked, 'unpublish');
  for (const actor of [owner, secretary])
    assert.equal(
      (
        await patch(actor, locked, 'save', {
          content: content('Rewritten decision'),
        })
      ).status,
      403
    );
  assert.equal(
    (await patch(owner, locked, 'request_changes', { note: 'Reopen' })).status,
    403
  );
  assert.equal((await patch(secretary, locked, 'submit')).status, 403);
  const after = await recordsCollection.findOne({ id: locked.id });
  assert.deepEqual(contentOf(after), contentOf(before));
  assert.equal(after.approval, 'approved');
  assert.deepEqual(
    after.history.find((event) => event.action === 'approve').content,
    contentOf(after)
  );
  pass(
    'approved content stays locked for every role, including after unpublishing, and matches its approval snapshot'
  );

  // ---- Choice 9: atomic revision checks and retained history ----
  let draft = await create(
    secretary,
    branch.a,
    'branch',
    content('Concurrent draft')
  );
  const saves = await Promise.all([
    patch(secretary, draft, 'save', { content: content('Secretary version') }),
    patch(admin, draft, 'save', { content: content('Administrator version') }),
  ]);
  assert.deepEqual(saves.map((s) => s.status).sort(), [200, 409]);
  const winner = saves.find((s) => s.status === 200).data.record;
  let storedDraft = await recordsCollection.findOne({ id: draft.id });
  assert.equal(storedDraft.revision, 2);
  assert.equal(storedDraft.title, winner.title);
  assert.equal(storedDraft.history.length, 2);
  pass(
    'simultaneous saves at one revision: exactly one succeeds and the other receives 409 without overwriting'
  );
  const stale = winner;
  draft = await step(secretary, winner, 'submit', { reviewBy: 'headquarters' });
  assert.equal(
    (await patch(secretary, stale, 'save', { content: content('Late edit') }))
      .status,
    409
  );
  const approvals = await Promise.all([
    patch(owner, draft, 'approve'),
    patch(head, draft, 'approve'),
  ]);
  assert.deepEqual(approvals.map((a) => a.status).sort(), [200, 409]);
  draft = approvals.find((a) => a.status === 200).data.record;
  assert.equal((await patch(head, stale, 'approve')).status, 409);
  pass(
    'stale writes return 409, even when the newer state no longer permits the action'
  );
  assert.equal(
    (await patch(owner, { ...draft, revision: undefined }, 'publish')).status,
    400
  );
  assert.equal(
    (
      await patch(
        owner,
        { ...draft, revision: String(draft.revision) },
        'publish'
      )
    ).status,
    400
  );
  assert.equal(
    (await recordsCollection.findOne({ id: draft.id })).publication,
    'draft'
  );
  pass('writes must state the integer revision they change');
  storedDraft = await recordsCollection.findOne({ id: draft.id });
  assert.equal(storedDraft.history.length, storedDraft.revision);
  assert.deepEqual(
    storedDraft.history.map((event) => event.action),
    ['Created draft', 'save', 'submit', 'approve']
  );
  assert.equal(storedDraft.history[0].content.title, 'Concurrent draft');
  assert.equal(storedDraft.history[1].content.title, winner.title);
  assert.ok(
    storedDraft.history.every(
      (event) => event.actorId && event.state && event.at
    )
  );
  const publicHistory = (
    await recordsCollection.findOne({ id: R.publishedPublic.id })
  ).history;
  assert.equal(publicHistory[0].content.discussion, secret);
  pass(
    'every accepted write appends one event with actor, state and a content snapshot; earlier drafts are retained'
  );

  // ---- Choice 11: public pages expose approved, published, public content only ----
  let pub = R.publishedPublic;
  const anonymous = (path) => request(path, { actor: null });
  const page = await anonymous(`/public/${pub.id}`);
  assert.equal(page.status, 200);
  assert.ok(page.text.includes('Public decision'));
  assert.match(page.headers.get('cache-control') || '', /no-store/);
  const nextData = JSON.parse(
    page.text.match(
      /<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s
    )[1]
  );
  assert.deepEqual(Object.keys(nextData.props.pageProps), ['record']);
  assert.ok(
    Object.keys(nextData.props.pageProps.record).every((key) =>
      CONTENT_FIELDS.includes(key)
    ),
    Object.keys(nextData.props.pageProps.record).join(', ')
  );
  const privateValues = [
    W,
    branch.a,
    branch.b,
    ...test.actors.flatMap((actor) => [actor.id, actor.email]),
    'Pilot Owner',
    secret,
  ];
  for (const value of privateValues)
    assert.ok(!page.text.includes(value), `public page exposed ${value}`);
  const dataRoute = `/_next/data/${nextData.buildId}/public/${pub.id}.json`;
  const data = await anonymous(dataRoute);
  assert.equal(data.status, 200);
  assert.match(data.headers.get('cache-control') || '', /no-store/);
  assert.ok(
    Object.keys(data.data.pageProps.record).every((key) =>
      CONTENT_FIELDS.includes(key)
    )
  );
  for (const value of privateValues)
    assert.ok(!data.text.includes(value), `data route exposed ${value}`);
  pass(
    'public pages and their data route return content only: no IDs, members, author, history or draft text, and no-store'
  );
  for (const key of [
    'secPending',
    'approvedUnpublished',
    'publishedBranchA',
    'publishedWorkspace',
    'publishedPrivate',
    'archived',
    'hqPrivateDraft',
  ])
    assert.equal((await anonymous(`/public/${R[key].id}`)).status, 404, key);
  assert.equal((await anonymous('/public/not-a-record')).status, 404);
  assert.equal((await anonymous(`/public/${'x'.repeat(150)}`)).status, 404);
  pass(
    'records that are not approved, published and explicitly public return 404'
  );
  const publicStatus = async () =>
    (await anonymous(`/public/${pub.id}`)).status;
  pub = await step(owner, pub, 'unpublish');
  assert.equal(await publicStatus(), 404);
  assert.ok(!(await anonymous(dataRoute)).text.includes('Public decision'));
  pub = await step(owner, pub, 'publish');
  assert.equal(await publicStatus(), 200);
  pub = await step(head, pub, 'set_visibility', { visibility: 'workspace' });
  assert.equal(await publicStatus(), 404);
  pub = await step(head, pub, 'set_visibility', { visibility: 'public' });
  assert.equal(await publicStatus(), 200);
  pub = await step(owner, pub, 'archive');
  assert.equal(await publicStatus(), 404);
  pass(
    'unpublishing, narrowing the audience or archiving removes public access on the very next request'
  );
} finally {
  await test.cleanup();
}
