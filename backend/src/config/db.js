import mongoose from 'mongoose';
import { env } from './env.js';

export const dbReady = () => mongoose.connection.readyState === 1;

/**
 * Serverless (Vercel): connect lazily and reuse the connection across requests on the same warm instance.
 * A failed attempt is not cached, so the next request simply tries again.
 */
export function connectOnce() {
  if (dbReady()) return Promise.resolve();
  if (!globalThis.__worksyncDb) {
    mongoose.set('strictQuery', true);
    globalThis.__worksyncDb = mongoose
      .connect(env.mongoUri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 5 })
      .catch((err) => { globalThis.__worksyncDb = null; throw err; });
  }
  return globalThis.__worksyncDb;
}

/** Connects in the background and keeps retrying, so the API process never exits just because MongoDB is not up yet. */
export function connectWithRetry() {
  mongoose.set('strictQuery', true);
  const attempt = async () => {
    try {
      await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 5000 });
      console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
    } catch (err) {
      console.error(`MongoDB is not reachable (${err.message}). Retrying in 5s. Start MongoDB or check MONGODB_URI in backend/.env`);
      setTimeout(attempt, 5000);
    }
  };
  attempt();
}
