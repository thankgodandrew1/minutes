import assert from 'node:assert/strict';
import { pilotFixtures } from './lib/pilot-fixtures.mjs';

const test = await pilotFixtures('future-witness');
const { request, pass, db } = test;
const tokenOf = (url) => new URL(url).pathname.split('/').pop();
const reviewAt = new Date(Date.now() + 180 * 86400000)
  .toISOString()
  .slice(0, 10);
let workspaceId = '';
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
  decisions: 'Archive the paper records.',
  actions: [],
  nextMeeting: '',
});

try {
  const owner = await test.createActor('Owner');
  const secretary = await test.createActor('Lagos Secretary');
  const lagos = await test.createActor('Lagos Member');
  const abuja = await test.createActor('Abuja Member');
  const workspace = await test.createWorkspace(
    owner,
    'Future witness organization'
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
  async function createRecord(title, visibility) {
    const result = await request('/api/minutes/records', {
      actor: secretary,
      method: 'POST',
      body: {
        workspaceId: W,
        branchId: lagosId,
        visibility,
        content: content(title),
      },
    });
    assert.equal(result.status, 201, result.data?.error);
    return result.data.record;
  }
  async function publish(record) {
    for (const action of ['submit', 'approve', 'publish']) {
      const result = await request('/api/minutes/records', {
        actor: action === 'submit' ? secretary : owner,
        method: 'PATCH',
        body: {
          workspaceId: W,
          id: record.id,
          revision: record.revision,
          action,
        },
      });
      assert.equal(result.status, 200, `${action}: ${result.data?.error}`);
      record = result.data.record;
    }
    return record;
  }
  const draft = await createRecord('Archive decision draft', 'branch');
  const input = {
    workspaceId: W,
    sourceRecordId: draft.id,
    question: 'Will the paper archive be catalogued by June?',
    probability: 70,
    reviewAt,
    successCriteria:
      'A later approved record confirms the catalogue is complete.',
    reasoning: 'Volunteers have committed to the work.',
    alternative: 'The work could be delayed.',
  };
  assert.equal(
    (
      await request('/api/minutes/future-witnesses', {
        actor: secretary,
        method: 'POST',
        body: input,
      })
    ).status,
    409
  );
  const source = await publish(draft);
  assert.equal(
    (
      await request('/api/minutes/future-witnesses', {
        actor: lagos,
        method: 'POST',
        body: input,
      })
    ).status,
    403
  );
  const created = await request('/api/minutes/future-witnesses', {
    actor: secretary,
    method: 'POST',
    body: input,
  });
  assert.equal(created.status, 201, created.data?.error);
  const witnessId = created.data.witness.id;
  assert.equal(created.data.witness.question, input.question);
  assert.equal(created.data.witness.createdById, undefined);
  assert.equal(created.data.witness._id, undefined);
  pass(
    'a precise future test is locked to an approved source by a writer in its exact space'
  );

  const chorus = (actor, method = 'GET', values) =>
    request(
      method === 'GET'
        ? `/api/minutes/chorus?workspaceId=${W}&witnessId=${witnessId}`
        : '/api/minutes/chorus',
      {
        actor,
        method,
        ...(method === 'POST'
          ? { body: { workspaceId: W, witnessId, ...values } }
          : {}),
      }
    );
  assert.equal((await chorus(abuja)).status, 404);
  assert.equal(
    (
      await chorus(secretary, 'POST', {
        probability: 70,
        expectedGroupProbability: 50,
        signal: 'Watch whether volunteers finish the catalogue.',
      })
    ).status,
    201
  );
  assert.equal(
    (
      await chorus(lagos, 'POST', {
        probability: 30,
        expectedGroupProbability: 60,
        signal: 'Funding may delay the work.',
      })
    ).status,
    201
  );
  assert.equal(
    (
      await chorus(secretary, 'POST', {
        probability: 80,
        expectedGroupProbability: 60,
      })
    ).status,
    409
  );
  const blind = await chorus(secretary);
  assert.equal(blind.data.phase, 'collecting');
  assert.equal(blind.data.count, 2);
  assert.equal(blind.data.mine.probability, 70);
  assert.equal(blind.data.summary, null);
  assert.equal(JSON.stringify(blind.data).includes('Funding may delay'), false);
  const beforeReveal = await request('/api/minutes/future-witnesses', {
    actor: lagos,
  });
  const beforeForecast = beforeReveal.data.witnesses.find(
    (item) => item.id === witnessId
  );
  assert.equal(beforeForecast.probability, null);
  assert.equal(beforeForecast.reasoning, '');
  assert.equal(
    (
      await request('/api/minutes/future-witnesses', { actor: secretary })
    ).data.witnesses.find((item) => item.id === witnessId).probability,
    70
  );
  pass(
    'members lock independent and expected-group estimates once; peers remain blind'
  );

  const raceWitness = await request('/api/minutes/future-witnesses', {
    actor: secretary,
    method: 'POST',
    body: {
      ...input,
      question: 'Will the catalogue receive a second review by June?',
    },
  });
  assert.equal(raceWitness.status, 201, raceWitness.data?.error);
  const raceBody = {
    workspaceId: W,
    witnessId: raceWitness.data.witness.id,
    probability: 55,
    expectedGroupProbability: 50,
  };
  const race = await Promise.all(
    [1, 2].map(() =>
      request('/api/minutes/chorus', {
        actor: owner,
        method: 'POST',
        body: raceBody,
      })
    )
  );
  assert.deepEqual(race.map((result) => result.status).sort(), [201, 409]);
  assert.equal(
    await db
      .collection('minutes_chorus')
      .countDocuments({ witnessId: raceBody.witnessId }),
    1
  );
  assert.equal(
    (
      await db
        .collection('minutes_future_witnesses')
        .findOne({ id: raceBody.witnessId })
    ).chorusCount,
    1
  );
  pass(
    'simultaneous submissions leave one locked estimate and one parent count'
  );

  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  await db
    .collection('minutes_future_witnesses')
    .updateOne({ id: witnessId }, { $set: { reviewAt: yesterday } });
  const revealed = await chorus(lagos);
  assert.equal(revealed.data.phase, 'revealed');
  assert.equal(revealed.data.summary.mean, 50);
  assert.equal(revealed.data.summary.expectedMean, 55);
  assert.equal(revealed.data.summary.gap, -5);
  assert.equal(
    (
      await request('/api/minutes/future-witnesses', { actor: lagos })
    ).data.witnesses.find((item) => item.id === witnessId).probability,
    70
  );
  assert.ok(!JSON.stringify(revealed.data.summary).includes(secretary.id));
  assert.equal(
    (
      await chorus(owner, 'POST', {
        probability: 50,
        expectedGroupProbability: 50,
      })
    ).status,
    409
  );
  const dueForSecretary = await request('/api/minutes/notifications', {
    actor: secretary,
  });
  const dueForMember = await request('/api/minutes/notifications', {
    actor: lagos,
  });
  assert.equal(dueForSecretary.status, 200, dueForSecretary.data?.error);
  assert.ok(
    dueForSecretary.data.futureTests.some((item) => item.id === witnessId)
  );
  assert.ok(
    !dueForMember.data.futureTests.some((item) => item.id === witnessId)
  );
  await db
    .collection('minutes_future_witnesses')
    .updateOne({ id: witnessId }, { $set: { reviewAt } });
  pass(
    'a due test alerts its exact-space writer without notifying a read-only member'
  );

  const list = (actor) => request('/api/minutes/future-witnesses', { actor });
  assert.ok(
    (await list(lagos)).data.witnesses.some((item) => item.id === witnessId)
  );
  assert.ok(
    !(await list(abuja)).data.witnesses.some((item) => item.id === witnessId)
  );
  assert.equal(
    (
      await request('/api/minutes/future-witnesses', {
        actor: abuja,
        method: 'PATCH',
        body: {
          workspaceId: W,
          id: witnessId,
          outcome: 'yes',
          resolutionNote: 'The archive is complete.',
          evidenceRecordId: source.id,
        },
      })
    ).status,
    404
  );
  pass(
    'a forecast follows its source audience; another branch cannot discover or resolve it'
  );

  const privateEvidence = await publish(
    await createRecord('Private outcome note', 'private')
  );
  const resolve = (evidenceRecordId) =>
    request('/api/minutes/future-witnesses', {
      actor: secretary,
      method: 'PATCH',
      body: {
        workspaceId: W,
        id: witnessId,
        outcome: 'yes',
        resolutionNote: 'The approved record confirms completion.',
        evidenceRecordId,
      },
    });
  assert.equal(
    (await resolve(privateEvidence.id)).status,
    400,
    'evidence cannot be narrower than the source audience'
  );
  const evidence = await publish(
    await createRecord('Archive completion report', 'branch')
  );
  const result = await resolve(evidence.id);
  assert.equal(result.status, 200, result.data?.error);
  assert.equal(result.data.witness.score, 0.09);
  assert.equal(result.data.witness.evidenceRecordId, evidence.id);
  assert.equal(
    (await resolve(evidence.id)).status,
    409,
    'resolution is one-time'
  );
  const after = (await list(lagos)).data.witnesses.find(
    (item) => item.id === witnessId
  );
  assert.equal(after.outcome, 'yes');
  assert.equal(after.evidenceTitle, 'Archive completion report');
  assert.equal(after.question, input.question);
  const settledChorus = await chorus(lagos);
  assert.equal(settledChorus.data.phase, 'revealed');
  assert.equal(settledChorus.data.summary.groupBrier, 0.25);
  assert.ok(
    !(
      await request('/api/minutes/notifications', { actor: secretary })
    ).data.futureTests.some((item) => item.id === witnessId)
  );
  pass(
    'later approved evidence resolves a locked test once, with a Brier score and source-safe visibility'
  );
} finally {
  if (workspaceId)
    await db.collection('minutes_chorus').deleteMany({ workspaceId });
  if (workspaceId)
    await db.collection('minutes_future_witnesses').deleteMany({ workspaceId });
  await test.cleanup();
}
