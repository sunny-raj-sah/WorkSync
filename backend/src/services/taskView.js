import { Task } from '../models/Task.js';
import { env } from '../config/env.js';
import { allowedTransitions, isOverdue, subtaskProgress } from './taskRules.js';

const EDITABLE_SUBTASK_STATUSES = ['todo', 'in_progress'];

/**
 * Adds derived fields (blocked, overdue, subtask progress, dependency details and
 * per-user permissions) so that the UI never has to re-implement business rules.
 */
export async function decorateTasks(tasks, user, { archived = false } = {}) {
  const depIds = [...new Set(tasks.flatMap((t) => (t.dependencies || []).map(String)))];
  const deps = depIds.length ? await Task.find({ _id: { $in: depIds } }).select('title status').lean() : [];
  const depMap = new Map(deps.map((d) => [String(d._id), d]));

  return tasks.map((t) => {
    const dependencies = (t.dependencies || []).map((id) => depMap.get(String(id))).filter(Boolean);
    const blocked = t.status !== 'completed' && dependencies.some((d) => d.status !== 'completed');
    const assigneeId = String(t.assignee?._id || t.assignee);
    const isAssignee = assigneeId === String(user._id);
    const isManager = user.role === 'manager';
    const transitions = archived ? [] : allowedTransitions({ status: t.status, role: user.role, isAssignee, strict: env.strictWorkflow });
    const canManageSubtasks = !archived && (isManager || isAssignee) && EDITABLE_SUBTASK_STATUSES.includes(t.status);
    return {
      ...t,
      dependencies,
      blocked,
      overdue: isOverdue(t),
      subtaskProgress: subtaskProgress(t.subtasks),
      permissions: {
        canEdit: isManager && !archived && t.status !== 'completed',
        allowedTransitions: transitions,
        canManageSubtasks,
        canGeneratePlan: !isManager && isAssignee && canManageSubtasks,
      },
    };
  });
}

export const populateTask = (q) => q.populate('assignee', 'name avatar designation email').lean();

export async function loadDecoratedTask(user, taskId, project) {
  const task = await populateTask(Task.findById(taskId));
  const [decorated] = await decorateTasks([task], user, { archived: project.archived });
  return decorated;
}
