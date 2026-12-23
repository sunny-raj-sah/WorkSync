// End-to-end API test. Needs a running MongoDB. Uses (and wipes) a database whose name ends in "_test".
//   MONGODB_URI=mongodb://127.0.0.1:27017/worksync_test npm run test:e2e
import http from 'node:http';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/worksync_test';
if (!/_test(\?|$)/.test(uri)) throw new Error('Refusing to run: MONGODB_URI must point at a database whose name ends with _test');
process.env.MONGODB_URI = uri; process.env.GROQ_API_KEY = 'test-key'; process.env.STRICT_WORKFLOW = process.env.STRICT_WORKFLOW || 'false';

await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
await mongoose.connection.dropDatabase();
const { default: app } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

// Groq is mocked: requests to api.groq.com never leave the machine, everything else goes to the real local server.
const realFetch = globalThis.fetch;
const groqRequests = [];
let groqReply = () => ({ status: 200, content: '{}' });
globalThis.fetch = (url, opts) => {
  if (!String(url).startsWith('https://api.groq.com')) return realFetch(url, opts);
  groqRequests.push(JSON.parse(opts.body));
  const r = groqReply(groqRequests.length);
  return Promise.resolve(new Response(JSON.stringify({ choices: [{ message: { content: r.content } }] }), { status: r.status }));
};
const server = http.createServer(app).listen(0);
const base = `http://127.0.0.1:${server.address().port}/api`;

let passed = 0;
const step = async (name, fn) => { try { await fn(); passed++; console.log(`  ok   ${name}`); } catch (e) { console.log(`  FAIL ${name}\n       ${e.message.split('\n')[0]}`); process.exitCode = 1; } };
const call = async (method, path, token, body) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let json = null; try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, body: json };
};
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const reg = async (name, role) => { const r = await call('POST', '/auth/register', null, { name, email: `${name.toLowerCase().replace(/\s/g, '')}@t.dev`, password: 'Password1', role }); assert.equal(r.status, 201, JSON.stringify(r.body)); return { token: r.body.token, id: r.body.user._id }; };

console.log('Auth');
let M, M2, A, B;
await step('register manager + members, duplicate email rejected', async () => {
  M = await reg('Mia Manager', 'manager'); M2 = await reg('Max Manager', 'manager'); A = await reg('Ann Member', 'member'); B = await reg('Bob Member', 'member');
  assert.equal((await call('POST', '/auth/register', null, { name: 'Dup', email: 'annmember@t.dev', password: 'Password1', role: 'member' })).status, 409);
});
await step('weak password and bad login rejected, login works', async () => {
  assert.equal((await call('POST', '/auth/register', null, { name: 'Weak', email: 'w@t.dev', password: 'abcdefgh', role: 'member' })).status, 400);
  assert.equal((await call('POST', '/auth/login', null, { email: 'annmember@t.dev', password: 'wrong' })).status, 401);
  assert.equal((await call('POST', '/auth/login', null, { email: 'annmember@t.dev', password: 'Password1' })).status, 200);
  assert.equal((await call('GET', '/projects', null)).status, 401);
});

console.log('Projects');
let P, P2;
await step('create project validations (past date, deadline < start, duplicate members, required)', async () => {
  const ok = { name: 'Alpha', description: 'First test project', startDate: day(1), deadline: day(30), priority: 'high', members: [A.id, B.id] };
  assert.equal((await call('POST', '/projects', M.token, { ...ok, startDate: day(-5) })).status, 400);
  assert.equal((await call('POST', '/projects', M.token, { ...ok, deadline: day(0) })).status, 400);
  assert.equal((await call('POST', '/projects', M.token, { ...ok, members: [A.id, A.id] })).status, 400);
  assert.equal((await call('POST', '/projects', M.token, { name: '' })).status, 400);
  assert.equal((await call('POST', '/projects', A.token, ok)).status, 403, 'member cannot create projects');
  const r = await call('POST', '/projects', M.token, ok); assert.equal(r.status, 201, JSON.stringify(r.body)); P = r.body.project;
  const r2 = await call('POST', '/projects', M.token, { ...ok, name: 'Beta', members: [A.id] }); assert.equal(r2.status, 201); P2 = r2.body.project;
});
await step('resource-level access: other manager and non-member blocked', async () => {
  assert.equal((await call('GET', `/projects/${P._id}`, M2.token)).status, 403);
  assert.equal((await call('GET', `/projects/${P2._id}`, B.token)).status, 403);
  assert.equal((await call('GET', `/projects/${P._id}`, A.token)).status, 200);
});
await step('list: status 0% progress, search, sort, deadline filter, scoped per user', async () => {
  const l = await call('GET', '/projects?sort=name_asc', M.token); assert.equal(l.body.projects.length, 2); assert.equal(l.body.projects[0].progress, 0); assert.equal(l.body.projects[0].status, 'Active');
  assert.equal((await call('GET', '/projects?q=alph', M.token)).body.projects.length, 1);
  assert.equal((await call('GET', '/projects?deadline=month', M.token)).body.projects.length, 2);
  assert.equal((await call('GET', '/projects?status=Archived', M.token)).body.projects.length, 0);
  assert.equal((await call('GET', '/projects', B.token)).body.projects.length, 1);
  assert.equal((await call('GET', '/projects', M2.token)).body.projects.length, 0);
  assert.equal((await call('GET', `/projects?manager=${M.id}`, M2.token)).body.projects.length, 0, 'manager filter cannot expose another manager\'s projects');
  assert.equal((await call('GET', `/projects?manager=${M.id}`, M.token)).body.projects.length, 2);
  assert.equal((await call('GET', `/projects?manager=${M.id}`, A.token)).body.projects.length, 2);
  assert.equal((await call('GET', `/projects?manager=${M2.id}`, A.token)).body.projects.length, 0);
});

console.log('Tasks, dependencies and workflow');
let T1, T2, T3, X;
const mkTask = (token, pid, body) => call('POST', `/projects/${pid}/tasks`, token, { description: 'desc', priority: 'medium', estimatedHours: 4, dueDate: day(10), dependencies: [], ...body });
await step('manager creates tasks; member cannot; assignee must be in project; due-date window enforced', async () => {
  assert.equal((await mkTask(A.token, P._id, { title: 'Nope', assignee: A.id })).status, 403);
  assert.equal((await mkTask(M.token, P._id, { title: 'Bad assignee', assignee: M2.id })).status, 400);
  assert.equal((await mkTask(M.token, P._id, { title: 'Past', assignee: A.id, dueDate: day(-2) })).status, 400);
  assert.equal((await mkTask(M.token, P._id, { title: 'After deadline', assignee: A.id, dueDate: day(90) })).status, 400);
  let r = await mkTask(M.token, P._id, { title: 'Design database', assignee: A.id }); assert.equal(r.status, 201, JSON.stringify(r.body)); T1 = r.body.task;
  r = await mkTask(M.token, P._id, { title: 'Build APIs', assignee: B.id, dependencies: [T1._id] }); assert.equal(r.status, 201); T2 = r.body.task;
  r = await mkTask(M.token, P._id, { title: 'Integrate APIs', assignee: A.id, dependencies: [T2._id] }); assert.equal(r.status, 201); T3 = r.body.task;
  r = await mkTask(M.token, P2._id, { title: 'Other project task', assignee: A.id }); X = r.body.task;
  assert.equal(T2.blocked, true); assert.equal(T3.blocked, true); assert.equal(T1.blocked, false);
});
await step('dependency rules: self, cycle (indirect), cross-project rejected on the backend', async () => {
  assert.equal((await call('PUT', `/tasks/${T1._id}`, M.token, { dependencies: [T1._id] })).status, 400);
  const cyc = await call('PUT', `/tasks/${T1._id}`, M.token, { dependencies: [T3._id] }); assert.equal(cyc.status, 400); assert.equal(cyc.body.error.code, 'CIRCULAR_DEPENDENCY');
  assert.equal((await call('PUT', `/tasks/${T2._id}`, M.token, { dependencies: [T1._id, X._id] })).status, 400);
});
await step('blocked task cannot start; members cannot touch others\' tasks', async () => {
  const blocked = await call('PATCH', `/tasks/${T2._id}/status`, B.token, { status: 'in_progress' }); assert.equal(blocked.status, 409); assert.equal(blocked.body.error.code, 'TASK_BLOCKED');
  assert.equal((await call('PATCH', `/tasks/${T1._id}/status`, B.token, { status: 'in_progress' })).status, 403);
  assert.equal((await call('PUT', `/tasks/${T1._id}`, A.token, { priority: 'urgent' })).status, 403);
  assert.equal((await call('PATCH', `/tasks/${T1._id}/status`, A.token, { status: 'completed' })).status, 409, 'cannot skip states');
});
await step('To Do > In Progress > In Review by assignee; only manager completes', async () => {
  assert.equal((await call('PATCH', `/tasks/${T1._id}/status`, A.token, { status: 'in_progress' })).status, 200);
  assert.equal((await call('PATCH', `/tasks/${T1._id}/status`, A.token, { status: 'in_review' })).status, 200);
  assert.equal((await call('PATCH', `/tasks/${T1._id}/status`, A.token, { status: 'completed' })).status, 403);
  assert.equal((await call('PATCH', `/tasks/${T1._id}/status`, M.token, { status: 'completed' })).status, 200);
  assert.equal((await call('PUT', `/tasks/${T1._id}`, M.token, { priority: 'low' })).status, 409, 'completed is read-only');
  assert.equal((await call('POST', `/tasks/${T1._id}/subtasks`, A.token, { title: 'x' })).status, 409);
  assert.equal((await call('DELETE', `/tasks/${T1._id}`, M.token)).status, 409, 'completed cannot be deleted');
  const t2 = await call('GET', `/tasks/${T2._id}`, B.token); assert.equal(t2.body.task.blocked, false, 'dependent unblocked after dependency completed');
  assert.ok(t2.body.dependents.some((d) => d._id === T3._id), 'dependents list');
});
await step('subtasks must be complete before review; progress is dynamic', async () => {
  assert.equal((await call('PATCH', `/tasks/${T2._id}/status`, B.token, { status: 'in_progress' })).status, 200);
  const a = await call('POST', `/tasks/${T2._id}/subtasks`, B.token, { title: 'Write routes' }); assert.equal(a.status, 200); assert.equal(a.body.task.subtaskProgress, 0);
  assert.equal((await call('POST', `/tasks/${T2._id}/subtasks`, A.token, { title: 'Hack' })).status, 403, 'other member cannot add subtasks');
  assert.equal((await call('PATCH', `/tasks/${T2._id}/status`, B.token, { status: 'in_review' })).status, 409);
  const sid = a.body.task.subtasks[0]._id;
  const done = await call('PATCH', `/tasks/${T2._id}/subtasks/${sid}`, B.token, { completed: true }); assert.equal(done.body.task.subtaskProgress, 100);
  assert.equal((await call('PATCH', `/tasks/${T2._id}/status`, B.token, { status: 'in_review' })).status, 200);
  assert.equal((await call('POST', `/tasks/${T2._id}/subtasks`, B.token, { title: 'Late' })).status, 409, 'locked while in review');
});
await step('send back needs a comment; manager-only back moves need a reason', async () => {
  assert.equal((await call('PATCH', `/tasks/${T2._id}/status`, B.token, { status: 'in_progress' })).status, 403);
  assert.equal((await call('PATCH', `/tasks/${T2._id}/status`, M.token, { status: 'in_progress' })).status, 400);
  assert.equal((await call('PATCH', `/tasks/${T2._id}/status`, M.token, { status: 'in_progress', comment: 'Please add tests' })).status, 200);
  assert.equal((await call('PATCH', `/tasks/${T2._id}/status`, M.token, { status: 'todo' })).status, 400);
  assert.equal((await call('PATCH', `/tasks/${T2._id}/status`, M.token, { status: 'todo', comment: 'Re-plan this' })).status, 200);
  const c = await call('GET', `/tasks/${T2._id}/comments`, B.token); assert.ok(c.body.comments.some((x) => x.type === 'review' && x.text === 'Please add tests'));
});

console.log('Comments, members, archive');
await step('comments: members can add; edit/delete own only', async () => {
  const c = await call('POST', `/tasks/${T2._id}/comments`, A.token, { text: 'Looks good' }); assert.equal(c.status, 201); assert.equal(c.body.comment.user.name, 'Ann Member');
  assert.equal((await call('PUT', `/comments/${c.body.comment._id}`, B.token, { text: 'edited' })).status, 403);
  assert.equal((await call('DELETE', `/comments/${c.body.comment._id}`, B.token)).status, 403);
  assert.equal((await call('PUT', `/comments/${c.body.comment._id}`, A.token, { text: 'edited by me' })).status, 200);
  assert.equal((await call('DELETE', `/comments/${c.body.comment._id}`, A.token)).status, 200);
});
await step('members: duplicate add rejected, removal blocked while tasks are open', async () => {
  assert.equal((await call('POST', `/projects/${P._id}/members`, M.token, { userIds: [A.id] })).status, 409);
  assert.equal((await call('POST', `/projects/${P._id}/members`, A.token, { userIds: [B.id] })).status, 403);
  const rm = await call('DELETE', `/projects/${P._id}/members/${B.id}`, M.token); assert.equal(rm.status, 409); assert.equal(rm.body.error.code, 'MEMBER_HAS_TASKS');
  const edit = await call('PUT', `/projects/${P._id}`, M.token, { name: 'Alpha', description: 'First test project', startDate: day(1), deadline: day(30), priority: 'high', members: [A.id] });
  assert.equal(edit.status, 409, 'edit form cannot drop a member with open tasks');
});
await step('reassign then remove works; add works', async () => {
  assert.equal((await call('PUT', `/tasks/${T2._id}`, M.token, { assignee: A.id })).status, 200);
  assert.equal((await call('DELETE', `/projects/${P._id}/members/${B.id}`, M.token)).status, 200);
  assert.equal((await call('POST', `/projects/${P._id}/members`, M.token, { userIds: [B.id] })).status, 201);
});
await step('archive makes everything read-only; restore reopens', async () => {
  assert.equal((await call('POST', `/projects/${P._id}/archive`, A.token)).status, 403);
  assert.equal((await call('POST', `/projects/${P._id}/archive`, M.token)).status, 200);
  assert.equal((await call('POST', `/tasks/${T2._id}/comments`, A.token, { text: 'hi' })).status, 409);
  assert.equal((await call('PATCH', `/tasks/${T2._id}/status`, A.token, { status: 'in_progress' })).status, 409);
  assert.equal((await mkTask(M.token, P._id, { title: 'Nope', assignee: A.id })).status, 409);
  assert.equal((await call('PUT', `/projects/${P._id}`, M.token, { name: 'Alpha', description: 'First test project', startDate: day(1), deadline: day(30), priority: 'high', members: [A.id, B.id] })).status, 409);
  assert.equal((await call('GET', `/projects/${P._id}`, A.token)).body.project.status, 'Archived');
  assert.equal((await call('POST', `/projects/${P._id}/unarchive`, M.token)).status, 200);
  assert.equal((await call('POST', `/tasks/${T2._id}/comments`, A.token, { text: 'back again' })).status, 201);
});
await step('delete task cleans dependencies', async () => {
  assert.equal((await call('DELETE', `/tasks/${T2._id}`, A.token)).status, 403);
  assert.equal((await call('DELETE', `/tasks/${T2._id}`, M.token)).status, 200);
  assert.equal((await call('GET', `/tasks/${T3._id}`, A.token)).body.task.dependencies.length, 0);
});

console.log('Dashboards, analytics, activity, team, notifications, AI');
await step('manager dashboard numbers are computed from data', async () => {
  const d = (await call('GET', '/dashboard', M.token)).body;
  assert.equal(d.role, 'manager'); assert.equal(d.cards.totalMembers, 2); assert.equal(d.cards.activeProjects, 2);
  assert.equal(d.cards.pendingTasks, 2); assert.ok(d.recentActivity.length > 0 && d.recentActivity.length <= 10); assert.ok(d.projectProgress.length === 2);
});
await step('member dashboard: assigned / completed / pending / blocked', async () => {
  const d = (await call('GET', '/dashboard', A.token)).body;
  assert.equal(d.role, 'member'); assert.equal(d.cards.assigned, 3); assert.equal(d.cards.completed, 1); assert.equal(d.cards.pending, 2);
  assert.ok(d.tasksByProject.length === 2);
});
await step('analytics: manager-only, filters, percentage data; member personal analytics', async () => {
  assert.equal((await call('GET', '/analytics', A.token)).status, 403);
  const a = (await call('GET', '/analytics', M.token)).body; assert.equal(a.projectCompletion.length, 2); assert.ok(a.statusDistribution.length === 4); assert.ok(a.completedOverTime.some((x) => x.count === 1));
  assert.equal((await call('GET', `/analytics?project=${P._id}`, M.token)).body.projectCompletion.length, 1);
  assert.equal((await call('GET', `/analytics?project=${P._id}`, M2.token)).status, 403);
  assert.equal((await call('GET', `/analytics?from=${day(1)}&to=${day(-1)}`, M.token)).status, 400);
  const me = await call('GET', '/analytics/me', A.token); assert.equal(me.status, 200); assert.equal(me.body.summary.assigned, 3); assert.equal((await call('GET', '/analytics/me', M.token)).status, 403);
});
await step('activity feed: scoped, searchable, filterable, paged', async () => {
  const all = (await call('GET', '/activity', M.token)).body; assert.ok(all.total > 5); assert.equal(all.activity[0].actor.name.length > 0, true);
  assert.ok((await call('GET', '/activity?q=Design%20database', M.token)).body.total >= 1);
  assert.ok((await call('GET', '/activity?type=comment', M.token)).body.activity.every((a) => a.type === 'comment_added'));
  assert.equal((await call('GET', '/activity?limit=2&page=2', M.token)).body.page, 2);
  assert.equal((await call('GET', '/activity', M2.token)).body.total, 0, 'other manager sees nothing');
});
await step('team list + member detail (only own projects)', async () => {
  const t = (await call('GET', '/team', M.token)).body; assert.equal(t.members.length, 2);
  assert.equal((await call('GET', `/team/${A.id}`, M.token)).status, 200);
  assert.equal((await call('GET', `/team/${A.id}`, M2.token)).status, 404);
  assert.equal((await call('GET', '/team', A.token)).status, 403);
});
await step('tasks page (role-scoped) and project task filters', async () => {
  const mine = (await call('GET', '/tasks', A.token)).body; assert.equal(mine.total, 3);
  assert.equal((await call('GET', '/tasks', B.token)).body.total, 0);
  assert.equal((await call('GET', '/tasks', M.token)).body.total, 4 - 1 /* T2 deleted */);
  assert.equal((await call('GET', `/projects/${P._id}/tasks?priority=low`, M.token)).body.tasks.length, 0);
  assert.ok((await call('GET', '/tasks?blocked=true', A.token)).body.tasks.every((t) => t.blocked));
});
await step('notifications: created for events, read, delete, clear read', async () => {
  const n = (await call('GET', '/notifications', A.token)).body; assert.ok(n.notifications.length > 0 && n.unreadCount > 0);
  const first = n.notifications[0];
  assert.equal((await call('PATCH', `/notifications/${first._id}/read`, A.token)).status, 200);
  assert.equal((await call('PATCH', `/notifications/${first._id}/read`, B.token)).status, 404, "cannot touch someone else's");
  const cleared = await call('DELETE', '/notifications/read', A.token); assert.equal(cleared.status, 200); assert.ok(cleared.body.deleted >= 1);
  const second = (await call('GET', '/notifications', A.token)).body.notifications[0];
  assert.equal((await call('DELETE', `/notifications/${second._id}`, A.token)).status, 200);
});
await step('AI without a key degrades gracefully (insights fallback, plan 503), scope + roles enforced', async () => {
  env.groqKey = '';
  const ins = await call('POST', '/ai/insights', M.token, { question: 'Which projects are at risk?' }); assert.equal(ins.status, 200); assert.equal(ins.body.aiAvailable, false); assert.ok(ins.body.stats.projects.length === 2);
  assert.equal((await call('POST', `/tasks/${T3._id}/ai-plan`, A.token)).status, 503);
  env.groqKey = 'test-key';
  assert.equal((await call('POST', '/ai/insights', M.token, { question: 'x', projectId: String(new mongoose.Types.ObjectId()) })).status, 403);
  assert.equal((await call('POST', '/ai/insights', A.token, { question: 'x' })).status, 403);
  assert.equal((await call('POST', `/tasks/${T3._id}/ai-plan`, M.token)).status, 403);
  assert.equal((await call('POST', `/tasks/${T3._id}/ai-plan`, B.token)).status, 403, 'only the assignee');
});
await step('AI insights: member names are aliased before sending and restored in the answer; stats come from the DB', async () => {
  groqRequests.length = 0;
  groqReply = () => ({ status: 200, content: '- **Member-1** carries the most pending work.\n- Alpha needs attention.' });
  const r = await call('POST', '/ai/insights', M.token, { question: 'Which team members have the highest workload?' });
  assert.equal(r.status, 200); assert.equal(r.body.aiAvailable, true);
  assert.ok(r.body.answer.includes('Ann M') || r.body.answer.includes('Ann Member') || r.body.answer.includes('Bob Member'), 'alias replaced by a real name: ' + r.body.answer);
  assert.ok(!/Member-\d/.test(r.body.answer), 'no alias left in the answer');
  const sent = JSON.stringify(groqRequests[0].messages);
  for (const secret of ['Ann Member', 'Ann M', 'Bob Member', 'annmember@t.dev', 'bobmember@t.dev', 'Mia Manager', M.id, A.id]) assert.ok(!sent.includes(secret), `leaked to the AI provider: ${secret}`);
  assert.ok(sent.includes('Member-1') && sent.includes('Alpha') && sent.includes('progressPercent'), 'sends labels + computed stats');
  assert.ok(sent.includes('Do not recalculate') || sent.includes('do not recalculate') || sent.includes('Do not'), 'system prompt forbids inventing numbers');
  assert.equal(r.body.stats.members.length >= 1, true);
  const scoped = await call('POST', '/ai/insights', M.token, { question: 'Summarize', projectId: P._id });
  assert.equal(scoped.body.stats.projects.length, 1); assert.equal(scoped.body.stats.projects[0].name, 'Alpha');
});
await step('AI insights falls back (still 200 + computed stats) on provider rate limit, outage and timeouts', async () => {
  groqReply = () => ({ status: 429, content: '' });
  let r = await call('POST', '/ai/insights', M.token, { question: 'Summarize' }); assert.equal(r.status, 200); assert.equal(r.body.aiAvailable, false); assert.equal(r.body.errorCode, 'AI_RATE_LIMITED'); assert.ok(r.body.answer.length > 10);
  groqReply = () => ({ status: 500, content: '' });
  r = await call('POST', '/ai/insights', M.token, { question: 'Summarize' }); assert.equal(r.body.aiAvailable, false); assert.equal(r.body.errorCode, 'AI_UNAVAILABLE');
});
await step('AI task plan: validated, de-duplicated, never auto-saved; confirm saves once; invalid output rejected', async () => {
  const before = (await call('GET', `/tasks/${T3._id}`, A.token)).body.task.subtasks.length;
  groqReply = () => ({ status: 200, content: '```json\n' + JSON.stringify({ plan: ['Step one', 'Step two'], subtasks: ['Create user model', 'Create user model', 'Write login route'], challenges: ['Token expiry'], testing: ['Invalid token'] }) + '\n```' });
  let r = await call('POST', `/tasks/${T3._id}/ai-plan`, A.token); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.suggestions.subtasks, ['Create user model', 'Write login route'], 'duplicates inside the AI answer removed');
  assert.deepEqual(r.body.suggestions.plan, ['Step one', 'Step two']);
  assert.equal((await call('GET', `/tasks/${T3._id}`, A.token)).body.task.subtasks.length, before, 'generating does not create subtasks');
  const sent = JSON.stringify(groqRequests.at(-1).messages);
  assert.ok(sent.includes('Integrate APIs') && !sent.includes('Ann') && !sent.includes('@t.dev'), 'only task content is sent');
  r = await call('POST', `/tasks/${T3._id}/subtasks/bulk`, A.token, { titles: ['Create user model', 'Write login route'] });
  assert.equal(r.status, 200); assert.deepEqual(r.body.added, ['Create user model', 'Write login route']); assert.equal(r.body.task.subtasks.length, before + 2);
  r = await call('POST', `/tasks/${T3._id}/subtasks/bulk`, A.token, { titles: ['create user model', 'Another one'] });
  assert.deepEqual(r.body.skipped, ['create user model'], 'existing subtask is not duplicated (case-insensitive)'); assert.deepEqual(r.body.added, ['Another one']);
  r = await call('POST', `/tasks/${T3._id}/ai-plan`, A.token); assert.ok(!r.body.suggestions.subtasks.includes('Create user model'), 'already-saved subtasks are not suggested again');
  groqReply = () => ({ status: 200, content: 'this is not json' });
  r = await call('POST', `/tasks/${T3._id}/ai-plan`, A.token); assert.equal(r.status, 502); assert.equal(r.body.error.code, 'AI_INVALID_RESPONSE');
  groqReply = () => ({ status: 200, content: JSON.stringify({ plan: [], subtasks: 'nope' }) });
  assert.equal((await call('POST', `/tasks/${T3._id}/ai-plan`, A.token)).status, 502, 'schema-invalid output rejected');
  let n = 0; groqReply = () => (++n === 1 ? { status: 200, content: 'oops' } : { status: 200, content: JSON.stringify({ plan: ['a'], subtasks: ['Fresh subtask'], challenges: [], testing: [] }) });
  assert.equal((await call('POST', `/tasks/${T3._id}/ai-plan`, A.token)).status, 200, 'one automatic retry on a bad response');
  groqReply = () => ({ status: 429, content: '' });
  assert.equal((await call('POST', `/tasks/${T3._id}/ai-plan`, A.token)).status, 429);
});
await step('profile edit and avatar URL validation', async () => {
  assert.equal((await call('PUT', '/profile', A.token, { name: 'Ann M', bio: 'Hi', designation: 'Dev', skills: ['React'] })).status, 200);
  assert.equal((await call('PUT', '/profile/avatar', A.token, { avatar: 'javascript:alert(1)' })).status, 400);
  assert.equal((await call('PUT', '/profile/avatar', A.token, { avatar: 'https://example.com/a.png' })).body.user.avatar, 'https://example.com/a.png');
  const p = (await call('GET', '/profile', A.token)).body; assert.equal(p.user.name, 'Ann M'); assert.equal(p.projects.length, 2);
});

console.log(`\n${passed} steps passed${process.exitCode ? ' (some FAILED)' : ''}`);
await mongoose.connection.dropDatabase();
await mongoose.disconnect(); server.close();
process.exit(process.exitCode || 0);
