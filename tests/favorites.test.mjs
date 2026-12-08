import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FavoriteError,
  likeSentence,
  parseCaption,
  parseFavoriteKind,
  summarizeLikes,
} from '../src/lib/minutes/favorites.ts';

const visible = [
  { userId: 'me', name: 'Alex' },
  { userId: 'ruth', name: 'Ruth Morgan' },
  { userId: 'daniel', name: 'Daniel Morgan' },
];

test('likes count everyone, but name only people the viewer can see', () => {
  const summary = summarizeLikes(
    [{ userId: 'me' }, { userId: 'ruth' }, { userId: 'hidden-hq' }, { userId: 'ruth' }],
    'me',
    visible
  );
  assert.deepEqual(summary, { count: 3, liked: true, names: ['Ruth Morgan'], others: 1 });
  assert.equal(JSON.stringify(summary).includes('hidden-hq'), false);
});
test('like sentences read naturally', () => {
  const s = (entries, viewer = 'me') => likeSentence(summarizeLikes(entries.map((userId) => ({ userId })), viewer, visible));
  assert.equal(s([]), 'No likes yet');
  assert.equal(s(['me']), 'You like this');
  assert.equal(s(['ruth']), 'Ruth Morgan likes this');
  assert.equal(s(['hidden']), '1 person likes this');
  assert.equal(s(['hidden', 'other']), '2 people like this');
  assert.equal(s(['me', 'ruth']), 'You and Ruth Morgan like this');
  assert.equal(s(['me', 'ruth', 'daniel', 'hidden']), 'You, Daniel Morgan, Ruth Morgan and 1 other like this');
  assert.equal(s(['ruth', 'hidden', 'x']), 'Ruth Morgan and 2 others like this');
});
test('captions are trimmed single-line text of at most 200 characters', () => {
  assert.equal(parseCaption('  The garden\nchosen   for the reunion '), 'The garden chosen for the reunion');
  assert.equal(parseCaption(undefined), '');
  assert.equal(parseCaption(''), '');
  assert.equal(parseCaption('x'.repeat(200)).length, 200);
  assert.throws(() => parseCaption('x'.repeat(201)), FavoriteError);
  assert.throws(() => parseCaption({ text: 'nope' }), FavoriteError);
});
test('only memories and quotes can be favorites', () => {
  assert.equal(parseFavoriteKind('memory'), 'memory');
  assert.equal(parseFavoriteKind('quote'), 'quote');
  for (const value of ['record', '', null, { $ne: 1 }]) assert.throws(() => parseFavoriteKind(value), FavoriteError);
});
