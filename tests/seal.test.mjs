import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeQr, formatBits, reedSolomon, versionBits } from '../src/lib/minutes/qr.ts';
import { canonicalRecord, formatFingerprint } from '../src/lib/minutes/sealCanonical.ts';
import { fingerprint, parseSealCode, sealCode, sealKey, sealSigningKey, sealPublicKey, signedSealCode, verifySeal, verifySignedSeal } from '../src/lib/minutes/seal.ts';

test('Reed–Solomon matches the published worked example', () => {
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepEqual(reedSolomon(data, 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});
test('format and version bits match the standard tables', () => {
  const levelM = ['101010000010010', '101000100100101', '101111001111100', '101101101001011', '100010111111001', '100000011001110', '100111110010111', '100101010100000'];
  levelM.forEach((bits, mask) => assert.equal(formatBits(mask).toString(2).padStart(15, '0'), bits, `mask ${mask}`));
  assert.equal(versionBits(7).toString(2).padStart(18, '0'), '000111110010010100');
  assert.equal(versionBits(10).toString(2).padStart(18, '0'), '001010010011010011');
});

/** An independent reader: finds the mask from the format bits, unmasks, reads the zigzag, checks error correction, parses byte mode. */
function decode(grid) {
  const size = grid.length;
  const version = (size - 17) / 4;
  const formatRead = [];
  for (let i = 0; i <= 5; i++) formatRead.push(grid[i][8]);
  formatRead.push(grid[7][8], grid[8][8], grid[8][7]);
  for (let i = 9; i < 15; i++) formatRead.push(grid[8][14 - i]);
  const formatValue = formatRead.reduce((value, bit, i) => value | (bit ? 1 << i : 0), 0);
  const mask = [0, 1, 2, 3, 4, 5, 6, 7].find((m) => formatBits(m) === formatValue);
  assert.notEqual(mask, undefined, 'format bits name a level-M mask');
  const second = [];
  for (let i = 0; i < 8; i++) second.push(grid[8][size - 1 - i]);
  for (let i = 8; i < 15; i++) second.push(grid[size - 15 + i][8]);
  assert.equal(second.reduce((value, bit, i) => value | (bit ? 1 << i : 0), 0), formatValue, 'both format copies agree');
  // Function modules, built from the layout rules rather than reused from the encoder.
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const mark = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < size && y < size) fn[y][x] = true; };
  mark(0, 0, 9, 9); mark(size - 8, 0, 8, 9); mark(0, size - 8, 9, 8);
  mark(6, 0, 1, size); mark(0, 6, size, 1);
  const align = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]][version];
  const last = align.length - 1;
  // Every combination except the three that would overlap a finder pattern.
  align.forEach((ax, i) => align.forEach((ay, j) => { if (!((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0))) mark(ax - 2, ay - 2, 5, 5); }));
  if (version >= 7) { mark(size - 11, 0, 3, 6); mark(0, size - 11, 6, 3); }
  const maskFn = [
    (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ][mask];
  const bits = [];
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const y = upward ? size - 1 - step : step;
      for (const x of [col, col - 1]) if (!fn[y][x]) bits.push(grid[y][x] !== maskFn(x, y));
    }
    upward = !upward;
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(bits.slice(i, i + 8).reduce((value, bit) => (value << 1) | (bit ? 1 : 0), 0));
  const table = { 1: [10, [[1, 16]]], 2: [16, [[1, 28]]], 3: [26, [[1, 44]]], 4: [18, [[2, 32]]], 5: [24, [[2, 43]]], 6: [16, [[4, 27]]], 7: [18, [[4, 31]]], 8: [22, [[2, 38], [2, 39]]], 9: [22, [[3, 36], [2, 37]]], 10: [26, [[4, 43], [1, 44]]] }[version];
  const [ecLength, groups] = table;
  const sizes = groups.flatMap(([count, length]) => new Array(count).fill(length));
  const blocks = sizes.map(() => []);
  let index = 0;
  for (let i = 0; i < Math.max(...sizes); i++) sizes.forEach((length, b) => { if (i < length) blocks[b].push(bytes[index++]); });
  const ec = sizes.map(() => []);
  for (let i = 0; i < ecLength; i++) sizes.forEach((_, b) => ec[b].push(bytes[index++]));
  blocks.forEach((block, b) => assert.deepEqual(reedSolomon(block, ecLength), ec[b], `block ${b} error correction`));
  const data = blocks.flat();
  const stream = data.flatMap((byte) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (byte >> i) & 1));
  const read = (from, length) => stream.slice(from, from + length).reduce((value, bit) => (value << 1) | bit, 0);
  assert.equal(read(0, 4), 0b0100, 'byte mode');
  const countBits = version < 10 ? 8 : 16;
  const count = read(4, countBits);
  const out = [];
  for (let i = 0; i < count; i++) out.push(read(4 + countBits + i * 8, 8));
  return { text: new TextDecoder().decode(new Uint8Array(out)), version };
}

test('QR codes decode back to their text, from one character to a long verification link', () => {
  const samples = [
    'A',
    'https://minutes.example/verify/demo',
    'https://minutes.example/verify/0d4c2f9e-6b1a-4e7b-9a55-2f3c8d1e7a10.mfx2k9a1.AbCdEfGhIjKlMnOpQrStUv',
    `https://a-much-longer-host-name.example.org/verify/${'x'.repeat(150)}`,
    'Ọ̀rọ̀ àgbà — ₦1,200,000',
    `https://minutes.example/verify/${'y'.repeat(89)}`,
  ];
  const versions = samples.map((text) => {
    const grid = encodeQr(text);
    assert.equal(grid.length, grid[0].length);
    // Finder pattern in the top-left: a dark ring around a light ring around a dark 3×3 centre.
    assert.deepEqual(grid[0].slice(0, 7), [true, true, true, true, true, true, true]);
    assert.deepEqual(grid[1].slice(0, 7), [true, false, false, false, false, false, true]);
    assert.equal(grid[3][3], true);
    assert.equal(grid[grid.length - 8][8], true, 'the dark module');
    const decoded = decode(grid);
    assert.equal(decoded.text, text);
    return decoded.version;
  });
  assert.deepEqual(versions, [1, 3, 6, 10, 3, 7]);
  assert.throws(() => encodeQr('x'.repeat(214)), /213 bytes/);
});

const record = {
  id: 'rec-1', workspaceId: 'org', title: 'AGM', type: 'meeting', date: '2026-11-14', venue: 'Hall', chairperson: 'Ada', secretary: 'Sarah',
  attendees: '146 members', agenda: '1. Accounts', discussion: 'Line one\r\nLine two', decisions: 'Adopt the accounts.',
  actions: [{ id: 'a1', title: 'File returns', assignee: 'Ifeoma', assigneeIds: ['p2', 'p1'], dueDate: '2026-12-01', done: false }], nextMeeting: '',
};
test('fingerprints cover the approved content, not task progress or line-ending differences', () => {
  const approvedAt = '2026-11-15T09:00:00.000Z';
  const base = fingerprint(record, approvedAt);
  assert.match(base, /^[0-9a-f]{64}$/);
  assert.equal(fingerprint({ ...record, actions: [{ ...record.actions[0], done: true }] }, approvedAt), base, 'ticking a task off does not change it');
  assert.equal(fingerprint({ ...record, discussion: 'Line one\nLine two' }, approvedAt), base);
  assert.equal(fingerprint({ ...record, actions: [{ ...record.actions[0], assigneeIds: ['p1', 'p2'] }] }, approvedAt), base);
  assert.notEqual(fingerprint({ ...record, decisions: 'Reject the accounts.' }, approvedAt), base);
  assert.notEqual(fingerprint(record, '2026-11-16T09:00:00.000Z'), base, 'a later approval has its own fingerprint');
  assert.ok(canonicalRecord(record, approvedAt).startsWith('["minutes-seal-v1"'));
  assert.equal(formatFingerprint('abcdef0123456789abcdef0123456789ffff'), 'ABCD EF01 2345 6789 ABCD EF01 2345 6789 FFFF');
});

const key = sealKey('a-test-secret-that-is-long-enough-123');
const event = (action, at, content = record) => ({ at, by: 'Alex Morgan', actorId: 'u1', action, content });
const stored = (extra = {}) => ({
  ...record, branchId: null, authorId: 'u2', authorName: 'Sarah', visibility: 'workspace', approval: 'approved', publication: 'published',
  createdAt: '', updatedAt: '', revision: 3, history: [event('submit', '2026-11-14T15:00:00.000Z'), event('approve', '2026-11-15T09:00:00.000Z')], ...extra,
});
test('a seal verifies its own approval and reports later changes', () => {
  const approvedAt = '2026-11-15T09:00:00.000Z';
  const code = sealCode(key, record.id, approvedAt, fingerprint(record, approvedAt));
  assert.ok(parseSealCode(code));
  const current = verifySeal(key, code, stored());
  assert.equal(current.status, 'current');
  assert.equal(current.approval.by, 'Alex Morgan');
  assert.equal(verifySeal(key, code, stored({ publication: 'archived' })).status, 'archived');
  assert.equal(verifySeal(key, code, stored({ approval: 'draft' })).status, 'withdrawn');
  const reapproved = stored({ history: [...stored().history, event('approve', '2026-11-20T09:00:00.000Z', { ...record, decisions: 'Amended.' })] });
  const superseded = verifySeal(key, code, reapproved);
  assert.equal(superseded.status, 'superseded');
  assert.equal(superseded.latest.at, '2026-11-20T09:00:00.000Z');
});
test('forged, altered or mistyped codes never verify', () => {
  const approvedAt = '2026-11-15T09:00:00.000Z';
  const code = sealCode(key, record.id, approvedAt, fingerprint(record, approvedAt));
  assert.equal(verifySeal(sealKey('another-secret-that-is-long-enough-456'), code, stored()), null, 'a different server key');
  const edited = stored({ history: [event('approve', approvedAt, { ...record, decisions: 'Edited in the database.' })] });
  assert.equal(verifySeal(key, code, edited), null, 'approved content changed behind the app');
  const [id, time, signature] = code.split('.');
  assert.equal(verifySeal(key, `${id}.${time}.${signature.slice(0, -1)}A`, stored()), null);
  assert.equal(verifySeal(key, `${id}.${(parseInt(time, 36) + 1000).toString(36)}.${signature}`, stored()), null, 'a different approval time');
  assert.equal(verifySeal(key, code, { ...stored(), id: 'rec-2' }), null);
  for (const bad of ['', 'demo', 'a.b', 'rec-1.x.y', `${'r'.repeat(101)}.abc.${'s'.repeat(22)}`, 42]) assert.equal(parseSealCode(bad), null);
  assert.equal(sealKey(''), null);
  assert.equal(sealKey('short'), null);
});

test('Ed25519 seals verify offline with the public key and reject forged copies', async () => {
  const crypto = await import('node:crypto');
  const privateKey = sealSigningKey('a-test-secret-that-is-long-enough-123');
  const approvedAt = '2026-11-15T09:00:00.000Z';
  const digest = fingerprint(record, approvedAt);
  const code = signedSealCode(privateKey, record.id, approvedAt, digest);
  assert.equal(verifySignedSeal(privateKey, code, stored()).digest, digest);
  const { spki, fingerprint: keyPrint } = sealPublicKey(privateKey);
  assert.match(keyPrint, /^[0-9a-f]{64}$/);
  const [, id, time, signature] = code.split('.');
  const publicKey = crypto.createPublicKey({ key: Buffer.from(spki, 'base64'), format: 'der', type: 'spki' });
  assert.equal(crypto.verify(null, Buffer.from(`minutes-seal-v2|${id}|${time}|${digest}`), publicKey, Buffer.from(signature, 'base64url')), true);
  assert.equal(crypto.verify(null, Buffer.from(`minutes-seal-v2|${id}|${time}|${'0'.repeat(64)}`), publicKey, Buffer.from(signature, 'base64url')), false);
  assert.equal(verifySignedSeal(sealSigningKey('another-secret-that-is-long-enough-456'), code, stored()), null);
  assert.equal(verifySignedSeal(privateKey, code, stored({ history: [event('approve', approvedAt, { ...record, decisions: 'Tampered.' })] })), null);
});
