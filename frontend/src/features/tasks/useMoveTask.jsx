import { useCallback, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { moveTask, refreshTasks } from './tasksSlice.js';
import { toastError } from '../ui/uiSlice.js';
import { Modal } from '../../components/Modal.jsx';
import { Field, Spinner } from '../../components/ui.jsx';
import { STATUS_META, STATUSES } from '../../utils/format.js';

const idx = (s) => STATUSES.indexOf(s);

function ReasonModal({ task, to, onSubmit, onClose }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (text.trim().length < 5) return setErr('Write at least 5 characters explaining why');
    setBusy(true);
    await onSubmit(text.trim());
    setBusy(false);
  };
  return (
    <Modal title={`Move back to ${STATUS_META[to].label}`} onClose={onClose} size="sm">
      <form onSubmit={submit} className="col" noValidate>
        <p className="muted small">"{task.title}" will return to {STATUS_META[to].label}. A reason is required and is shown to the assignee as feedback. <span className="form-note">Fields marked <span className="req">*</span> are required.</span></p>
        <Field id="review-comment" label="Reason / review comment" required error={err}>
          <textarea id="review-comment" className="textarea" value={text} onChange={(e) => { setText(e.target.value); setErr(''); }} maxLength={1000} data-autofocus aria-invalid={!!err} />
        </Field>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy && <Spinner />}Move back</button>
        </div>
      </form>
    </Modal>
  );
}

/** Shared status-change logic: optimistic update, rollback on failure, screen-reader announcements. */
export function useMoveTask(onDone) {
  const dispatch = useDispatch();
  const [review, setReview] = useState(null);
  const [announce, setAnnounce] = useState('');
  const doneRef = useRef(onDone); // keep requestMove stable so memoised cards do not re-render
  doneRef.current = onDone;

  const perform = useCallback(async (task, to, comment) => {
    try {
      await dispatch(moveTask({ taskId: task._id, to, comment })).unwrap();
      setAnnounce(`${task.title} moved to ${STATUS_META[to].label}`);
      doneRef.current?.();
      dispatch(refreshTasks()); // other cards may have become unblocked
      return true;
    } catch (e) {
      dispatch(toastError(e.message || 'Could not update the task.'));
      setAnnounce(`Could not move ${task.title}. ${e.message || ''} It stays in ${STATUS_META[task.status].label}.`);
      return false;
    }
  }, [dispatch]);

  const requestMove = useCallback((task, to) => {
    if (!to || to === task.status) return;
    if (idx(to) < idx(task.status)) setReview({ task, to }); // any backward move needs a reason
    else perform(task, to);
  }, [perform]);

  const modal = review && (
    <ReasonModal task={review.task} to={review.to} onClose={() => setReview(null)}
      onSubmit={async (comment) => { const ok = await perform(review.task, review.to, comment); if (ok) setReview(null); }} />
  );
  return { requestMove, modal, announce };
}
