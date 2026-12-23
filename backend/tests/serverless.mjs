// Boots the API the way Vercel does (the exported handler, cold start, lazily-cached DB connection).
//   MONGODB_URI=mongodb://127.0.0.1:27017/worksync_test npm run test:serverless
import http from 'node:http';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/worksync_test';
if (!/_test(\?|$)/.test(uri)) throw new Error('Refusing to run: MONGODB_URI must point at a database whose name ends with _test');
Object.assign(process.env, { MONGODB_URI: uri, VERCEL: '1', NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), CRON_SECRET: 'cron-secret-123', CLIENT_URL: 'https://web.vercel.app', GROQ_API_KEY: '' });

const { default: handler } = await import('../api/index.js');   // note: nothing has connected to MongoDB yet = cold start
assert.equal(mongoose.connection.readyState, 0, 'cold start: not connected yet');
const server = http.createServer((req, res) => handler(req, res)).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
let ok = 0;
const check = async (name, fn) => { try { await fn(); ok++; console.log(`  ok   ${name}`); } catch (e) { console.log(`  FAIL ${name}\n       ${e.message.split('\n')[0]}`); process.exitCode = 1; } };
const call = async (m, p, t, b, h = {}) => { const r = await fetch(base + p, { method: m, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}), ...h }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, h: r.headers, j: await r.json().catch(() => null) }; };

console.log('Serverless handler');
await check('first request connects lazily and /api/health reports the database', async () => {
  const r = await call('GET', '/api/health'); assert.equal(r.s, 200); assert.equal(r.j.db, true);
  assert.equal(mongoose.connection.readyState, 1);
});
await check('the connection is reused, not reopened, on later requests', async () => {
  const first = globalThis.__worksyncDb; await call('GET', '/api/health'); await call('GET', '/api/health');
  assert.equal(globalThis.__worksyncDb, first); assert.equal(mongoose.connections.length, 1);
});
await check('register + login + protected route work through the handler', async () => {
  await mongoose.connection.dropDatabase();
  const reg = await call('POST', '/api/auth/register', null, { name: 'Vera Vercel', email: 'v@t.dev', password: 'Password1', role: 'manager' }); assert.equal(reg.s, 201);
  const login = await call('POST', '/api/auth/login', null, { email: 'v@t.dev', password: 'Password1' }); assert.equal(login.s, 200);
  assert.equal((await call('GET', '/api/projects', login.j.token)).s, 200);
  assert.equal((await call('GET', '/api/projects')).s, 401);
});
await check('CORS: only the configured frontend origin is allowed', async () => {
  assert.equal((await call('GET', '/api/health', null, null, { Origin: 'https://web.vercel.app' })).h.get('access-control-allow-origin'), 'https://web.vercel.app');
  assert.equal((await call('GET', '/api/health', null, null, { Origin: 'https://evil.example.com' })).h.get('access-control-allow-origin'), null);
  const pre = await fetch(`${base}/api/projects`, { method: 'OPTIONS', headers: { Origin: 'https://web.vercel.app', 'Access-Control-Request-Method': 'DELETE', 'Access-Control-Request-Headers': 'authorization,content-type' } });
  assert.ok(pre.status < 300 && pre.headers.get('access-control-allow-headers')?.toLowerCase().includes('authorization'), 'preflight ok');
});
await check('live stream answers 501 on serverless so the app falls back to polling', async () => {
  const login = await call('POST', '/api/auth/login', null, { email: 'v@t.dev', password: 'Password1' });
  const r = await call('GET', '/api/notifications/stream', login.j.token); assert.equal(r.s, 501); assert.equal(r.j.error.code, 'STREAM_UNSUPPORTED');
});
await check('notifications list supports ?since= for polling', async () => {
  const login = await call('POST', '/api/auth/login', null, { email: 'v@t.dev', password: 'Password1' });
  const { Notification } = await import('../src/models/Notification.js'); const me = (await call('GET', '/api/auth/me', login.j.token)).j.user._id;
  await Notification.create([{ user: me, type: 'comment_added', message: 'old', link: '/', createdAt: new Date('2026-01-01') }, { user: me, type: 'comment_added', message: 'new', link: '/', createdAt: new Date('2026-06-01') }]);
  const all = await call('GET', '/api/notifications', login.j.token); assert.equal(all.j.notifications.length, 2);
  const newer = await call('GET', `/api/notifications?since=${encodeURIComponent('2026-03-01T00:00:00Z')}`, login.j.token); assert.deepEqual(newer.j.notifications.map((n) => n.message), ['new']);
});
await check('cron endpoint: rejects missing/wrong secret, accepts the right one', async () => {
  assert.equal((await call('GET', '/api/cron/reminders')).s, 401);
  assert.equal((await call('GET', '/api/cron/reminders', null, null, { Authorization: 'Bearer nope' })).s, 401);
  const r = await call('GET', '/api/cron/reminders', null, null, { Authorization: 'Bearer cron-secret-123' }); assert.equal(r.s, 200); assert.equal(r.j.ok, true);
});
await check('AI endpoints degrade without a key (core app unaffected)', async () => {
  const login = await call('POST', '/api/auth/login', null, { email: 'v@t.dev', password: 'Password1' });
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const proj = await call('POST', '/api/projects', login.j.token, { name: 'Demo project', description: 'A demo project for the check', startDate: day(1), deadline: day(20), priority: 'medium', members: [] }); assert.equal(proj.s, 201);
  const r = await call('POST', '/api/ai/insights', login.j.token, { question: 'Summarize' }); assert.equal(r.s, 200);
  assert.equal(r.j.aiAvailable, false, 'no GROQ key: falls back to the computed summary'); assert.ok(r.j.stats.projects.length === 1);
});

console.log(`\n${ok} serverless checks passed${process.exitCode ? ' (some FAILED)' : ''}`);
await mongoose.connection.dropDatabase(); await mongoose.disconnect(); server.close();
process.exit(process.exitCode || 0);
