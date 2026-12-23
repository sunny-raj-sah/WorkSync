import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { protect, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import * as S from '../utils/schemas.js';
import * as auth from '../controllers/authController.js';
import * as users from '../controllers/userController.js';
import * as projects from '../controllers/projectController.js';
import * as tasks from '../controllers/taskController.js';
import * as comments from '../controllers/commentController.js';
import { getDashboard } from '../controllers/dashboardController.js';
import { getAnalytics, getMyAnalytics } from '../controllers/analyticsController.js';
import { listActivity } from '../controllers/activityController.js';
import { askInsights } from '../controllers/insightsController.js';
import { getTeam, getTeamMember } from '../controllers/teamController.js';
import * as notifications from '../controllers/notificationController.js';

const router = Router();
const manager = requireRole('manager');

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false, message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again later.' } } });
const aiLimiter = rateLimit({
  windowMs: 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => String(req.user?._id),
  message: { error: { code: 'RATE_LIMITED', message: 'You are sending AI requests too quickly. Wait a moment and retry.' } },
});

// Auth
router.post('/auth/register', authLimiter, validate(S.registerSchema), auth.register);
router.post('/auth/login', authLimiter, validate(S.loginSchema), auth.login);
router.get('/auth/me', protect, auth.me);

router.use(protect);

// Users / profile
router.get('/users/members', manager, users.listMembers);
router.get('/profile', users.myProfile);
router.put('/profile', validate(S.profileSchema), users.updateProfile);
router.put('/profile/avatar', validate(S.avatarSchema), users.updateAvatar);

// Dashboard & analytics
router.get('/dashboard', getDashboard);
router.get('/analytics', manager, getAnalytics);
router.get('/analytics/me', requireRole('member'), getMyAnalytics);
router.get('/activity', listActivity);
router.get('/team', manager, getTeam);
router.get('/team/:id', manager, getTeamMember);
router.get('/tasks', tasks.listAllTasks);

// Notifications (SSE stream + REST)
router.get('/notifications/stream', notifications.stream);
router.get('/notifications', notifications.listNotifications);
router.post('/notifications/read-all', notifications.markAllRead);
router.patch('/notifications/:id/read', notifications.markRead);
router.delete('/notifications/read', notifications.clearRead);
router.delete('/notifications/:id', notifications.deleteNotification);

// Projects
router.get('/projects', projects.listProjects);
router.post('/projects', manager, validate(S.projectSchema), projects.createProject);
router.get('/projects/:id', projects.getProject);
router.put('/projects/:id', manager, validate(S.projectSchema), projects.updateProject);
router.post('/projects/:id/archive', manager, projects.archiveProject);
router.get('/projects/:id/members', projects.projectMembers);
router.post('/projects/:id/members', manager, validate(S.memberAddSchema), projects.addMembers);
router.delete('/projects/:id/members/:userId', manager, projects.removeMember);
router.post('/projects/:id/unarchive', manager, projects.unarchiveProject);
router.get('/projects/:id/activity', projects.projectActivity);
router.get('/projects/:id/tasks', tasks.listTasks);
router.post('/projects/:id/tasks', manager, validate(S.taskCreateSchema), tasks.createTask);

// Tasks
router.get('/tasks/:id', tasks.getTask);
router.put('/tasks/:id', manager, validate(S.taskUpdateSchema), tasks.updateTask);
router.delete('/tasks/:id', manager, tasks.deleteTask);
router.patch('/tasks/:id/status', validate(S.statusSchema), tasks.changeStatus);
router.get('/tasks/:id/activity', tasks.taskActivity);
router.post('/tasks/:id/subtasks', validate(S.subtaskSchema), tasks.addSubtask);
router.post('/tasks/:id/subtasks/bulk', validate(S.subtaskBulkSchema), tasks.addSubtasksBulk);
router.patch('/tasks/:id/subtasks/:subtaskId', validate(S.subtaskPatchSchema), tasks.patchSubtask);
router.delete('/tasks/:id/subtasks/:subtaskId', tasks.deleteSubtask);
router.post('/tasks/:id/ai-plan', aiLimiter, tasks.generatePlan);

// Comments
router.get('/tasks/:id/comments', comments.listComments);
router.post('/tasks/:id/comments', validate(S.commentSchema), comments.addComment);
router.put('/comments/:id', validate(S.commentSchema), comments.editComment);
router.delete('/comments/:id', comments.deleteComment);

// AI
router.post('/ai/insights', manager, aiLimiter, validate(S.insightSchema), askInsights);

export default router;
