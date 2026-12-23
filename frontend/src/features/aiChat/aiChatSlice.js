import { createSlice, createAsyncThunk, nanoid } from '@reduxjs/toolkit';
import api from '../../services/api.js';

export const MAX_CHATS = 50;
export const MAX_MESSAGES = 200;

// Keep only what the UI and CSV need, so many chats fit comfortably in localStorage.
const slimStats = (st) => st && ({
  projects: (st.projects || []).map((p) => ({ id: p.id, name: p.name, progressPercent: p.progressPercent, pendingTasks: p.pendingTasks, overdueTasks: p.overdueTasks, blockedTasks: p.blockedTasks, risk: p.risk })),
  members: (st.members || []).map((m) => ({ label: m.label, name: m.name, pendingTasks: m.pendingTasks, overdueTasks: m.overdueTasks, pendingEstimatedHours: m.pendingEstimatedHours })),
});

/** The request lives in a thunk, so it finishes (and is saved) even if you leave the page. */
export const askInsights = createAsyncThunk(
  'aiChat/ask',
  async ({ question, projectId }, { rejectWithValue }) => {
    try { return (await api.post('/ai/insights', { question, projectId: projectId || null })).data; } catch (e) { return rejectWithValue(e); }
  },
  { condition: ({ chatId }, { getState }) => !getState().aiChat.busy[chatId] }
);

const makeTitle = (q) => (q.length > 60 ? `${q.slice(0, 57)}...` : q);
const empty = { userId: null, loaded: false, chats: [], activeId: null, busy: {} };
const nowIso = () => new Date().toISOString();
const addMessage = (chat, msg) => {
  chat.messages.push(msg);
  if (chat.messages.length > MAX_MESSAGES) chat.messages.splice(0, chat.messages.length - MAX_MESSAGES);
  chat.updatedAt = nowIso();
};

const slice = createSlice({
  name: 'aiChat',
  initialState: empty,
  reducers: {
    hydrateChats(s, a) {
      const { userId, chats, activeId } = a.payload;
      s.userId = userId; s.chats = chats; s.loaded = true; s.busy = {};
      s.activeId = chats.some((c) => c.id === activeId) ? activeId : chats[0]?.id ?? null;
    },
    resetChats: () => empty,
    newChat: {
      reducer(s, a) {
        s.chats.unshift(a.payload); s.activeId = a.payload.id;
        if (s.chats.length > MAX_CHATS) s.chats.length = MAX_CHATS;
      },
      prepare: (projectId = '', projectName = '') => ({ payload: { id: nanoid(), title: 'New chat', projectId, projectName, createdAt: nowIso(), updatedAt: nowIso(), messages: [] } }),
    },
    setActiveChat(s, a) { if (s.chats.some((c) => c.id === a.payload)) s.activeId = a.payload; },
    setChatScope(s, a) { const c = s.chats.find((x) => x.id === a.payload.id); if (c) { c.projectId = a.payload.projectId; c.projectName = a.payload.projectName; } },
    deleteChats(s, a) {
      const ids = new Set(a.payload);
      s.chats = s.chats.filter((c) => !ids.has(c.id));
      if (ids.has(s.activeId)) s.activeId = s.chats[0]?.id ?? null;
    },
    /** payload: [{ chatId, ids: [messageId, ...] }] - removes individual questions/answers. */
    deleteExchanges(s, a) {
      for (const { chatId, ids } of a.payload) {
        const chat = s.chats.find((c) => c.id === chatId);
        if (!chat) continue;
        const gone = new Set(ids);
        chat.messages = chat.messages.filter((m) => !gone.has(m.id));
        const first = chat.messages.find((m) => m.role === 'user');
        chat.title = first ? makeTitle(first.text) : 'New chat';
      }
      s.chats = s.chats.filter((c) => c.messages.length || c.id === s.activeId); // drop chats left empty (except the open one)
    },
    dropOldestChat(s) { // used when the browser storage is full
      if (s.chats.length <= 1) return;
      const victim = [...s.chats].filter((c) => c.id !== s.activeId).sort((x, y) => new Date(x.updatedAt) - new Date(y.updatedAt))[0];
      s.chats = s.chats.filter((c) => c !== victim);
    },
  },
  extraReducers: (b) => {
    b.addCase(askInsights.pending, (s, a) => {
      const { chatId, question, projectName } = a.meta.arg;
      const chat = s.chats.find((c) => c.id === chatId);
      if (!chat) return;
      s.busy[chatId] = a.meta.requestId;
      if (chat.title === 'New chat') chat.title = makeTitle(question);
      addMessage(chat, { id: `${a.meta.requestId}-q`, role: 'user', text: question, scope: projectName || 'All projects', at: nowIso() });
    })
      .addCase(askInsights.fulfilled, (s, a) => {
        const chat = s.chats.find((c) => c.id === a.meta.arg.chatId);
        delete s.busy[a.meta.arg.chatId];
        if (!chat || !chat.messages.some((m) => m.id === `${a.meta.requestId}-q`)) return; // chat or question was deleted while waiting
        const d = a.payload;
        addMessage(chat, { id: `${a.meta.requestId}-a`, role: 'ai', answer: d.answer, aiAvailable: d.aiAvailable !== false, notice: d.notice, model: d.model, scope: a.meta.arg.projectName || 'All projects', stats: slimStats(d.stats), at: nowIso() });
      })
      .addCase(askInsights.rejected, (s, a) => {
        if (a.meta.condition) return; // blocked duplicate request
        const chat = s.chats.find((c) => c.id === a.meta.arg.chatId);
        delete s.busy[a.meta.arg.chatId];
        if (!chat || !chat.messages.some((m) => m.id === `${a.meta.requestId}-q`)) return;
        addMessage(chat, { id: `${a.meta.requestId}-a`, role: 'ai', error: a.payload?.message || 'Something went wrong.', errorCode: a.payload?.code, scope: a.meta.arg.projectName || 'All projects', at: nowIso() });
      });
  },
});
export const { hydrateChats, resetChats, newChat, setActiveChat, setChatScope, deleteChats, deleteExchanges, dropOldestChat } = slice.actions;
export default slice.reducer;
