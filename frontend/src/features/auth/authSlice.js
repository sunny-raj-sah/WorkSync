import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api, { TOKEN_KEY } from '../../services/api.js';

const call = (fn) => async (arg, { rejectWithValue }) => { try { return await fn(arg); } catch (e) { return rejectWithValue(e); } };

export const login = createAsyncThunk('auth/login', call(async (b) => (await api.post('/auth/login', b)).data));
export const register = createAsyncThunk('auth/register', call(async (b) => (await api.post('/auth/register', b)).data));
export const fetchMe = createAsyncThunk('auth/me', call(async () => (await api.get('/auth/me')).data));
export const saveAvatar = createAsyncThunk('auth/saveAvatar', call(async (avatar) => (await api.put('/profile/avatar', { avatar })).data));
export const saveProfile = createAsyncThunk('auth/saveProfile', call(async (b) => (await api.put('/profile', b)).data));

const hasToken = !!localStorage.getItem(TOKEN_KEY);
const slice = createSlice({
  name: 'auth',
  initialState: { user: null, initializing: hasToken, loading: false, error: null },
  reducers: {
    logout(state) { localStorage.removeItem(TOKEN_KEY); state.user = null; state.initializing = false; },
    clearAuthError(state) { state.error = null; },
  },
  extraReducers: (b) => {
    const authed = (s, { payload }) => { localStorage.setItem(TOKEN_KEY, payload.token); s.user = payload.user; s.loading = false; s.error = null; };
    b.addCase(login.pending, (s) => { s.loading = true; s.error = null; }).addCase(login.fulfilled, authed)
      .addCase(login.rejected, (s, a) => { s.loading = false; s.error = a.payload; });
    b.addCase(register.pending, (s) => { s.loading = true; s.error = null; }).addCase(register.fulfilled, authed)
      .addCase(register.rejected, (s, a) => { s.loading = false; s.error = a.payload; });
    b.addCase(fetchMe.fulfilled, (s, a) => { s.user = a.payload.user; s.initializing = false; })
      .addCase(fetchMe.rejected, (s, a) => {
        s.initializing = false;
        if (a.payload?.status === 401) { localStorage.removeItem(TOKEN_KEY); s.user = null; }
      });
    b.addCase(saveProfile.fulfilled, (s, a) => { s.user = a.payload.user; });
    b.addCase(saveAvatar.fulfilled, (s, a) => { s.user = a.payload.user; });
  },
});
export const { logout, clearAuthError } = slice.actions;
export default slice.reducer;
