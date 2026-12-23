import { createSlice, nanoid } from '@reduxjs/toolkit';

const initialTheme = () => document.documentElement.dataset.theme || 'light';

const uiSlice = createSlice({
  name: 'ui',
  initialState: { theme: initialTheme(), toasts: [] },
  reducers: {
    toggleTheme(state) {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = state.theme;
      try { localStorage.setItem('ws-theme', state.theme); } catch { /* storage unavailable */ }
    },
    addToast: { reducer: (s, a) => { s.toasts.push(a.payload); }, prepare: (type, message, link, notificationId) => ({ payload: { id: nanoid(), type, message, link, notificationId } }) },
    removeToast: (s, a) => { s.toasts = s.toasts.filter((t) => t.id !== a.payload); },
  },
});
export const { toggleTheme, addToast, removeToast } = uiSlice.actions;
export const toastError = (m) => addToast('error', m);
export const toastInfo = (m, link, notificationId) => addToast('info', m, link, notificationId);
export const toastOk = (m) => addToast('success', m);
export default uiSlice.reducer;
