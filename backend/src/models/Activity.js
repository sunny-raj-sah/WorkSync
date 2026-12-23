import mongoose from 'mongoose';

const activitySchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', index: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: {
      type: String,
      enum: ['project_created', 'project_updated', 'project_archived', 'project_restored', 'member_added', 'member_removed',
        'task_created', 'task_updated', 'task_deleted', 'assignment_changed', 'status_changed', 'comment_added', 'subtask_changed'],
      required: true,
    },
    message: { type: String, required: true, maxlength: 400 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
activitySchema.index({ project: 1, createdAt: -1 });

export const Activity = mongoose.model('Activity', activitySchema);
