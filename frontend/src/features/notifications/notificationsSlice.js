import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../services/api.js';

const call = (fn) => async (arg, { rejectWithValue }) => { try { return await fn(arg); } catch (e) { return rejectWithValue(e); } };

export const fetchNotifications = createAsyncThunk('notifications/fetch', call(async ({ unread, limit = 30 } = {}) =>
  (await api.get('/notifications', { params: { limit, ...(unread ? { unread: 'true' } : {}) } })).data));
export const markRead = createAsyncThunk('notifications/markRead', call(async (id) => { await api.patch(`/notifications/${id}/read`); return id; }));
export const deleteNotification = createAsyncThunk('notifications/delete', call(async (id) => { await api.delete(`/notifications/${id}`); return id; }));
export const clearRead = createAsyncThunk('notifications/clearRead', call(async () => (await api.delete('/notifications/read')).data));
export const markAllRead = createAsyncThunk('notifications/markAll', call(async () => { await api.post('/notifications/read-all'); }));

const slice = createSlice({
  name: 'notifications',
  initialState: { tick: 0, removed: {}, backup: null, items: [], unread: 0, hasMore: false, status: 'idle', error: null, live: 'idle', requestId: null },
  reducers: {
    notificationReceived(s, a) {
      if (s.items.some((n) => n._id === a.payload._id)) return;
      s.items.unshift(a.payload);
      s.unread += 1;
      s.tick += 1; // pages watching this value refresh their data, so everyone sees changes live
    },
    setLive(s, a) { s.live = a.payload; },
    resetNotifications() { return slice.getInitialState(); },
  },
  extraReducers: (b) => {
    b.addCase(fetchNotifications.pending, (s, a) => { s.status = 'loading'; s.error = null; s.requestId = a.meta.requestId; })
      .addCase(fetchNotifications.fulfilled, (s, a) => {
        if (s.requestId !== a.meta.requestId) return;
        s.status = 'ready'; s.items = a.payload.notifications; s.unread = a.payload.unreadCount; s.hasMore = a.payload.hasMore;
      })
      .addCase(fetchNotifications.rejected, (s, a) => { if (s.requestId === a.meta.requestId) { s.status = 'error'; s.error = a.payload; } });
    // optimistic: mark instantly, restore if the request fails
    b.addCase(markRead.pending, (s, a) => { const n = s.items.find((x) => x._id === a.meta.arg); if (n && !n.read) { n.read = true; s.unread = Math.max(0, s.unread - 1); } })
      .addCase(markRead.rejected, (s, a) => { const n = s.items.find((x) => x._id === a.meta.arg); if (n) { n.read = false; s.unread += 1; } });
    // optimistic delete / clear-read with rollback
    b.addCase(deleteNotification.pending, (s, a) => {
      const i = s.items.findIndex((x) => x._id === a.meta.arg);
      if (i < 0) return;
      s.removed[a.meta.requestId] = { n: JSON.parse(JSON.stringify(s.items[i])), i };
      if (!s.items[i].read) s.unread = Math.max(0, s.unread - 1);
      s.items.splice(i, 1);
    })
      .addCase(deleteNotification.fulfilled, (s, a) => { delete s.removed[a.meta.requestId]; })
      .addCase(deleteNotification.rejected, (s, a) => {
        const r = s.removed[a.meta.requestId];
        if (r) { s.items.splice(Math.min(r.i, s.items.length), 0, r.n); if (!r.n.read) s.unread += 1; delete s.removed[a.meta.requestId]; }
      });
    b.addCase(clearRead.pending, (s) => { s.backup = JSON.parse(JSON.stringify(s.items)); s.items = s.items.filter((n) => !n.read); })
      .addCase(clearRead.fulfilled, (s) => { s.backup = null; })
      .addCase(clearRead.rejected, (s) => { if (s.backup) { s.items = s.backup; s.backup = null; } });
    b.addCase(markAllRead.pending, (s) => { s.prev = { items: s.items.map((n) => n.read), unread: s.unread }; s.items.forEach((n) => { n.read = true; }); s.unread = 0; })
      .addCase(markAllRead.rejected, (s) => { if (s.prev) { s.items.forEach((n, i) => { n.read = s.prev.items[i] ?? n.read; }); s.unread = s.prev.unread; } });
  },
});
export const { notificationReceived, setLive, resetNotifications } = slice.actions;
export default slice.reducer;
