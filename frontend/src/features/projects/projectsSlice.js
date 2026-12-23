import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../services/api.js';

const call = (fn) => async (arg, { rejectWithValue }) => { try { return await fn(arg); } catch (e) { return rejectWithValue(e); } };

export const fetchProjects = createAsyncThunk('projects/fetch', call(async (params) => (await api.get('/projects', { params })).data));
export const fetchProject = createAsyncThunk('projects/fetchOne', call(async (id) => (await api.get(`/projects/${id}`)).data));
export const unarchiveProject = createAsyncThunk('projects/unarchive', call(async (id) => (await api.post(`/projects/${id}/unarchive`)).data));
export const archiveProject = createAsyncThunk('projects/archive', call(async (id) => (await api.post(`/projects/${id}/archive`)).data));

const slice = createSlice({
  name: 'projects',
  initialState: { list: [], total: 0, managers: [], status: 'idle', error: null, requestId: null, current: null, currentStatus: 'idle', currentError: null },
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchProjects.pending, (s, a) => { s.status = 'loading'; s.error = null; s.requestId = a.meta.requestId; })
      .addCase(fetchProjects.fulfilled, (s, a) => {
        if (s.requestId !== a.meta.requestId) return; // ignore stale responses from earlier keystrokes
        s.status = 'ready'; s.list = a.payload.projects; s.total = a.payload.total; s.managers = a.payload.managers;
      })
      .addCase(fetchProjects.rejected, (s, a) => { if (s.requestId === a.meta.requestId) { s.status = 'error'; s.error = a.payload; } });
    b.addCase(fetchProject.pending, (s, a) => { s.currentStatus = 'loading'; s.currentError = null; if (s.current?.project?._id !== a.meta.arg) s.current = null; })
      .addCase(fetchProject.fulfilled, (s, a) => { s.currentStatus = 'ready'; s.current = a.payload; })
      .addCase(fetchProject.rejected, (s, a) => { s.currentStatus = 'error'; s.currentError = a.payload; });
  },
});
export default slice.reducer;
