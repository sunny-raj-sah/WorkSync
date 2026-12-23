import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { notify } from './notifier.js';
import { todayStart } from './access.js';
import { dbReady } from '../config/db.js';

/** Creates "due soon" and "overdue" notifications once per task (de-duplicated by key). */
export async function runReminders() {
  const start = todayStart();
  const horizon = new Date(start.getTime() + 2 * 86400000 - 1); // today + tomorrow
  const projects = await Project.find({ archived: false }).select('name').lean();
  const names = new Map(projects.map((p) => [String(p._id), p.name]));
  const tasks = await Task.find({ project: { $in: projects.map((p) => p._id) }, status: { $ne: 'completed' }, dueDate: { $lte: horizon } })
    .select('title assignee project dueDate').limit(500).lean();
  for (const t of tasks) {
    const overdue = new Date(t.dueDate) < start;
    await notify({
      users: t.assignee, type: overdue ? 'task_overdue' : 'task_due_soon', key: `${overdue ? 'overdue' : 'due'}:${t._id}`,
      message: overdue ? `"${t.title}" is overdue (${names.get(String(t.project))})` : `"${t.title}" is due ${new Date(t.dueDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`,
      link: `/tasks/${t._id}`, project: t.project, task: t._id,
    });
  }
}

export function startReminders() {
  const run = () => (dbReady() ? runReminders() : Promise.resolve()).catch((e) => console.error('reminders failed:', e.message));
  setTimeout(run, 10_000);
  return setInterval(run, 30 * 60 * 1000);
}
