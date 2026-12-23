import mongoose from 'mongoose';

export const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

const projectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    startDate: { type: Date, required: true },
    deadline: { type: Date, required: true },
    priority: { type: String, enum: PRIORITIES, default: 'medium' },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    archived: { type: Boolean, default: false },
    archivedAt: Date,
  },
  { timestamps: true }
);

export const Project = mongoose.model('Project', projectSchema);
