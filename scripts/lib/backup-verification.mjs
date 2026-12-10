import { createHash } from 'node:crypto';
import { createReadStream, readFileSync } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import mongoose from 'mongoose';

const { EJSON } = mongoose.mongo.BSON;
const collectionName = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;

export function readBackupManifest(source) {
  const manifest = JSON.parse(
    readFileSync(path.join(source, 'manifest.json'), 'utf8')
  );
  if (
    manifest?.format !== 'minutes-backup-v1' ||
    typeof manifest.database !== 'string' ||
    !manifest.database ||
    !manifest.collections ||
    typeof manifest.collections !== 'object' ||
    Array.isArray(manifest.collections)
  ) {
    throw new Error('This folder is not a valid Minutes backup.');
  }
  const names = Object.keys(manifest.collections);
  if (names.length === 0)
    throw new Error('The backup contains no collections.');
  for (const name of names) {
    if (
      !collectionName.test(name) ||
      name === '..' ||
      !Number.isSafeInteger(manifest.collections[name]) ||
      manifest.collections[name] < 0
    ) {
      throw new Error(`Invalid collection entry in backup manifest: ${name}`);
    }
    const digest = manifest.sha256?.[name];
    if (digest !== undefined && !/^[a-f0-9]{64}$/.test(digest))
      throw new Error(`Invalid SHA-256 digest for ${name}.`);
  }
  if (
    manifest.sha256 &&
    (typeof manifest.sha256 !== 'object' ||
      Array.isArray(manifest.sha256) ||
      Object.keys(manifest.sha256).some((name) => !names.includes(name)) ||
      names.some((name) => !Object.hasOwn(manifest.sha256, name)))
  ) {
    throw new Error('Invalid backup digest entries.');
  }
  return manifest;
}

export async function sha256File(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

async function countDocuments(file, name) {
  let count = 0;
  let pending = '';
  const decoder = new TextDecoder();
  const parseLine = (line) => {
    if (!line.trim()) return;
    try {
      const document = EJSON.parse(line, { relaxed: false });
      if (!document || typeof document !== 'object' || Array.isArray(document))
        throw new Error('Expected a document.');
    } catch (error) {
      throw new Error(`Invalid document in ${name}: ${error.message}`);
    }
    count++;
  };
  await pipeline(createReadStream(file), createGunzip(), async (chunks) => {
    for await (const chunk of chunks) {
      pending += decoder.decode(chunk, { stream: true });
      if (pending.length > 64 * 1024 * 1024)
        throw new Error(
          `A document in ${name} exceeds the verification limit.`
        );
      let end;
      while ((end = pending.indexOf('\n')) !== -1) {
        parseLine(pending.slice(0, end));
        pending = pending.slice(end + 1);
      }
    }
    pending += decoder.decode();
    if (pending) parseLine(pending);
  });
  return count;
}

export async function verifyBackup(source, onCollection = () => {}) {
  const manifest = readBackupManifest(source);
  for (const [name, expected] of Object.entries(manifest.collections)) {
    const file = path.join(source, `${name}.jsonl.gz`);
    const actualHash = await sha256File(file);
    if (manifest.sha256?.[name] && actualHash !== manifest.sha256[name])
      throw new Error(`Backup checksum mismatch for ${name}.`);
    const actualCount = await countDocuments(file, name);
    if (actualCount !== expected)
      throw new Error(
        `Backup count mismatch for ${name}: expected ${expected}, found ${actualCount}.`
      );
    onCollection({
      name,
      count: actualCount,
      sha256: actualHash,
      checksumPresent: !!manifest.sha256?.[name],
    });
  }
  return manifest;
}
