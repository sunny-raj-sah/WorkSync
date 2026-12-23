import { useState } from 'react';

export const RANGES = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['all', 'All time'], ['custom', 'Custom range']];
const iso = (d) => d.toISOString().slice(0, 10);

/** Turns the URL state (range/from/to) into API params. */
export function rangeParams(f) {
  if (f.range === 'all') return {};
  if (f.range === 'custom') return { ...(f.from ? { from: f.from } : {}), ...(f.to ? { to: f.to } : {}) };
  const to = new Date(); const from = new Date(); from.setDate(to.getDate() - (Number(f.range) - 1));
  return { from: iso(from), to: iso(to) };
}

/** Preset ranges plus a validated custom from/to. Used by both analytics pages. */
export default function DateRangeFilter({ f, setF, idPrefix = 'dr' }) {
  const [draft, setDraft] = useState({ from: f.from, to: f.to });
  const invalid = Boolean(draft.from && draft.to && draft.from > draft.to);
  return (
    <>
      <div className="field"><label htmlFor={`${idPrefix}-range`} className="xs">Date range</label>
        <select id={`${idPrefix}-range`} className="select" value={f.range} onChange={(e) => setF({ range: e.target.value })}>{RANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      {f.range === 'custom' && (
        <form className="row wrap" style={{ alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); if (!invalid) setF({ from: draft.from, to: draft.to }); }}>
          <div className="field"><label htmlFor={`${idPrefix}-from`} className="xs">From</label><input id={`${idPrefix}-from`} type="date" className="input" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></div>
          <div className="field"><label htmlFor={`${idPrefix}-to`} className="xs">To</label><input id={`${idPrefix}-to`} type="date" className="input" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></div>
          <button className="btn primary" disabled={invalid}>Apply</button>
          {invalid && <span className="err-text" role="alert">Start must be before end</span>}
        </form>)}
    </>
  );
}
