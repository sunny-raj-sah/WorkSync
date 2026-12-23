import { Link } from 'react-router-dom';
import { Lock, Pencil, Trash2 } from 'lucide-react';
import { Avatar, PriorityBadge, StatusBadge, ProgressBar } from './ui.jsx';
import { MoveSelect } from './KanbanBoard.jsx';
import { formatDate } from '../utils/format.js';

export default function TaskTable({ tasks, onMove, showProject, onEdit, onDelete }) {
  const actions = Boolean(onEdit || onDelete);
  return (
    <div className="card table-wrap" style={{ padding: 0 }}>
      <table>
        <caption className="sr-only">Project tasks</caption>
        <thead><tr><th scope="col">Task</th>{showProject && <th scope="col">Project</th>}<th scope="col">Status</th><th scope="col">Priority</th><th scope="col">Assignee</th><th scope="col">Due</th><th scope="col">Subtasks</th><th scope="col">Move</th>{actions && <th scope="col"><span className="sr-only">Actions</span></th>}</tr></thead>
        <tbody>
          {tasks.map((t) => (
            <tr key={t._id}>
              <td className="wrap" style={{ minWidth: 200 }}><Link to={`/tasks/${t._id}`} className="bold">{t.title}</Link>
                {t.blocked && <span className="badge b-danger" style={{ marginLeft: 8 }}><Lock size={12} aria-hidden="true" /> Blocked</span>}</td>
              {showProject && <td><Link to={`/projects/${t.project?._id}`}>{t.project?.name}</Link></td>}
              <td><StatusBadge status={t.status} /></td>
              <td><PriorityBadge priority={t.priority} /></td>
              <td><span className="row gap-s"><Avatar user={t.assignee} size={24} />{t.assignee?.name}</span></td>
              <td className={t.overdue ? 'late' : ''}>{formatDate(t.dueDate)}</td>
              <td style={{ minWidth: 110 }}>{t.subtasks.length ? <ProgressBar value={t.subtaskProgress} label={`Subtasks for ${t.title}`} /> : <span className="muted xs">None</span>}</td>
              <td><MoveSelect task={t} onMove={onMove} /></td>
              {actions && <td><span className="row gap-s">
                {onEdit && t.permissions.canEdit && <button className="icon-btn" onClick={() => onEdit(t)} aria-label={`Edit task: ${t.title}`} title="Edit"><Pencil size={16} /></button>}
                {onDelete && t.permissions.canEdit && <button className="icon-btn" onClick={() => onDelete(t)} aria-label={`Delete task: ${t.title}`} title="Delete"><Trash2 size={16} /></button>}</span></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
