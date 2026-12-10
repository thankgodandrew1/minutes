// Restores a backup made by scripts/backup.mjs into the configured database.
// Usage: npm run restore -- backups/<timestamp>            (dry run: shows what would happen)
//        npm run restore -- backups/<timestamp> --yes      (restores into EMPTY collections only)
//        npm run restore -- backups/<timestamp> --yes --replace   (REPLACES existing documents)
// Always try a restore on a separate test database (set DATABASE_NAME) before relying on a backup.
import { createReadStream, existsSync } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { setServers } from 'node:dns';
import path from 'node:path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { verifyBackup } from './lib/backup-verification.mjs';

dotenv.config({ path: '.env.local' });
dotenv.config();
const args = process.argv.slice(2);
const source = args.find((arg) => !arg.startsWith('--'));
const confirmed = args.includes('--yes');
const replace = args.includes('--replace');
const { MONGODB_URI, DATABASE_NAME, MONGODB_DNS_SERVERS } = process.env;
if (!source || !existsSync(path.join(source, 'manifest.json'))) {
  console.error('Give the backup folder, e.g. npm run restore -- backups/2026-12-05T10-00-00-000Z');
  process.exit(1);
}
if (!MONGODB_URI || !DATABASE_NAME) {
  console.error('Set MONGODB_URI and DATABASE_NAME (in .env.local or the environment).');
  process.exit(1);
}
if (MONGODB_DNS_SERVERS) setServers(MONGODB_DNS_SERVERS.split(',').map((value) => value.trim()));
// Check every archive before touching the destination. A damaged later file must not leave
// the database half restored after earlier collections were already written.
let manifest;
try {
  manifest = await verifyBackup(source);
} catch (error) {
  console.error(`Backup verification failed: ${error.message}`);
  process.exit(1);
}
const { EJSON } = mongoose.mongo.BSON;
await mongoose.connect(MONGODB_URI, { dbName: DATABASE_NAME, serverSelectionTimeoutMS: 10000 });
const db = mongoose.connection.db;
console.log(`Backup from ${manifest.createdAt} (database "${manifest.database}") → database "${DATABASE_NAME}"`);
if (!confirmed) console.log('Dry run. Add --yes to restore.\n');
try {
  for (const [name, expected] of Object.entries(manifest.collections)) {
    const existing = await db.collection(name).estimatedDocumentCount();
    if (existing && !replace) {
      console.log(`${name}: skipped (already has ${existing} documents; use --replace to overwrite)`);
      continue;
    }
    if (!confirmed) {
      console.log(`${name}: would restore ${expected} documents${existing ? ` (replacing ${existing})` : ''}`);
      continue;
    }
    if (existing) await db.collection(name).deleteMany({});
    const lines = createInterface({ input: createReadStream(path.join(source, `${name}.jsonl.gz`)).pipe(createGunzip()) });
    let batch = [];
    let count = 0;
    for await (const line of lines) {
      if (!line.trim()) continue;
      batch.push(EJSON.parse(line, { relaxed: false }));
      if (batch.length === 200) {
        await db.collection(name).insertMany(batch, { ordered: true });
        count += batch.length;
        batch = [];
      }
    }
    if (batch.length) {
      await db.collection(name).insertMany(batch, { ordered: true });
      count += batch.length;
    }
    console.log(`${name}: restored ${count} of ${expected}`);
  }
} finally {
  await mongoose.disconnect();
}
