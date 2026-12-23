import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/error.js';
import crypto from 'node:crypto';
import { dbReady } from './config/db.js';
import { runReminders } from './services/reminders.js';
import { AppError } from './utils/AppError.js';

const app = express();
app.set('trust proxy', 1);
app.use(helmet());
const allowed = env.clientUrl.split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean)
  .map((o) => (o.includes('*') ? new RegExp(`^${o.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-z0-9-]+')}$`) : o));
app.use(cors({
  origin: (origin, cb) => cb(null, !origin || allowed.some((a) => (a instanceof RegExp ? a.test(origin) : a === origin))), // no Origin = curl / server-to-server
}));
app.use(express.json({ limit: '100kb' }));
if (!env.isProd) app.use(morgan('dev'));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 3000, standardHeaders: true, legacyHeaders: false, skip: (req) => req.path.startsWith('/notifications/stream') }));
app.get('/api/health', (_req, res) => res.json({ ok: true, db: dbReady(), ai: Boolean(env.groqKey) }));
app.use('/api', (_req, _res, next) => (dbReady() ? next() : next(new AppError(503, 'DB_UNAVAILABLE', 'The database is not connected yet. Check that MongoDB is running, then try again.'))));
// Vercel Cron calls this with "Authorization: Bearer $CRON_SECRET". Without a secret the endpoint is disabled.
app.get('/api/cron/reminders', async (req, res, next) => {
  try {
    const given = Buffer.from(req.headers.authorization || '');
    const expected = Buffer.from(`Bearer ${env.cronSecret}`);
    if (!env.cronSecret || given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
      return next(new AppError(env.cronSecret ? 401 : 503, env.cronSecret ? 'UNAUTHORIZED' : 'CRON_DISABLED', env.cronSecret ? 'Invalid cron secret.' : 'Set CRON_SECRET to enable this endpoint.'));
    }
    await runReminders();
    res.json({ ok: true });
  } catch (err) { next(err); }
});
app.use('/api', routes);
app.use(notFound);
app.use(errorHandler);

export default app;
