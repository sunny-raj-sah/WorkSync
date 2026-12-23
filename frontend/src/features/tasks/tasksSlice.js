import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../services/api.js';

const call = (fn) => async (arg, { rejectWithValue }) => { try { return await fn(arg); } catch (e) { return rejectWithValue(e); } };

export const fetchBoard = createAsyncThunk('tasks/fetchBoard', call(async ({ projectId, params }) => (await api.get(`/projects/${projectId}/tasks`, { params })).data));
export const fetchAllTasks = createAsyncThunk('tasks/fetchAll', call(async ({ params }) => (await api.get('/tasks', { params })).data));
export const deleteTask = createAsyncThunk('tasks/delete', call(async (id) => { await api.delete(`/tasks/${id}`); return id; }));
export const fetchTask = createAsyncThunk('tasks/fetchTask', call(async (id) => (await api.get(`/tasks/${id}`)).data));
export const moveTask = createAsyncThunk('tasks/move', call(async ({ taskId, to, comment }) => (await api.patch(`/tasks/${taskId}/status`, { status: to, comment })).data));
export const addSubtask = createAsyncThunk('tasks/addSubtask', call(async ({ taskId, title }) => (await api.post(`/tasks/${taskId}/subtasks`, { title })).data));
export const addSubtasksBulk = createAsyncThunk('tasks/addBulk', call(async ({ taskId, titles }) => (await api.post(`/tasks/${taskId}/subtasks/bulk`, { titles })).data));
export const patchSubtask = createAsyncThunk('tasks/patchSubtask', call(async ({ taskId, subtaskId, ...body }) => (await api.patch(`/tasks/${taskId}/subtasks/${subtaskId}`, body)).data));
export const deleteSubtask = createAsyncThunk('tasks/deleteSubtask', call(async ({ taskId, subtaskId }) => (await api.delete(`/tasks/${taskId}/subtasks/${subtaskId}`)).data));

// Merge a server task into the list. Lists may carry `project` as {_id, name}; keep that shape.
const merge = (t, task) => ({ ...t, ...task, project: t.project && typeof t.project === 'object' ? t.project : task.project, pending: false });
const replace = (s, task) => {
  s.items = s.items.map((t) => (t._id === task._id ? merge(t, task) : t));
  if (s.detail?.task?._id === task._id) s.detail.task = task;
};

/** Re-run whichever list is on screen (board or "all tasks") without flashing a loading state. */
export const refreshTasks = () => (dispatch, getState) => {
  const q = getState().tasks.lastQuery;
  if (!q) return;
  dispatch(q.kind === 'board' ? fetchBoard({ ...q.arg, silent: true }) : fetchAllTasks({ ...q.arg, silent: true }));
};

const slice = createSlice({
  name: 'tasks',
  initialState: { lastQuery: null, listMeta: { total: 0, page: 1, pages: 1, projects: [], members: [] }, boardKey: null, pendingSub: {}, items: [], status: 'idle', error: null, boardRequest: null, pendingMoves: {}, detail: null, detailStatus: 'idle', detailError: null },
  reducers: {
    taskUpserted(s, a) { replace(s, a.payload); },
  },
  extraReducers: (b) => {
    b.addCase(fetchBoard.pending, (s, a) => {
      const { silent, ...arg } = a.meta.arg;
      s.lastQuery = { kind: 'board', arg };
      if (!silent) { if (s.boardKey !== arg.projectId) { s.items = []; s.boardKey = arg.projectId; } s.status = 'loading'; s.error = null; }
      s.boardRequest = a.meta.requestId;
    })
      .addCase(fetchBoard.fulfilled, (s, a) => { if (s.boardRequest === a.meta.requestId) { s.status = 'ready'; s.items = a.payload.tasks; } })
      .addCase(fetchBoard.rejected, (s, a) => { if (s.boardRequest === a.meta.requestId && !a.meta.arg.silent) { s.status = 'error'; s.error = a.payload; } });

    b.addCase(fetchAllTasks.pending, (s, a) => {
      const { silent, ...arg } = a.meta.arg;
      s.lastQuery = { kind: 'all', arg };
      if (!silent) { if (s.boardKey !== '__all__') { s.items = []; s.boardKey = '__all__'; } s.status = 'loading'; s.error = null; }
      s.boardRequest = a.meta.requestId;
    })
      .addCase(fetchAllTasks.fulfilled, (s, a) => {
        if (s.boardRequest !== a.meta.requestId) return;
        s.status = 'ready'; s.items = a.payload.tasks; const { tasks: _tasks, ...meta } = a.payload; s.listMeta = meta;
      })
      .addCase(fetchAllTasks.rejected, (s, a) => { if (s.boardRequest === a.meta.requestId && !a.meta.arg.silent) { s.status = 'error'; s.error = a.payload; } });

    b.addCase(deleteTask.fulfilled, (s, a) => { s.items = s.items.filter((t) => t._id !== a.payload); if (s.detail?.task?._id === a.payload) s.detail = null; });

    b.addCase(fetchTask.pending, (s, a) => { s.detailStatus = 'loading'; s.detailError = null; if (s.detail?.task?._id !== a.meta.arg) s.detail = null; })
      .addCase(fetchTask.fulfilled, (s, a) => { s.detailStatus = 'ready'; s.detail = a.payload; })
      .addCase(fetchTask.rejected, (s, a) => { s.detailStatus = 'error'; s.detailError = a.payload; });

    // Optimistic move: update instantly, roll back if the API rejects.
    b.addCase(moveTask.pending, (s, a) => {
      const { taskId, to } = a.meta.arg;
      const t = s.items.find((x) => x._id === taskId);
      if (t) {
        s.pendingMoves[a.meta.requestId] = { taskId, from: t.status, completedAt: t.completedAt };
        t.status = to;
        t.pending = true;
      }
    })
      .addCase(moveTask.fulfilled, (s, a) => { delete s.pendingMoves[a.meta.requestId]; replace(s, a.payload.task); })
      .addCase(moveTask.rejected, (s, a) => {
        const prev = s.pendingMoves[a.meta.requestId];
        if (prev) {
          const t = s.items.find((x) => x._id === prev.taskId);
          if (t) { t.status = prev.from; t.pending = false; }
          delete s.pendingMoves[a.meta.requestId];
        }
      });

    // Optimistic subtask tick: flip instantly, restore if the server rejects.
    b.addCase(patchSubtask.pending, (s, a) => {
      const { taskId, subtaskId, completed } = a.meta.arg;
      const task = s.detail?.task;
      if (completed === undefined || task?._id !== taskId) return;
      const st = task.subtasks.find((x) => x._id === subtaskId);
      if (!st) return;
      s.pendingSub[a.meta.requestId] = { subtaskId, prev: st.completed };
      st.completed = completed;
      task.subtaskProgress = Math.round((task.subtasks.filter((x) => x.completed).length / task.subtasks.length) * 100);
    })
      .addCase(patchSubtask.fulfilled, (s, a) => { delete s.pendingSub[a.meta.requestId]; replace(s, a.payload.task); })
      .addCase(patchSubtask.rejected, (s, a) => {
        const p = s.pendingSub[a.meta.requestId];
        const task = s.detail?.task;
        if (p && task) {
          const st = task.subtasks.find((x) => x._id === p.subtaskId);
          if (st) st.completed = p.prev;
          task.subtaskProgress = Math.round((task.subtasks.filter((x) => x.completed).length / task.subtasks.length) * 100);
        }
        delete s.pendingSub[a.meta.requestId];
      });

    [addSubtask, addSubtasksBulk, deleteSubtask].forEach((thunk) =>
      b.addCase(thunk.fulfilled, (s, a) => replace(s, a.payload.task)));
  },
});
export const { taskUpserted } = slice.actions;
export default slice.reducer;
