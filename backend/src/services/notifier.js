import { Notification } from '../models/Notification.js';
import { Task } from '../models/Task.js';

// userId -> open Server-Sent-Events responses (one per browser tab)
const clients = new Map();

export function addClient(userId, res) {
  const key = String(userId);
  if (!clients.has(key)) clients.set(key, new Set());
  clients.get(key).add(res);
}
export function removeClient(userId, res) {
  const set = clients.get(String(userId));
  if (!set) return;
  set.delete(res);
  if (!set.size) clients.delete(String(userId));
}
export function pushToUser(userId, event, data) {
  for (const res of clients.get(String(userId)) || []) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/**
 * Create a notification per recipient and push it live. Never throws: a failed
 * notification must not break the action that triggered it. The actor is never notified.
 */
export async function notify({ users, actor, type, message, link, project, task, key }) {
  const actorId = actor ? String(actor._id || actor) : null;
  const ids = [...new Set((Array.isArray(users) ? users : [users]).filter(Boolean).map((u) => String(u._id || u)))].filter((id) => id !== actorId);
  for (const id of ids) {
    try {
      const doc = await Notification.create({
        user: id, actor: actorId || undefined, type, message: message.slice(0, 300), link,
        project: project?._id || project, task: task?._id || task, ...(key ? { key } : {}),
      });
      await doc.populate('actor', 'name avatar');
      pushToUser(id, 'notification', doc.toJSON());
    } catch (err) {
      if (err.code !== 11000) console.error('notify failed:', err.message); // 11000 = duplicate reminder, expected
    }
  }
}

/** After a task completes, tell the owners of tasks that no longer have open dependencies. */
export async function notifyUnblocked(doneTask, project, actor) {
  try {
    const dependents = await Task.find({ project: project._id, dependencies: doneTask._id, status: { $ne: 'completed' } }).select('title assignee dependencies').lean();
    for (const t of dependents) {
      const stillOpen = await Task.countDocuments({ _id: { $in: t.dependencies }, status: { $ne: 'completed' } });
      if (!stillOpen) await notify({ users: t.assignee, actor, type: 'task_unblocked', message: `"${t.title}" is no longer blocked and can start`, link: `/tasks/${t._id}`, project, task: t });
    }
  } catch (err) { console.error('notifyUnblocked failed:', err.message); }
}

/** Close every open stream (used on shutdown/restart so browsers reconnect cleanly). */
export function closeAllClients() {
  for (const set of clients.values()) for (const res of set) { try { res.write('event: bye\ndata: {}\n\n'); res.end(); } catch { /* already closed */ } }
  clients.clear();
}
