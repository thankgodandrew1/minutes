import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import mongoose from 'mongoose';
import { verifyBackup } from '../scripts/lib/backup-verification.mjs';

const { EJSON } = mongoose.mongo.BSON;

function fixture(t) {
  const source = mkdtempSync(path.join(tmpdir(), 'minutes-backup-test-'));
  t.after(() => rmSync(source, { recursive: true, force: true }));
  const manifest = {
    format: 'minutes-backup-v1',
    database: 'minutes_test',
    createdAt: '2026-12-10T00:00:00.000Z',
    collections: { accounts: 1, records: 1 },
    sha256: {},
  };
  for (const name of Object.keys(manifest.collections)) {
    const document = {
      _id: new mongoose.Types.ObjectId(),
      name,
      at: new Date(),
    };
    const archive = gzipSync(
      `${EJSON.stringify(document, { relaxed: false })}\n`
    );
    writeFileSync(path.join(source, `${name}.jsonl.gz`), archive);
    manifest.sha256[name] = createHash('sha256').update(archive).digest('hex');
  }
  const saveManifest = () =>
    writeFileSync(path.join(source, 'manifest.json'), JSON.stringify(manifest));
  saveManifest();
  return { source, manifest, saveManifest };
}

test('a complete backup verifies its compressed archives and document counts', async (t) => {
  const { source } = fixture(t);
  const checked = [];
  await verifyBackup(source, (item) => checked.push(item));
  assert.deepEqual(
    checked.map(({ name, count, checksumPresent }) => [
      name,
      count,
      checksumPresent,
    ]),
    [
      ['accounts', 1, true],
      ['records', 1, true],
    ]
  );
});

test('a damaged later archive fails before restore can connect to the database', async (t) => {
  const { source } = fixture(t);
  writeFileSync(path.join(source, 'records.jsonl.gz'), 'damaged');
  await assert.rejects(verifyBackup(source), /checksum mismatch for records/);
});

test('a mismatched count fails even if the archive checksum matches', async (t) => {
  const { source, manifest, saveManifest } = fixture(t);
  manifest.collections.records = 2;
  saveManifest();
  await assert.rejects(verifyBackup(source), /count mismatch for records/);
});

test('older backups without checksums still receive archive and document checks', async (t) => {
  const { source, manifest, saveManifest } = fixture(t);
  delete manifest.sha256;
  saveManifest();
  const checked = [];
  await verifyBackup(source, (item) => checked.push(item.checksumPresent));
  assert.deepEqual(checked, [false, false]);
});

test('manifest paths cannot escape the backup folder', async (t) => {
  const { source, manifest, saveManifest } = fixture(t);
  manifest.collections['../outside'] = 1;
  manifest.sha256['../outside'] = '0'.repeat(64);
  saveManifest();
  await assert.rejects(verifyBackup(source), /Invalid collection entry/);
});
