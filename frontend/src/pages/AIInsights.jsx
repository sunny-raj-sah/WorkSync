import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Sparkles, Send, ShieldCheck, Plus, Trash2, Download, MessageSquare, HardDrive, ChevronDown, ChevronRight, History as HistoryIcon, X, Search } from 'lucide-react';
import api from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { askInsights, newChat, setActiveChat, setChatScope, deleteExchanges, deleteChats } from '../features/aiChat/aiChatSlice.js';
import { toastOk } from '../features/ui/uiSlice.js';
import { chatsToRows, downloadCsv, slug, todayStamp } from '../utils/csv.js';
import { groupExchanges, exchangeText } from '../utils/exchanges.js';
import { PageHeader, Spinner, SimpleMarkdown } from '../components/ui.jsx';
import SearchSelect from '../components/SearchSelect.jsx';
import { useDebounce } from '../hooks/useDebounce.js';
import { ConfirmDialog } from '../components/Modal.jsx';
import { timeAgo, formatDateTime } from '../utils/format.js';

const PROMPTS = [
  'Which projects are at risk of missing their deadlines?', 'Which team members have the highest workload?', 'What are the major blockers in this project?',
  'Suggest ways to improve project delivery.', 'Summarize the progress of this project.',
];
const RISK_BADGE = { high: 'b-danger', medium: 'b-warn', low: 'b-success', none: '' };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function Stats({ stats }) {
  if (!stats?.projects?.length) return null;
  return (
    <details className="card" style={{ marginTop: 10, padding: 12, background: 'var(--surface)' }}>
      <summary className="small bold" style={{ cursor: 'pointer' }}>Data used for this answer <span className="muted" style={{ fontWeight: 400 }}>(calculated by WorkSync, not the AI)</span></summary>
      <div className="table-wrap" style={{ marginTop: 10 }}>
        <table><thead><tr><th>Project</th><th>Progress</th><th>Pending</th><th>Overdue</th><th>Blocked</th><th>Risk</th></tr></thead>
          <tbody>{stats.projects.map((p, i) => (<tr key={p.id || i}><td>{p.name}</td><td>{p.progressPercent}%</td><td>{p.pendingTasks}</td><td>{p.overdueTasks}</td><td>{p.blockedTasks}</td><td><span className={`badge ${RISK_BADGE[p.risk]}`}>{p.risk}</span></td></tr>))}</tbody></table>
      </div>
      {stats.members?.length > 0 && <div className="table-wrap" style={{ marginTop: 10 }}>
        <table><thead><tr><th>Member</th><th>Pending tasks</th><th>Overdue</th><th>Pending hours</th></tr></thead>
          <tbody>{stats.members.map((m, i) => (<tr key={m.label || i}><td>{m.name}</td><td>{m.pendingTasks}</td><td>{m.overdueTasks}</td><td>{m.pendingEstimatedHours}</td></tr>))}</tbody></table></div>}
    </details>
  );
}

/** Tri-state checkbox: checked / unchecked / partly selected. */
function TriCheck({ checked, partial, onChange, label }) {
  return <input type="checkbox" checked={checked} ref={(el) => { if (el) el.indeterminate = partial && !checked; }} onChange={onChange} aria-label={label} style={{ width: 18, height: 18, accentColor: 'var(--primary)', flex: 'none' }} />;
}

/**
 * History: every chat is a group, and every question + answer inside it is its own row that can be
 * selected, downloaded or deleted individually (or in bulk with the toolbar).
 */
function History({ chats, activeId, busy, onOpen, onNew, onClose }) {
  const dispatch = useDispatch();
  const [selected, setSelected] = useState(() => new Set());     // exchange ids
  const [collapsed, setCollapsed] = useState(() => new Set());   // chat ids the user collapsed
  const [confirm, setConfirm] = useState(null);                  // { targets: [{chatId, ids}], count, wholeChats: [chatId] }

  const [query, setQuery] = useState('');
  const dq = useDebounce(query, 250);
  const groups = useMemo(() => {
    const q = dq.trim().toLowerCase();
    return chats
      .map((c) => ({ chat: c, exchanges: groupExchanges(c.messages).filter((x) => !q || `${exchangeText(x)} ${x.a?.answer || ''}`.toLowerCase().includes(q)) }))
      .filter((g) => !q || g.exchanges.length);
  }, [chats, dq]);
  const allIds = useMemo(() => groups.flatMap((g) => g.exchanges.map((x) => x.id)), [groups]);

  // Forget selections for exchanges that no longer exist.
  useEffect(() => { setSelected((sel) => { const live = new Set(allIds); const next = new Set([...sel].filter((id) => live.has(id))); return next.size === sel.size ? sel : next; }); }, [allIds]);

  const toggle = (ids, on) => setSelected((s) => { const n = new Set(s); ids.forEach((id) => (on ? n.add(id) : n.delete(id))); return n; });
  const toggleCollapsed = (id) => setCollapsed((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const pickedTargets = (ids) => groups.map((g) => ({ chatId: g.chat.id, title: g.chat.title, xs: g.exchanges.filter((x) => ids.has(x.id)) })).filter((t) => t.xs.length);
  const download = (ids) => {
    const targets = pickedTargets(ids);
    const pseudo = targets.map((t) => ({ title: t.title, messages: t.xs.flatMap((x) => [x.q, x.a].filter(Boolean)) }));
    const rows = chatsToRows(pseudo);
    if (rows.length < 2) return;
    const count = targets.reduce((n, t) => n + t.xs.length, 0);
    downloadCsv(count === 1 ? `worksync-ai-${slug(exchangeText(targets[0].xs[0]))}.csv` : `worksync-ai-history-${todayStamp()}.csv`, rows);
    dispatch(toastOk(`Downloaded ${plural(count, 'question')} as CSV`));
  };
  const askDelete = (ids) => {
    const targets = pickedTargets(ids);
    setConfirm({ targets: targets.map((t) => ({ chatId: t.chatId, ids: t.xs.flatMap((x) => x.ids) })), count: targets.reduce((n, t) => n + t.xs.length, 0) });
  };
  const doDelete = () => {
    dispatch(deleteExchanges(confirm.targets));
    dispatch(toastOk(`Deleted ${plural(confirm.count, 'question')}`));
    setSelected(new Set()); setConfirm(null);
  };
  const deleteWholeChat = (chat) => { dispatch(deleteChats([chat.id])); dispatch(toastOk('Chat deleted')); };

  const total = allIds.length;
  const allSelected = total > 0 && selected.size === total;

  return (
    <aside id="ai-history" className="ai-history" aria-label="Chat history">
      <div className="ai-history-head row between">
        <div><h2 style={{ fontSize: '1rem' }}>History</h2><p className="xs muted">{plural(total, 'question')} &middot; saved in this browser</p></div>
        <div className="row gap-s"><button className="btn sm primary" onClick={onNew}><Plus size={14} />New chat</button>
          <button className="icon-btn sq" onClick={onClose} aria-label="Close history" title="Close history"><X size={16} /></button></div>
      </div>
      <div className="ai-history-body">
      <div className="search" style={{ marginBottom: 10 }}><Search size={16} aria-hidden="true" /><label className="sr-only" htmlFor="hist-search">Search history</label>
        <input id="hist-search" className="input" type="search" placeholder="Search questions and answers..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ minHeight: 36 }} /></div>
      {total === 0 && !dq.trim() && chats.length <= 1 ? <p className="muted small">No saved questions yet. Ask something and it will appear here.</p>
        : total === 0 ? <p className="muted small">Nothing matches "{dq}".</p> : (
        <>
          <div className="row between wrap" style={{ marginBottom: 10 }}>
            <label className="row gap-s small"><TriCheck checked={allSelected} partial={selected.size > 0} onChange={() => toggle(allIds, !allSelected)} label="Select all questions" />Select all</label>
            <span className="row gap-s">
              <button className="btn sm" onClick={() => download(selected)} disabled={!selected.size} aria-label={`Download ${selected.size} selected as CSV`}><Download size={14} />CSV{selected.size ? ` (${selected.size})` : ''}</button>
              <button className="btn sm danger" onClick={() => askDelete(selected)} disabled={!selected.size} aria-label={`Delete ${selected.size} selected`}><Trash2 size={14} />Delete</button>
            </span>
          </div>
          <div className="hist-scroll">
            {groups.map(({ chat, exchanges }) => {
              const ids = exchanges.map((x) => x.id);
              const picked = ids.filter((id) => selected.has(id)).length;
              const isOpen = !collapsed.has(chat.id);
              return (
                <section key={chat.id} className="hist-group" aria-label={`Chat: ${chat.title}`}>
                  <div className={`hist-head ${chat.id === activeId ? 'active' : ''}`}>
                    <button className="icon-btn sq" onClick={() => toggleCollapsed(chat.id)} aria-expanded={isOpen} aria-label={`${isOpen ? 'Collapse' : 'Expand'} chat: ${chat.title}`}>{isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</button>
                    <TriCheck checked={ids.length > 0 && picked === ids.length} partial={picked > 0} onChange={() => toggle(ids, picked !== ids.length)} label={`Select all questions in: ${chat.title}`} />
                    <button className="hist-open" onClick={() => onOpen(chat.id)} aria-current={chat.id === activeId ? 'true' : undefined}>
                      <span className="small bold truncate" style={{ display: 'block' }}>{chat.title}</span>
                      <span className="xs muted">{plural(exchanges.length, 'question')} &middot; {timeAgo(chat.updatedAt)}</span>
                    </button>
                    <button className="icon-btn sq" onClick={() => deleteWholeChat(chat)} aria-label={`Delete whole chat: ${chat.title}`} title="Delete chat"><Trash2 size={15} /></button>
                  </div>
                  {isOpen && exchanges.map((x) => {
                    const status = !x.a ? (busy[chat.id] ? 'Waiting for answer...' : 'No answer') : x.a.error ? 'Error' : x.a.aiAvailable === false ? 'Computed summary' : 'AI answer';
                    return (
                      <div key={x.id} className="hist-row">
                        <input type="checkbox" checked={selected.has(x.id)} onChange={(e) => toggle([x.id], e.target.checked)} aria-label={`Select: ${exchangeText(x)}`} style={{ width: 18, height: 18, accentColor: 'var(--primary)', flex: 'none' }} />
                        <button className="hist-open" onClick={() => onOpen(chat.id, x.id)} title="Open this question in the chat">
                          <span className="small truncate" style={{ display: 'block' }}>{exchangeText(x)}</span>
                          <span className="xs muted">{status} &middot; {timeAgo((x.q || x.a).at)}</span>
                        </button>
                        <button className="icon-btn sq" onClick={() => download(new Set([x.id]))} aria-label={`Download as CSV: ${exchangeText(x)}`} title="Download CSV"><Download size={14} /></button>
                        <button className="icon-btn sq" onClick={() => askDelete(new Set([x.id]))} aria-label={`Delete: ${exchangeText(x)}`} title="Delete"><Trash2 size={14} /></button>
                      </div>);
                  })}
                  {isOpen && !exchanges.length && <p className="xs muted" style={{ padding: '8px 14px' }}>No questions in this chat yet.</p>}
                </section>);
            })}
          </div>
          <p className="xs muted row gap-s" style={{ marginTop: 10 }}><HardDrive size={12} aria-hidden="true" />Stored only in this browser. Delete items to remove them.</p>
        </>)}
      </div>
      {confirm && <ConfirmDialog title={`Delete ${plural(confirm.count, 'question')}?`} danger confirmLabel="Delete"
        message="Each question is removed together with its answer from this browser. This cannot be undone." onConfirm={doDelete} onClose={() => setConfirm(null)} />}
    </aside>
  );
}

export default function AIInsights() {
  const dispatch = useDispatch();
  const { chats, activeId, busy, loaded } = useSelector((s) => s.aiChat);
  const projects = useAsync(async () => (await api.get('/projects')).data.projects, []);
  const active = useMemo(() => chats.find((c) => c.id === activeId) || null, [chats, activeId]);
  const exchanges = useMemo(() => groupExchanges(active?.messages || []), [active]);
  const [scope, setScope] = useState('');
  const [question, setQuestion] = useState('');
  const [jump, setJump] = useState(null);   // { id, n } - scroll to and highlight an exchange
  const [flash, setFlash] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(() => {
    try { const v = localStorage.getItem('ws-ai-history'); if (v) return v === 'open'; } catch { /* ignore */ }
    return window.innerWidth >= 1280;
  });
  const list = useRef(null);
  const isBusy = Boolean(active && busy[active.id]);
  const asked = useMemo(() => new Set(exchanges.map((x) => x.q?.text)), [exchanges]);
  const suggestions = PROMPTS.filter((p) => !asked.has(p));
  const totalQuestions = useMemo(() => chats.reduce((n, c) => n + groupExchanges(c.messages).length, 0), [chats]);

  const setHistory = (open) => { setHistoryOpen(open); try { localStorage.setItem('ws-ai-history', open ? 'open' : 'closed'); } catch { /* ignore */ } };
  useEffect(() => { setScope(active?.projectId || ''); }, [activeId]); // eslint-disable-line
  useEffect(() => { // Escape closes the history drawer
    if (!historyOpen) return undefined;
    const k = (e) => { if (e.key === 'Escape' && window.matchMedia('(max-width: 1100px)').matches) setHistory(false); };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, [historyOpen]);
  // Keep the newest message in view by scrolling only the message area, never the whole page.
  useEffect(() => { const el = list.current; if (el) el.scrollTop = el.scrollHeight; }, [active?.messages.length, isBusy, activeId]);
  useEffect(() => {
    if (!jump) return undefined;
    const el = document.getElementById(`ex-${jump.id}`);
    if (el && list.current) list.current.scrollTo({ top: Math.max(0, el.offsetTop - 12), behavior: 'smooth' });
    setFlash(jump.id);
    const t = setTimeout(() => setFlash(null), 1700);
    return () => clearTimeout(t);
  }, [jump]);

  const nameOf = (id) => projects.data?.find((p) => p._id === id)?.name || '';
  const startChat = () => { dispatch(newChat(scope, nameOf(scope))); setQuestion(''); };
  const changeScope = (id) => { setScope(id); if (active) dispatch(setChatScope({ id: active.id, projectId: id, projectName: nameOf(id) })); };
  const openExchange = (chatId, exchangeId) => {
    dispatch(setActiveChat(chatId));
    if (exchangeId) setJump({ id: exchangeId, n: Date.now() });
    if (window.matchMedia('(max-width: 1100px)').matches) setHistory(false); // drawer: reveal the chat
  };

  const ask = (q) => {
    const text = (q ?? question).trim();
    if (!text || isBusy) return;
    let chatId = active?.id;
    if (!chatId) { const action = dispatch(newChat(scope, nameOf(scope))); chatId = action.payload.id; }
    dispatch(askInsights({ chatId, question: text, projectId: scope, projectName: nameOf(scope) }));
    setQuestion('');
  };
  const downloadActive = () => active && downloadCsv(`worksync-ai-${slug(active.title)}.csv`, chatsToRows([active]));

  const suggestionsBlock = (!loaded || isBusy || !suggestions.length) ? null : (
    <div className="ai-suggest" role="group" aria-label="Suggested questions">
      <p className="xs muted row gap-s"><Sparkles size={13} aria-hidden="true" />{exchanges.length ? 'Ask a follow-up' : 'Try asking'}</p>
      <div className="row wrap">{suggestions.map((p) => <button key={p} className="prompt-chip" onClick={() => ask(p)}>{p}</button>)}</div>
    </div>);

  return (
    <>
      <PageHeader title="AI Project Insights" subtitle="Ask about risks, workload and blockers. Answers use your real project data." />
      <div className="banner info" role="note"><ShieldCheck size={18} style={{ flex: 'none', marginTop: 2 }} /><div>Numbers are calculated by WorkSync from your data, then the AI explains them. Team member names are replaced with labels before anything is sent. The assistant only advises and never changes your data.</div></div>
      <div className="ai-layout">
        <section className="card ai-chat-card" aria-label="Conversation">
          <div className="ai-chat-head">
            <div className="ai-title"><MessageSquare size={18} color="var(--primary)" aria-hidden="true" style={{ flex: 'none' }} /><h2 className="truncate" style={{ fontSize: '1rem' }}>{active ? active.title : 'New conversation'}</h2></div>
            <div className="ai-controls">
              <SearchSelect id="ai-scope" label="Project scope" className="ai-scope" value={scope} onChange={changeScope} allLabel="All my projects" loading={projects.loading && !projects.data} emptyText="No projects match"
                options={(projects.data || []).map((p) => ({ value: p._id, label: p.name }))} />
              <button className="btn sm" onClick={downloadActive} disabled={!active?.messages.length} title="Download this chat as CSV"><Download size={14} />Download CSV</button>
              <button className="btn sm" onClick={startChat} title="Start a new chat" aria-label="New chat"><Plus size={14} />New</button>
              <button className={`btn sm ${historyOpen ? 'primary' : ''}`} onClick={() => setHistory(!historyOpen)} aria-pressed={historyOpen} aria-controls="ai-history" title={historyOpen ? 'Hide history' : 'Show history'}>
                <HistoryIcon size={14} />History{totalQuestions > 0 && <span className="badge" style={{ marginLeft: 2 }}>{totalQuestions}</span>}</button>
            </div>
          </div>
          <div className="ai-messages" ref={list} aria-live="polite">
            <div className="chat">
              {!loaded ? <Spinner /> : !exchanges.length && !isBusy && (
                <div className="empty"><span className="ico"><Sparkles size={24} /></span><h3 style={{ color: 'var(--text)' }}>What would you like to know?</h3><p>Pick a suggested question or ask your own. Everything is saved automatically.</p></div>)}
              {exchanges.map((x) => (
                <div key={x.id} id={`ex-${x.id}`} className={flash === x.id ? 'flash' : ''} style={{ display: 'flex', flexDirection: 'column', gap: 10, borderRadius: 14 }}>
                  {x.q && <div className="bubble user" title={formatDateTime(x.q.at)}>{x.q.text}{x.q.scope && x.q.scope !== 'All projects' && <div className="xs" style={{ opacity: .8, marginTop: 4 }}>Scope: {x.q.scope}</div>}</div>}
                  {x.a && (
                    <div className="bubble ai">
                      {x.a.error ? <div className="err-text" role="alert">{x.a.error}{x.a.errorCode === 'RATE_LIMITED' || x.a.errorCode === 'AI_RATE_LIMITED' ? ' Please wait a moment.' : ''}</div> : <>
                        {x.a.aiAvailable === false && <div className="banner warn" style={{ marginBottom: 10 }} role="status">AI is unavailable ({x.a.notice}) Showing a summary calculated from your data instead.</div>}
                        <SimpleMarkdown text={x.a.answer} />
                        <Stats stats={x.a.stats} /></>}
                      <div className="xs muted" style={{ marginTop: 6 }}>{formatDateTime(x.a.at)}</div>
                    </div>)}
                </div>))}
              {isBusy && <div className="bubble ai row"><Spinner />Analysing your projects...</div>}
              {suggestionsBlock}
            </div>
          </div>
          <form className="ai-composer col gap-s" onSubmit={(e) => { e.preventDefault(); ask(); }}>
            <label htmlFor="q" className="sr-only">Your question</label>
            <textarea id="q" className="textarea" style={{ minHeight: 64, maxHeight: 140 }} maxLength={500} placeholder="Ask about your projects..." value={question} onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } }} />
            <div className="row between wrap"><span className="xs muted">{question.length}/500 &middot; Enter to send</span><button className="btn primary" disabled={isBusy || !question.trim()}>{isBusy ? <Spinner /> : <Send size={16} />}Ask AI</button></div>
          </form>
        </section>

        {historyOpen && <div className="ai-scrim open" onClick={() => setHistory(false)} aria-hidden="true" />}
        {historyOpen && <History chats={chats} activeId={activeId} busy={busy} onOpen={openExchange} onNew={startChat} onClose={() => setHistory(false)} />}
      </div>
    </>
  );
}
