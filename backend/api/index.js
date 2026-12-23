// Vercel serverless entry: every /api/* request is handled by the Express app.
import app from '../src/app.js';
import { connectOnce } from '../src/config/db.js';

export default async function handler(req, res) {
  try { await connectOnce(); } catch (err) { console.error('MongoDB connection failed:', err.message); } // the app answers 503 if still not connected
  return app(req, res);
}
