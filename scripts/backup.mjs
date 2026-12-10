// Backs up every collection in the Minutes database (records, workspaces, accounts, files) to
// backups/<timestamp>/ as gzipped extended JSON, one document per line, plus a manifest.
// Usage: npm run backup            (reads MONGODB_URI and DATABASE_NAME from .env.local or the environment)
// The output contains personal data and password hashes: keep it private and never commit it.
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs';
import { createGzip } from 'node:zlib';
import { setServers } from 'node:dns';
import path from 'node:path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { sha256File } from './lib/backup-verification.mjs';

dotenv.config({ path: '.env.local' });
dotenv.config();
const { MONGODB_URI, DATABASE_NAME, MONGODB_DNS_SERVERS } = process.env;
if (!MONGODB_URI || !DATABASE_NAME) {
  console.error('Set MONGODB_URI and DATABASE_NAME (in .env.local or the environment).');
  process.exit(1);
}
if (MONGODB_DNS_SERVERS) setServers(MONGODB_DNS_SERVERS.split(',').map((value) => value.trim()));
const { EJSON } = mongoose.mongo.BSON;
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = path.resolve(process.argv[2] || path.join('backups', stamp));
mkdirSync(target, { recursive: true });

await mongoose.connect(MONGODB_URI, { dbName: DATABASE_NAME, serverSelectionTimeoutMS: 10000 });
const db = mongoose.connection.db;
const manifest = { createdAt: new Date().toISOString(), database: DATABASE_NAME, format: 'minutes-backup-v1', collections: {}, sha256: {} };
try {
  const collections = (await db.listCollections({}, { nameOnly: true }).toArray())
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith('system.'))
    .sort();
  for (const name of collections) {
    const file = path.join(target, `${name}.jsonl.gz`);
    const gzip = createGzip();
    const out = createWriteStream(file);
    const done = new Promise((resolve, reject) => {
      out.on('finish', resolve);
      out.on('error', reject);
    });
    gzip.pipe(out);
    let count = 0;
    for await (const document of db.collection(name).find({}, { batchSize: 200 })) {
      // Canonical extended JSON keeps dates, ObjectIds and binary file chunks exact.
      if (!gzip.write(`${EJSON.stringify(document, { relaxed: false })}\n`)) await new Promise((resolve) => gzip.once('drain', resolve));
      count++;
    }
    gzip.end();
    await done;
    manifest.collections[name] = count;
    manifest.sha256[name] = await sha256File(file);
    console.log(`${name}: ${count}`);
  }
  writeFileSync(path.join(target, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`\nBackup written to ${target}`);
} finally {
  await mongoose.disconnect();
}
