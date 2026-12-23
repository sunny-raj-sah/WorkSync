import { hydrateChats, resetChats, dropOldestChat } from './aiChatSlice.js';
import { addToast } from '../ui/uiSlice.js';

const keyFor = (userId) => `ws-ai-chats:v1:${userId}`;
const EMPTY = { chats: [], activeId: null };

// Defensive parse: localStorage can be edited or corrupted, so only accept the expected shape.
function sanitize(raw) {
  if (!raw || !Array.isArray(raw.chats)) return EMPTY;
  const chats = raw.chats
    .filter((c) => c && typeof c.id === 'string' && typeof c.title === 'string' && Array.isArray(c.messages))
    .map((c) => ({
      id: c.id, title: c.title.slice(0, 120), projectId: typeof c.projectId === 'string' ? c.projectId : '', projectName: typeof c.projectName === 'string' ? c.projectName : '',
      createdAt: c.createdAt || new Date().toISOString(), updatedAt: c.updatedAt || c.createdAt || new Date().toISOString(),
      messages: c.messages.filter((m) => m && (m.role === 'user' || m.role === 'ai') && typeof m.id === 'string'),
    }));
  return { chats, activeId: typeof raw.activeId === 'string' ? raw.activeId : null };
}

function read(userId) {
  try { const raw = localStorage.getItem(keyFor(userId)); return raw ? sanitize(JSON.parse(raw)) : EMPTY; } catch { return EMPTY; }
}

/**
 * Keeps the AI chat history in localStorage (one blob per manager account) and in sync with Redux.
 * Because Redux holds the state, chats survive page changes; localStorage makes them survive refreshes.
 */
export function setupAiChatPersistence(store) {
  let lastJson = null;
  let trims = 0;

  const serialize = (ai) => JSON.stringify({ chats: ai.chats, activeId: ai.activeId });

  function sync() {
    const { auth, aiChat: ai } = store.getState();
    const uid = auth.user?.role === 'manager' ? auth.user._id : null;
    if (uid !== ai.userId) {                                 // logged in / out / switched account
      if (!uid) { lastJson = null; store.dispatch(resetChats()); return; }
      const data = read(uid);
      lastJson = JSON.stringify(data);
      store.dispatch(hydrateChats({ userId: uid, ...data }));
      return;
    }
    if (!uid || !ai.loaded) return;
    const json = serialize(ai);
    if (json === lastJson) return;                            // nothing new to write
    try { localStorage.setItem(keyFor(uid), json); lastJson = json; trims = 0; } catch {
      if (trims < 10 && ai.chats.length > 1) { trims += 1; store.dispatch(dropOldestChat()); if (trims === 1) store.dispatch(addToast('error', 'Browser storage is full, so the oldest AI chat was removed.')); }
    }
  }

  store.subscribe(sync);
  window.addEventListener('storage', (e) => { // another tab changed the history
    const { aiChat: ai } = store.getState();
    if (!ai.userId || e.key !== keyFor(ai.userId)) return;
    const data = e.newValue ? sanitize(JSON.parse(e.newValue)) : EMPTY;
    lastJson = JSON.stringify(data);
    store.dispatch(hydrateChats({ userId: ai.userId, ...data }));
  });
  sync();
}
