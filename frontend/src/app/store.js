import { configureStore } from '@reduxjs/toolkit';
import auth from '../features/auth/authSlice.js';
import ui from '../features/ui/uiSlice.js';
import projects from '../features/projects/projectsSlice.js';
import tasks from '../features/tasks/tasksSlice.js';
import notifications from '../features/notifications/notificationsSlice.js';
import aiChat from '../features/aiChat/aiChatSlice.js';
import { setupAiChatPersistence } from '../features/aiChat/persist.js';

export const store = configureStore({ reducer: { auth, ui, projects, tasks, notifications, aiChat } });
setupAiChatPersistence(store);
