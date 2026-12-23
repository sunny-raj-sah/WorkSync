// Pure business rules (no DB access) so they can be unit-tested.
export const STATUS_LABEL = { todo: 'To Do', in_progress: 'In Progress', in_review: 'In Review', completed: 'Completed' };

const FLOW = {
  todo: ['in_progress'],
  in_progress: ['in_review'],
  in_review: ['completed', 'in_progress'],
  completed: [],
};

export const STATUS_ORDER = ['todo', 'in_progress', 'in_review', 'completed'];
// Extra moves for managers only (each needs a written reason). Disabled when STRICT_WORKFLOW=true.
const MANAGER_BACK = { in_progress: ['todo'], in_review: ['todo'] };
export const isBackward = (from, to) => STATUS_ORDER.indexOf(to) < STATUS_ORDER.indexOf(from);

/** Transitions a user may attempt (role/ownership only; dependency & subtask checks happen separately). */
export function allowedTransitions({ status, role, isAssignee, strict = false }) {
  const forward = FLOW[status].filter((to) => {
    if (status === 'in_review') return role === 'manager'; // approve / send back: manager only
    return role === 'manager' || isAssignee;
  });
  if (strict || role !== 'manager') return forward;
  return [...new Set([...forward, ...(MANAGER_BACK[status] || [])])];
}

/** True when adding `taskId -> deps` edges would create a (possibly indirect) cycle. */
export function createsCycle(taskId, depMap) {
  const start = String(taskId);
  const seen = new Set();
  const stack = (depMap.get(start) || []).map(String);
  while (stack.length) {
    const cur = stack.pop();
    if (cur === start) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const next of depMap.get(cur) || []) stack.push(String(next));
  }
  return false;
}

export const isOverdue = (task, now = new Date()) => {
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  return task.status !== 'completed' && new Date(task.dueDate) < today;
};

export const subtaskProgress = (subtasks = []) =>
  subtasks.length ? Math.round((subtasks.filter((s) => s.completed).length / subtasks.length) * 100) : 0;

export const projectProgress = (total, completed) => (total ? Math.round((completed / total) * 100) : 0);

export const projectStatus = ({ archived, total, completed }) =>
  archived ? 'Archived' : total > 0 && completed === total ? 'Completed' : 'Active';
