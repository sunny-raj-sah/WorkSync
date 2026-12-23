import { Link } from 'react-router-dom';
import { Avatar } from './ui.jsx';
import { timeAgo, formatDateTime } from '../utils/format.js';

export default function ActivityFeed({ items, showProject, compact }) {
  return (
    <ul className={`timeline ${compact ? 'compact' : ''}`}>
      {items.map((a) => (
        <li key={a._id}>
          <Avatar user={a.actor} size={compact ? 28 : 32} />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="small" style={{ overflowWrap: 'anywhere' }}><strong>{a.actor?.name}</strong> {a.message}
              {showProject && a.project && <> in <Link to={`/projects/${a.project._id}`}>{a.project.name}</Link></>}
              {a.task?._id && <> &middot; <Link to={`/tasks/${a.task._id}`}>View task</Link></>}</div>
            <time className="xs muted" dateTime={a.createdAt} title={formatDateTime(a.createdAt)}>{timeAgo(a.createdAt)} &middot; {formatDateTime(a.createdAt)}</time>
          </div>
        </li>
      ))}
    </ul>
  );
}
