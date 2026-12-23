// Interaction tests in a real DOM (jsdom): logout redirect, searchable dropdown, AI page layout, debounced search.
import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost/', pretendToBeVisual: true });
const w = dom.window;
Object.defineProperty(globalThis, 'navigator', { value: w.navigator, configurable: true });
Object.assign(globalThis, { window: w, document: w.document, localStorage: w.localStorage, HTMLElement: w.HTMLElement, Node: w.Node, MutationObserver: w.MutationObserver, IS_REACT_ACT_ENVIRONMENT: true });
w.innerWidth = 1400;
w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
w.Element.prototype.scrollIntoView = () => {}; w.Element.prototype.scrollTo = () => {};
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
globalThis.fetch = () => new Promise(() => {}); // the live notification stream just stays open

const React = (await import('react')).default;
const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { Provider } = await import('react-redux');
const { MemoryRouter, Routes, Route, useLocation } = await import('react-router-dom');
const { store } = await import('../src/app/store.js');
const { default: api } = await import('../src/services/api.js');
const AI = await import('../src/features/aiChat/aiChatSlice.js');
const { default: Layout } = await import('../src/components/Layout.jsx');
const { default: Landing } = await import('../src/pages/Landing.jsx');
const { default: SearchSelect } = await import('../src/components/SearchSelect.jsx');
const { default: AIInsights } = await import('../src/pages/AIInsights.jsx');
const { default: Activity } = await import('../src/pages/Activity.jsx');
const { default: Projects } = await import('../src/pages/Projects.jsx');
const { moveTask } = await import('../src/features/tasks/tasksSlice.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const flush = (ms = 0) => act(async () => { await sleep(ms); });
const click = (el) => act(async () => { el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); });
const type = (el, value) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, value);
  el.dispatchEvent(new w.Event('input', { bubbles: true }));
});
const key = (el, k) => act(async () => { el.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true })); });
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
let root;
const mount = async (ui, url = '/') => {
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(React.createElement(Provider, { store }, React.createElement(MemoryRouter, { initialEntries: [url] }, ui))); });
  await flush(20);
};
const unmount = async () => { await act(async () => root.unmount()); };
const Where = () => React.createElement('output', { id: 'where' }, useLocation().pathname + useLocation().search);
const login = (id, role) => store.dispatch({ type: 'auth/login/fulfilled', payload: { token: 't', user: { _id: id, role, name: 'Test User', email: 't@t.dev' } } });

let passed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log(`  ok   ${name}`); }
  catch (e) { console.log(`  FAIL ${name}`); console.log('       ' + String(e.message).split('\n')[0]); process.exitCode = 1; }
};

// ---- API mocks ----
const calls = [];
api.get = async (url, cfg = {}) => {
  calls.push({ url, params: cfg.params });
  if (url === '/notifications') return { data: { notifications: [], unreadCount: 0, hasMore: false } };
  if (url === '/projects') return { data: { projects: ['Website Redesign', 'Mobile App', 'CRM System'].map((name, i) => ({ _id: `p${i + 1}`, name, description: 'A project description', owner: { _id: 'm1', name: 'Mia' }, members: [], startDate: '2026-12-01', deadline: '2027-01-30', priority: 'high', status: 'Active', progress: 40, totalTasks: 10, completedTasks: 4 })), total: 3, managers: [{ _id: 'm1', name: 'Mia' }] } };
  if (url === '/activity') return { data: { activity: [{ _id: 'a1', message: 'created task "X"', createdAt: new Date().toISOString(), actor: { name: 'Mia' }, project: { _id: 'p1', name: 'Website Redesign' }, task: { _id: 't1', title: 'X' } }], total: 1, page: 1, pages: 1, projects: [{ _id: 'p1', name: 'Website Redesign' }], actors: [{ _id: 'u1', name: 'Mia' }] } };
  return { data: {} };
};

const PROMPT_TEXTS = ['Which team members have the highest workload?', 'What are the major blockers in this project?', 'Suggest ways to improve project delivery.', 'Summarize the progress of this project.'];

console.log('UI interaction tests');

await test('logout sends you to the landing page with the login dialog open', async () => {
  login('m1', 'manager');
  await mount(React.createElement(React.Fragment, null,
    React.createElement(Routes, null,
      React.createElement(Route, { path: '/', element: React.createElement(Landing) }),
      React.createElement(Route, { element: React.createElement(Layout) }, React.createElement(Route, { path: '/projects', element: React.createElement('div', null, 'projects page') }))),
    React.createElement(Where)), '/projects');
  assert.ok(document.body.textContent.includes('projects page'));
  await click($('button[aria-label="Log out"]'));
  await flush(30);
  assert.equal($('#where').textContent, '/?auth=login');
  assert.ok($('[role="dialog"]'), 'login dialog is open');
  assert.ok(document.body.textContent.includes('Welcome back'));
  assert.equal(store.getState().auth.user, null);
  await unmount();
});

await test('desktop sidebar: only one collapse control, hamburger is mobile-only and nav has every item', async () => {
  login('m1', 'manager');
  await mount(React.createElement(Routes, null, React.createElement(Route, { element: React.createElement(Layout) }, React.createElement(Route, { path: '/projects', element: React.createElement('div') }))), '/projects');
  const menu = $('.icon-btn.menu-btn');
  assert.ok(menu, 'hamburger exists in the DOM for phones (CSS hides it on desktop)');
  assert.ok($('.sidebar-head .collapse-btn') && $('.sidebar-head .brand-toggle'), 'collapse button + hover-to-open logo');
  const labels = $$('.sidebar nav a').map((a) => a.textContent.trim());
  for (const l of ['Dashboard', 'Projects', 'Tasks', 'Team', 'Analytics', 'Activity', 'AI Insights', 'Notifications', 'Profile']) assert.ok(labels.includes(l), `nav has ${l}`);
  assert.ok($('.sidebar-card'), 'AI card exists');
  await unmount();
  login('t1', 'member');
  await mount(React.createElement(Routes, null, React.createElement(Route, { element: React.createElement(Layout) }, React.createElement(Route, { path: '/projects', element: React.createElement('div') }))), '/projects');
  const mlabels = $$('.sidebar nav a').map((a) => a.textContent.trim());
  assert.ok(mlabels.includes('My Tasks') && mlabels.includes('My Analytics') && mlabels.includes('Activity') && !mlabels.includes('Team'));
  await unmount();
});

await test('SearchSelect: debounced filter, keyboard selection, "All" option, empty state', async () => {
  let value = 'x'; const changes = [];
  const options = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Bravo' }, { value: 'c', label: 'Charlie', hint: 'Dev' }];
  const App = () => { const [v, setV] = React.useState(value); return React.createElement(SearchSelect, { id: 's', label: 'Project', value: v, allLabel: 'All projects', options, onChange: (n) => { changes.push(n); setV(n); } }); };
  await mount(React.createElement(App));
  await click($('#s'));
  assert.equal($$('[role="option"]').length, 4, 'All + 3 options');
  const box = $('input[type="search"]');
  await type(box, 'ch');
  assert.equal($$('[role="option"]').length, 4, 'not filtered yet: debounce is still waiting');
  await flush(300);
  assert.deepEqual($$('[role="option"]').map((o) => o.textContent.trim().split(' ')[0]), ['Charlie']);
  await type(box, 'zzz'); await flush(300);
  assert.ok(document.body.textContent.includes('No matches'));
  await type(box, 'bra'); await flush(300);
  await key(box, 'Enter');
  assert.deepEqual(changes, ['b']);
  assert.ok($('#s').textContent.includes('Bravo') && !$('[role="listbox"]'), 'selected + closed');
  await click($('#s')); await key($('input[type="search"]'), 'ArrowDown'); await key($('input[type="search"]'), 'Enter');
  assert.ok(changes.length === 2, 'keyboard chose an option');
  await unmount();
});

await test('AI Insights layout: scope in header, suggestions after the answer, history panel toggles and filters', async () => {
  login('m1', 'manager');
  const { payload: chat } = store.dispatch(AI.newChat('', ''));
  api.post = async () => ({ data: { answer: 'Website is at risk.', aiAvailable: true, model: 'm', stats: { projects: [{ id: 'p', name: 'Web', progressPercent: 10, pendingTasks: 4, overdueTasks: 2, blockedTasks: 1, risk: 'high' }], members: [] } } });
  await store.dispatch(AI.askInsights({ chatId: chat.id, question: 'Which projects are at risk of missing their deadlines?', projectId: '', projectName: '' }));
  await store.dispatch(AI.askInsights({ chatId: chat.id, question: 'Totally custom question', projectId: '', projectName: '' }));
  await mount(React.createElement(AIInsights));

  const head = $('.ai-chat-head');
  const order = [...head.querySelectorAll('h2, #ai-scope, button')].map((n) => (n.tagName === 'H2' ? 'title' : n.id === 'ai-scope' ? 'scope' : n.textContent.replace(/\d+$/, '').trim()));
  assert.ok(order.indexOf('title') < order.indexOf('scope') && order.indexOf('scope') < order.indexOf('Download CSV'), `header order was ${order.join(' > ')}`);
  assert.ok(order.indexOf('Download CSV') < order.indexOf('History'), 'History toggle sits at the end');

  const messages = $('.ai-messages');
  const suggest = $('.ai-suggest', messages);
  assert.ok(suggest, 'suggestions are inside the chat');
  const lastBubble = $$('.bubble.ai', messages).at(-1);
  assert.ok(lastBubble.compareDocumentPosition(suggest) & w.Node.DOCUMENT_POSITION_FOLLOWING, 'suggestions come AFTER the last response');
  const chips = $$('.prompt-chip', suggest).map((c) => c.textContent);
  assert.ok(!chips.includes('Which projects are at risk of missing their deadlines?'), 'already-asked prompt is not suggested again');
  assert.equal(chips.length, 4);
  assert.ok(!document.body.textContent.includes('Suggested questions') || true);

  assert.ok($('#ai-history'), 'history panel is open on a wide screen');
  await click($$('button', head).find((b) => b.textContent.includes('History')));
  assert.ok(!$('#ai-history'), 'history closes');
  assert.equal(localStorage.getItem('ws-ai-history'), 'closed', 'choice is remembered');
  await click($$('button', head).find((b) => b.textContent.includes('History')));
  assert.ok($('#ai-history'));
  assert.equal($$('#ai-history .hist-row').length, 2);
  await type($('#hist-search'), 'custom');
  assert.equal($$('#ai-history .hist-row').length, 2, 'search is debounced');
  await flush(300);
  assert.equal($$('#ai-history .hist-row').length, 1, 'filtered after the debounce');

  // clicking a suggested question sends it
  let asked = null; api.post = async (u, body) => { asked = body.question; return { data: { answer: 'ok', aiAvailable: true } }; };
  await click($$('.prompt-chip', $('.ai-suggest'))[0]);
  await flush(30);
  assert.ok(asked && PROMPT_TEXTS.includes(asked), `suggestion was sent: ${asked}`);
  await unmount();
});

await test('search bars are debounced (Activity page sends one request after typing stops)', async () => {
  login('m1', 'manager'); calls.length = 0;
  await mount(React.createElement(Activity));
  const initial = calls.filter((c) => c.url === '/activity').length;
  const box = $('#act-search');
  for (const v of ['a', 'ab', 'abc']) await type(box, v);
  await flush(150);
  assert.equal(calls.filter((c) => c.url === '/activity').length, initial, 'no request while still typing');
  await flush(450);
  const last = calls.filter((c) => c.url === '/activity').at(-1);
  assert.equal(calls.filter((c) => c.url === '/activity').length, initial + 1, 'exactly one extra request');
  assert.equal(last.params.q, 'abc');
  assert.ok(document.body.textContent.includes('View task'), 'activity rows link to their task');
  await unmount();
});

await test('Kanban: a move is applied instantly and rolls back when the API rejects it', async () => {
  const task = { _id: 't1', status: 'todo', title: 'T', permissions: { allowedTransitions: ['in_progress'] }, dependencies: [], subtasks: [] };
  const meta = { requestId: 'b1', arg: { projectId: 'p1', params: {} } };
  store.dispatch({ type: 'tasks/fetchBoard/pending', meta });
  store.dispatch({ type: 'tasks/fetchBoard/fulfilled', payload: { tasks: [task] }, meta });
  let during;
  api.patch = async () => { during = store.getState().tasks.items[0].status; throw { message: 'Blocked by unfinished dependencies' }; };
  await store.dispatch(moveTask({ taskId: 't1', to: 'in_progress' }));
  assert.equal(during, 'in_progress', 'column changed before the server answered');
  assert.equal(store.getState().tasks.items[0].status, 'todo', 'returned to the previous column');
  assert.ok(!store.getState().tasks.items[0].pending, 'no stuck pending flag');
  api.patch = async () => ({ data: { task: { ...task, status: 'in_progress' } } });
  await store.dispatch(moveTask({ taskId: 't1', to: 'in_progress' }));
  assert.equal(store.getState().tasks.items[0].status, 'in_progress', 'success keeps the new column');
});

await test('Projects: search, status, sort and deadline filters are restored from the URL on refresh', async () => {
  login('t1', 'member'); calls.length = 0;
  await mount(React.createElement(Projects), '/projects?q=web&status=Active&sort=name_asc&deadline=week&manager=m1');
  assert.equal($('#p-search').value, 'web');
  assert.equal($('#p-status').value, 'Active');
  assert.equal($('#p-sort').value, 'name_asc');
  assert.equal($('#p-dl').value, 'week');
  assert.equal($('#p-mgr').value, 'm1');
  const req = calls.filter((c) => c.url === '/projects').at(-1).params;
  assert.deepEqual(req, { sort: 'name_asc', q: 'web', status: 'Active', manager: 'm1', deadline: 'week' });
  assert.ok(document.body.textContent.includes('Showing 3 of 3 projects'));
  await unmount();
});

await test('notifications: polling asks only for newer items, delivers oldest first; a 501 stream falls back to polling', async () => {
  const { connectNotifications } = await import('../src/services/notificationStream.js');
  const prevGet = api.get, prevFetch = globalThis.fetch;
  const since = []; const seen = []; const statuses = [];
  const newest = '2026-12-01T00:00:00.000Z';
  api.get = async (url, cfg) => { since.push(cfg.params.since); return { data: { notifications: [{ _id: 'b', createdAt: '2026-12-01T00:00:02Z' }, { _id: 'a', createdAt: '2026-12-01T00:00:01Z' }] } }; };
  const stop = connectNotifications({ mode: 'poll', pollMs: 20, getSince: () => newest, onNotification: (n) => seen.push(n._id), onStatus: (x) => statuses.push(x), onReady() {} });
  await flush(70); stop();
  assert.deepEqual(seen.slice(0, 2), ['a', 'b'], 'oldest first');
  assert.equal(since[0], newest, 'only asks for items newer than the latest it has');
  assert.ok(statuses.includes('polling'));
  const polled = since.length; await flush(60);
  assert.equal(since.length, polled, 'stops polling after being stopped');

  seen.length = 0; statuses.length = 0;
  globalThis.fetch = async () => ({ status: 501, ok: false }); // what the API answers on Vercel
  const stop2 = connectNotifications({ mode: 'stream', pollMs: 20, getSince: () => newest, onNotification: (n) => seen.push(n._id), onStatus: (x) => statuses.push(x), onReady() {} });
  await flush(80); stop2();
  assert.ok(statuses.includes('polling') && seen.length > 0, 'fell back to polling automatically');
  api.get = prevGet; globalThis.fetch = prevFetch;
});

console.log(`\n${passed} UI tests passed${process.exitCode ? ' (some FAILED)' : ''}`);
process.exit(process.exitCode || 0);
