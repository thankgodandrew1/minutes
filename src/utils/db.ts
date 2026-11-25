import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { setServers } from 'node:dns';

dotenv.config();

const cache = globalThis as typeof globalThis & {
  minutesMongo?: Promise<typeof mongoose>;
};

export async function connectToDatabase(): Promise<typeof mongoose> {
  const { MONGODB_URI, DATABASE_NAME } = process.env;
  if (!MONGODB_URI || !DATABASE_NAME) {
    throw new Error('MongoDB URI or Database name is not defined in env var.');
  }

  try {
    if (!cache.minutesMongo) {
      if (process.env.MONGODB_DNS_SERVERS)
        setServers(
          process.env.MONGODB_DNS_SERVERS.split(',').map((server) =>
            server.trim()
          )
        );
      cache.minutesMongo = mongoose.connect(MONGODB_URI, {
        dbName: DATABASE_NAME,
        serverSelectionTimeoutMS: 8000,
      });
    }
    return await cache.minutesMongo;
  } catch (error) {
    cache.minutesMongo = undefined;
    throw new Error('Unable to connect to the database.');
  }
}
