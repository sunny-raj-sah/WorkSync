import mongoose from 'mongoose';

export const NOTIFICATION_TYPES = [
  'task_assigned', 'task_unassigned', 'task_deleted', 'status_changed', 'task_unblocked', 'comment_added',
  'member_added', 'member_removed', 'project_archived', 'project_restored', 'task_due_soon', 'task_overdue',
];

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    message: { type: String, required: true, maxlength: 300 },
    link: { type: String, default: '/projects', maxlength: 200 }, // client route to open on click
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
    read: { type: Boolean, default: false },
    key: String, // used to de-duplicate reminders
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, key: 1 }, { unique: true, partialFilterExpression: { key: { $type: 'string' } } });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 60 }); // keep 60 days

export const Notification = mongoose.model('Notification', notificationSchema);
