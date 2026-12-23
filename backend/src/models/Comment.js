import mongoose from 'mongoose';

const commentSchema = new mongoose.Schema(
  {
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', required: true, index: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    type: { type: String, enum: ['comment', 'review'], default: 'comment' },
    editedAt: Date,
  },
  { timestamps: true }
);

export const Comment = mongoose.model('Comment', commentSchema);
