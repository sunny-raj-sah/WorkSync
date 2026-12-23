import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';
import { useDebounce } from '../hooks/useDebounce.js';

/**
 * Accessible combobox for lists that can grow (projects, members, tasks).
 * Typing filters the options after a short debounce; arrow keys + Enter choose, Escape closes.
 * `allLabel` adds a first "All ..." option whose value is ''.
 */
export default function SearchSelect({ id, label, value, onChange, options, allLabel, placeholder = 'Select...', emptyText = 'No matches', loading, disabled, debounce = 250, className = '', ...rest }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const dq = useDebounce(query, debounce);
  const wrap = useRef(null);
  const button = useRef(null);
  const input = useRef(null);
  const listId = useId();

  const all = useMemo(() => (allLabel ? [{ value: '', label: allLabel }, ...options] : options), [allLabel, options]);
  const shown = useMemo(() => {
    const q = dq.trim().toLowerCase();
    return q ? all.filter((o) => `${o.label} ${o.hint || ''}`.toLowerCase().includes(q)) : all;
  }, [all, dq]);
  const selected = all.find((o) => o.value === value);

  const close = () => { setOpen(false); setQuery(''); };
  const pick = (o) => { onChange(o.value); close(); button.current?.focus(); };

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (wrap.current && !wrap.current.contains(e.target)) close(); };
    document.addEventListener('mousedown', outside);
    const t = setTimeout(() => input.current?.focus(), 0);
    return () => { document.removeEventListener('mousedown', outside); clearTimeout(t); };
  }, [open]);
  useEffect(() => { setActive(0); }, [dq, open]);
  useEffect(() => { document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' }); }, [active, listId]);

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, shown.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (shown[active]) pick(shown[active]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); button.current?.focus(); }
    else if (e.key === 'Tab') close();
  };

  return (
    <div className={`ss ${className}`} ref={wrap}>
      <button ref={button} type="button" id={id} className="select ss-btn" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-label={`${label}: ${selected?.label ?? placeholder}`} disabled={disabled} onClick={() => setOpen((o) => !o)} {...rest}>
        <span className="truncate">{selected?.label ?? placeholder}</span><ChevronDown size={16} aria-hidden="true" style={{ flex: 'none' }} />
      </button>
      {open && (
        <div className="ss-pop">
          <div className="ss-search"><Search size={16} aria-hidden="true" />
            <input ref={input} className="input" type="search" aria-label={`Search ${label}`} placeholder="Type to search..." value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKey} aria-controls={listId} aria-activedescendant={shown[active] ? `${listId}-${active}` : undefined} /></div>
          <ul id={listId} role="listbox" aria-label={label} className="ss-list">
            {loading ? <li className="ss-empty">Loading...</li> : shown.length ? shown.map((o, i) => (
              <li key={o.value || '__all'} id={`${listId}-${i}`} role="option" aria-selected={o.value === value} className={`ss-opt ${i === active ? 'active' : ''}`}
                onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o)} onMouseEnter={() => setActive(i)}>
                <span className="grow truncate">{o.label}{o.hint && <span className="xs muted"> &middot; {o.hint}</span>}</span>{o.value === value && <Check size={14} aria-hidden="true" />}
              </li>)) : <li className="ss-empty">{emptyText}</li>}
          </ul>
        </div>)}
    </div>
  );
}
