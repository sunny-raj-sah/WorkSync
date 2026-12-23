import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Lock, ListChecks, GitBranch, GripVertical, Pencil, Trash2 } from 'lucide-react';
import { Avatar, PriorityBadge } from './ui.jsx';
import { STATUSES, STATUS_META, formatDate } from '../utils/format.js';

export const MoveSelect = ({ task, onMove }) => {
  const options = task.permissions.allowedTransitions;
  if (!options.length) return null;
  return (
    <>
      <label className="sr-only" htmlFor={`move-${task._id}`}>Move "{task.title}" to another status</label>
      <select id={`move-${task._id}`} className="select move-select" value="" onChange={(e) => onMove(task, e.target.value)}>
        <option value="">Move to...</option>
        {options.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
      </select>
    </>
  );
};

const TaskCard = memo(function TaskCard({ task, onMove, onEdit, onDelete, onDragStart, onDragEnd, dragging }) {
  const draggable = task.permissions.allowedTransitions.length > 0;
  const subs = task.subtasks || [];
  return (
    <article className={`tcard ${task.blocked ? 'blocked' : ''} ${task.status === 'completed' ? 'done' : ''} ${dragging ? 'dragging' : ''}`}
      draggable={draggable} onDragStart={(e) => { e.dataTransfer.setData('text/plain', task._id); e.dataTransfer.effectAllowed = 'move'; onDragStart(task); }} onDragEnd={onDragEnd}
      aria-busy={task.pending || undefined}>
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <Link className="title" to={`/tasks/${task._id}`}>{task.title}</Link>
        <div className="tcard-actions">
          {onEdit && task.permissions.canEdit && <button className="icon-btn" onClick={() => onEdit(task)} aria-label={`Edit task: ${task.title}`} title="Edit"><Pencil size={15} /></button>}
          {onDelete && task.permissions.canEdit && <button className="icon-btn" onClick={() => onDelete(task)} aria-label={`Delete task: ${task.title}`} title="Delete"><Trash2 size={15} /></button>}
          {draggable && <GripVertical size={16} color="var(--muted)" aria-hidden="true" style={{ alignSelf: 'center' }} />}
        </div>
      </div>
      <div className="row wrap gap-s">
        <PriorityBadge priority={task.priority} />
        {task.blocked && <span className="badge b-danger"><Lock size={12} aria-hidden="true" /> Blocked</span>}
        {task.overdue && <span className="badge b-danger">Overdue</span>}
      </div>
      {task.blocked && <p className="xs late" style={{ margin: 0 }}>Waiting on: {task.dependencies.filter((d) => d.status !== 'completed').map((d) => d.title).join(', ')}</p>}
      <div className="meta-line">
        <span className={task.overdue ? 'late' : ''}><Calendar size={14} aria-hidden="true" />{formatDate(task.dueDate)}</span>
        {subs.length > 0 && <span title="Subtasks completed"><ListChecks size={14} aria-hidden="true" />{subs.filter((s) => s.completed).length}/{subs.length}</span>}
        {task.dependencies.length > 0 && <span title="Dependencies"><GitBranch size={14} aria-hidden="true" />{task.dependencies.length}</span>}
      </div>
      <div className="row between">
        <span className="row gap-s"><Avatar user={task.assignee} size={24} /><span className="xs muted truncate" style={{ maxWidth: 110 }}>{task.assignee?.name}</span></span>
        <MoveSelect task={task} onMove={onMove} />
      </div>
    </article>
  );
});

export default function KanbanBoard({ tasks, onMove, onEdit, onDelete }) {
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const canDrop = (to) => drag && drag.permissions.allowedTransitions.includes(to);

  return (
    <div className="board" role="list" aria-label="Kanban board">
      {STATUSES.map((status) => {
        const items = tasks.filter((t) => t.status === status);
        return (
          <section key={status} role="listitem" aria-label={`${STATUS_META[status].label}, ${items.length} tasks`}
            className={`column ${over === status ? (canDrop(status) ? 'over' : 'deny') : ''}`}
            onDragOver={(e) => { if (canDrop(status)) { e.preventDefault(); setOver(status); } else if (drag) setOver(status); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); }}
            onDrop={(e) => { e.preventDefault(); const t = drag; setOver(null); setDrag(null); if (t && canDrop(status)) onMove(t, status); }}>
            <div className="col-head"><span className="row gap-s"><span className="dot" style={{ background: STATUS_META[status].color }} />{STATUS_META[status].label}</span><span className="badge">{items.length}</span></div>
            {items.map((t) => <TaskCard key={t._id} task={t} onMove={onMove} onEdit={onEdit} onDelete={onDelete} dragging={drag?._id === t._id} onDragStart={setDrag} onDragEnd={() => { setDrag(null); setOver(null); }} />)}
            {!items.length && <p className="xs muted" style={{ textAlign: 'center', padding: 16 }}>No tasks here</p>}
          </section>
        );
      })}
    </div>
  );
}
