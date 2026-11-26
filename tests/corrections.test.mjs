import test from 'node:test';
import assert from 'node:assert/strict';
import { canProposeCorrection, hasMatchingCorrectionAudience, hasSubstantiveCorrection } from '../src/lib/minutes/corrections.ts';
import { projectBriefing } from '../src/lib/minutes/briefing.ts';

const source = {
  id: 'original', workspaceId: 'org', branchId: 'lagos', subspaceId: null,
  authorId: 'secretary', authorName: 'Secretary', title: 'Council minutes', type: 'meeting',
  date: '2026-11-26', venue: '', chairperson: '', secretary: '', attendees: '', agenda: '',
  discussion: 'Budget discussion', decisions: 'Approve the plan', nextMeeting: '',
  actions: [{ id: 'one', title: 'File report', assigneeIds: ['writer'], dueDate: '', done: false }],
  approval: 'approved', publication: 'published', visibility: 'branch',
  revision: 3, history: [], createdAt: '', updatedAt: '',
};
const writer = { userId: 'writer', role: 'secretary', branchIds: ['lagos'] };
const outsider = { userId: 'outsider', role: 'secretary', branchIds: ['abuja'] };

test('only a writer in the exact source space can propose a correction to an approved published record', () => {
  assert.equal(canProposeCorrection(source, writer), true);
  assert.equal(canProposeCorrection(source, outsider), false);
  assert.equal(canProposeCorrection({ ...source, approval: 'pending' }, writer), false);
  assert.equal(canProposeCorrection({ ...source, publication: 'draft' }, writer), false);
});

test('a correction needs changed content and matching scope and audience before publication', () => {
  const copy = { ...source, id: 'correction', correctionOfId: source.id, actions: [],
    approval: 'draft', publication: 'draft', visibility: 'private' };
  assert.equal(hasSubstantiveCorrection(source, copy), false, 'dropping old tasks is not a correction');
  assert.equal(hasSubstantiveCorrection(source, { ...copy, decisions: 'Approve the revised plan' }), true);
  assert.equal(hasMatchingCorrectionAudience(source, copy), false);
  assert.equal(hasMatchingCorrectionAudience(source, { ...copy, visibility: 'branch' }), true);
  assert.equal(hasMatchingCorrectionAudience(source, { ...copy, visibility: 'branch', branchId: 'abuja' }), false);
});

test('a briefing flags a published successor only when the viewer can read it', () => {
  const workspace = { id: 'org', name: 'Council', kind: 'organization', branches: [
    { id: 'lagos', name: 'Lagos', parentId: null, location: '' },
    { id: 'abuja', name: 'Abuja', parentId: null, location: '' },
  ], members: [writer, outsider] };
  const publicSource = { ...source, visibility: 'workspace' };
  const correction = { ...publicSource, id: 'newer', correctionOfId: source.id,
    decisions: 'Approve the revised plan', branchId: 'abuja' };
  const visible = projectBriefing(workspace, writer.userId, [publicSource], [], [], '', [correction]);
  assert.equal(visible.decisions[0].correctionId, 'newer');
  const hidden = projectBriefing(workspace, writer.userId, [publicSource], [], [], '', [
    { ...correction, visibility: 'branch' },
  ]);
  assert.equal(hidden.decisions[0].correctionId, undefined);
});
