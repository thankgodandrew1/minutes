import assert from 'node:assert/strict';
import { pilotFixtures } from './lib/pilot-fixtures.mjs';

const test = await pilotFixtures('time-bridge');
const { request, pass, db } = test;
const tokenOf = (url) => new URL(url).pathname.split('/').pop();
const reviewAt = new Date(Date.now() + 180 * 86400000)
  .toISOString()
  .slice(0, 10);
const content = (title) => ({
  title,
  type: 'meeting',
  date: new Date().toISOString().slice(0, 10),
  venue: '',
  chairperson: '',
  secretary: '',
  attendees: '',
  agenda: '',
  discussion: '',
  decisions: 'Keep the paper archive safe.',
  actions: [],
  nextMeeting: '',
});
let workspaceId = '';

try {
  const owner = await test.createActor('Owner');
  const secretary = await test.createActor('Secretary');
  const lagos = await test.createActor('Lagos Reader');
  const abuja = await test.createActor('Abuja Reader');
  const workspace = await test.createWorkspace(
    owner,
    'Time Bridge organization'
  );
  const W = workspace.id;
  workspaceId = W;
  const branch = async (name) => {
    const response = await request('/api/minutes/branches', {
      actor: owner,
      method: 'POST',
      body: { workspaceId: W, name, location: '', parentId: null },
    });
    assert.equal(response.status, 201, response.data?.error);
    return response.data.branch.id;
  };
  const lagosId = await branch('Lagos');
  const abujaId = await branch('Abuja');
  for (const [actor, role, branchId] of [
    [secretary, 'secretary', lagosId],
    [lagos, 'member', lagosId],
    [abuja, 'member', abujaId],
  ]) {
    const invite = await request('/api/minutes/invitations', {
      actor: owner,
      method: 'POST',
      body: { workspaceId: W, email: actor.email, role, branchIds: [branchId] },
    });
    assert.equal(invite.status, 201, invite.data?.error);
    assert.equal(
      (
        await request('/api/minutes/invitations', {
          actor,
          method: 'POST',
          body: { action: 'accept', token: tokenOf(invite.data.url) },
        })
      ).status,
      200
    );
  }
  async function createRecord(title, visibility = 'branch') {
    const response = await request('/api/minutes/records', {
      actor: secretary,
      method: 'POST',
      body: {
        workspaceId: W,
        branchId: lagosId,
        visibility,
        content: content(title),
      },
    });
    assert.equal(response.status, 201, response.data?.error);
    return response.data.record;
  }
  async function publish(record) {
    for (const action of ['submit', 'approve', 'publish']) {
      const response = await request('/api/minutes/records', {
        actor: action === 'submit' ? secretary : owner,
        method: 'PATCH',
        body: {
          workspaceId: W,
          id: record.id,
          revision: record.revision,
          action,
        },
      });
      assert.equal(response.status, 200, `${action}: ${response.data?.error}`);
      record = response.data.record;
    }
    return record;
  }
  const draft = await createRecord('Archive starting decision');
  const make = (kind, heading, body, sourceRecordId = draft.id) => ({
    workspaceId: W,
    sourceRecordId,
    kind,
    heading,
    body,
    reviewAt,
  });
  const tripwireInput = make(
    'tripwire',
    'If the catalogue misses its first review',
    'Bring the delay to the next meeting and assign a new owner.'
  );
  assert.equal(
    (
      await request('/api/minutes/time-bridge', {
        actor: secretary,
        method: 'POST',
        body: tripwireInput,
      })
    ).status,
    409
  );
  const source = await publish(draft);
  assert.equal(
    (
      await request('/api/minutes/time-bridge', {
        actor: lagos,
        method: 'POST',
        body: tripwireInput,
      })
    ).status,
    403
  );
  const add = async (body) => {
    const response = await request('/api/minutes/time-bridge', {
      actor: secretary,
      method: 'POST',
      body,
    });
    assert.equal(response.status, 201, response.data?.error);
    assert.equal(response.data.artifact.createdById, undefined);
    assert.equal(response.data.artifact._id, undefined);
    return response.data.artifact;
  };
  const tripwire = await add(tripwireInput);
  const alternative = await add(
    make(
      'alternative',
      'Try a smaller volunteer-led catalogue instead',
      'The full catalogue was chosen for completeness. This lighter path may be useful if staffing falls short.'
    )
  );
  const letter = await add(
    make(
      'letter',
      'To the next custodians of the paper archive',
      'Remember why the archive mattered to its founders. Keep the evidence beside each later revision.'
    )
  );
  pass(
    'writers attach three locked artifact types only to approved records in their exact branch'
  );

  const list = (actor) => request('/api/minutes/time-bridge', { actor });
  const lagosBefore = await list(lagos);
  assert.deepEqual(
    lagosBefore.data.artifacts.map((item) => item.id).sort(),
    [tripwire.id, alternative.id].sort()
  );
  assert.ok(!(await list(abuja)).data.artifacts.length);
  assert.ok(
    (await list(owner)).data.artifacts.some(
      (item) => item.id === letter.id && item.body.includes('founders')
    )
  );
  assert.ok(
    (await list(secretary)).data.artifacts.some(
      (item) => item.id === letter.id && item.body.includes('founders')
    )
  );
  pass(
    'ordinary readers wait for future letters while headquarters retains oversight'
  );

  await db
    .collection('minutes_time_bridge')
    .updateOne({ id: letter.id }, { $set: { reviewAt: '2020-01-01' } });
  const lagosAfter = await list(lagos);
  assert.ok(
    lagosAfter.data.artifacts.some(
      (item) => item.id === letter.id && item.body.includes('founders')
    )
  );
  assert.ok(
    !(await list(abuja)).data.artifacts.some((item) => item.id === letter.id)
  );
  pass(
    'the dated letter opens to current source readers without crossing branch access'
  );

  const settle = (id, result, evidenceRecordId) =>
    request('/api/minutes/time-bridge', {
      actor: secretary,
      method: 'PATCH',
      body: {
        workspaceId: W,
        id,
        result,
        evidenceRecordId,
        resolutionNote:
          'The later approved minutes record the observed outcome.',
      },
    });
  assert.equal((await settle(letter.id, 'triggered', source.id)).status, 400);
  assert.equal((await settle(tripwire.id, 'revisited', source.id)).status, 400);
  assert.equal((await settle(tripwire.id, 'triggered', source.id)).status, 400);
  const privateEvidence = await publish(
    await createRecord('Private archive review', 'private')
  );
  assert.equal(
    (await settle(tripwire.id, 'triggered', privateEvidence.id)).status,
    400
  );
  const evidence = await publish(await createRecord('Archive progress review'));
  const tripwireResult = await settle(tripwire.id, 'triggered', evidence.id);
  assert.equal(tripwireResult.status, 200, tripwireResult.data?.error);
  assert.equal(tripwireResult.data.artifact.status, 'triggered');
  assert.equal(
    (await settle(tripwire.id, 'dismissed', evidence.id)).status,
    409
  );
  const alternativeResult = await settle(
    alternative.id,
    'retired',
    evidence.id
  );
  assert.equal(alternativeResult.status, 200, alternativeResult.data?.error);
  const readerResult = await list(lagos);
  assert.equal(
    readerResult.data.artifacts.find((item) => item.id === tripwire.id)
      .evidenceTitle,
    'Archive progress review'
  );
  assert.equal(
    readerResult.data.artifacts.find((item) => item.id === alternative.id)
      .status,
    'retired'
  );
  pass(
    'tripwires and alternatives settle once with later evidence visible to every source reader'
  );
  const narrowed = await request('/api/minutes/records', {
    actor: owner,
    method: 'PATCH',
    body: {
      workspaceId: W,
      id: evidence.id,
      revision: evidence.revision,
      action: 'set_visibility',
      visibility: 'private',
    },
  });
  assert.equal(narrowed.status, 200, narrowed.data?.error);
  const afterNarrowing = (await list(lagos)).data.artifacts.find(
    (item) => item.id === tripwire.id
  );
  assert.equal(afterNarrowing.evidenceTitle, null);
  assert.equal(afterNarrowing.evidenceRecordId, null);
  assert.equal(afterNarrowing.resolutionNote, '');
  pass(
    'a later audience change hides the evidence link and derived note from former readers'
  );
  const narrowedSource = await request('/api/minutes/records', {
    actor: owner,
    method: 'PATCH',
    body: {
      workspaceId: W,
      id: source.id,
      revision: source.revision,
      action: 'set_visibility',
      visibility: 'private',
    },
  });
  assert.equal(narrowedSource.status, 200, narrowedSource.data?.error);
  assert.equal((await list(lagos)).data.artifacts.length, 0);
  pass(
    'source audience changes immediately withdraw all three artifact types from former readers'
  );
} finally {
  if (workspaceId)
    await db.collection('minutes_time_bridge').deleteMany({ workspaceId });
  await test.cleanup();
}
