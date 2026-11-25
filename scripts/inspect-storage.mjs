import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { setServers } from 'node:dns';
import { MINUTES_COLLECTIONS } from '../src/lib/minutes/storage.ts';
dotenv.config({ path: '.env.local' });
if (process.env.MONGODB_DNS_SERVERS)
  setServers(
    process.env.MONGODB_DNS_SERVERS.split(',').map((server) => server.trim())
  );
try {
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: process.env.DATABASE_NAME,
    serverSelectionTimeoutMS: 8000,
  });
  const db = mongoose.connection.db;
  const legacy = [
    'individuals',
    'organizations',
    'families',
    'entries',
    'quotes',
    'goals',
    'favorites',
  ];
  const existing = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray()).map(
      (item) => item.name
    )
  );
  for (const [category, names] of [
    ['Minutes', Object.values(MINUTES_COLLECTIONS)],
    ['Legacy (not migrated)', legacy],
  ]) {
    for (const name of names)
      console.log(
        `${category}: ${name} — ${existing.has(name) ? await db.collection(name).countDocuments({}) : 0} documents${existing.has(name) ? '' : ' (not created)'}`
      );
  }
  console.log(
    'Read-only inspection complete. No accounts, records, or ownership links were changed.'
  );
} catch (error) {
  console.error(
    `Storage inspection failed (${error.name}). Check the private database configuration.`
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
