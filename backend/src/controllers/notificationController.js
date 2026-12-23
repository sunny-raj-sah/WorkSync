import { Notification } from '../models/Notification.js';
import { AppError, ah } from '../utils/AppError.js';
import { isId } from '../services/access.js';
import { addClient, removeClient } from '../services/notifier.js';

export const listNotifications = ah(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 30, 100);
  const filter = { user: req.user._id };
  if (req.query.unread === 'true') filter.read = false;
  const since = req.query.since ? new Date(req.query.since) : null;
  if (since && !isNaN(since)) filter.createdAt = { $gt: since }; // used by polling clients
  const [notifications, unreadCount, total] = await Promise.all([
    Notification.find(filter).sort('-createdAt').limit(limit).populate('actor', 'name avatar').lean(),
    Notification.countDocuments({ user: req.user._id, read: false }),
    Notification.countDocuments(filter),
  ]);
  res.json({ notifications, unreadCount, hasMore: total > notifications.length });
});

export const markRead = ah(async (req, res) => {
  if (!isId(req.params.id)) throw new AppError(404, 'NOT_FOUND', 'Notification not found.');
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { read: true }, { new: true });
  if (!n) throw new AppError(404, 'NOT_FOUND', 'Notification not found.');
  res.json({ ok: true });
});

export const markAllRead = ah(async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.json({ ok: true });
});

/** Server-Sent Events: the browser keeps this open and receives notifications instantly. */
export function stream(req, res) {
  if (process.env.VERCEL) { // serverless functions cannot hold a connection open or share memory between instances
    return res.status(501).json({ error: { code: 'STREAM_UNSUPPORTED', message: 'Live streaming is not available on serverless hosting. The app polls instead.' } });
  }
  res.writeHead(200, {
    'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no',
  });
  res.write('retry: 5000\n\nevent: ready\ndata: {}\n\n');
  addClient(req.user._id, res);
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(heartbeat); removeClient(req.user._id, res); });
}

export const deleteNotification = ah(async (req, res) => {
  if (!isId(req.params.id)) throw new AppError(404, 'NOT_FOUND', 'Notification not found.');
  const r = await Notification.deleteOne({ _id: req.params.id, user: req.user._id });
  if (!r.deletedCount) throw new AppError(404, 'NOT_FOUND', 'Notification not found.');
  res.json({ ok: true });
});

export const clearRead = ah(async (req, res) => {
  const r = await Notification.deleteMany({ user: req.user._id, read: true });
  res.json({ deleted: r.deletedCount });
});
