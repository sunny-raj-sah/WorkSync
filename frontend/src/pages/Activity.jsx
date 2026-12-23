import { useEffect, useState } from 'react';
import { Search, History, ChevronLeft, ChevronRight, FilterX } from 'lucide-react';
import api from '../services/api.js';
import { useAsync } from '../hooks/useAsync.js';
import { useDebounce } from '../hooks/useDebounce.js';
import { useUrlState } from '../hooks/useUrlState.js';
import { Card, PageHeader, LoadingBlock, ErrorState, EmptyState } from '../components/ui.jsx';
import SearchSelect from '../components/SearchSelect.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';

const DEFAULTS = { q: '', project: '', actor: '', type: '', from: '', to: '', sort: 'newest', page: '1' };
const TYPES = [['', 'Type: All'], ['task', 'Tasks'], ['status', 'Status changes'], ['comment', 'Comments'], ['member', 'Members'], ['project', 'Project updates']];

export default function Activity() {
  const [f, setF] = useUrlState(DEFAULTS);
  const [search, setSearch] = useState(f.q);
  const dq = useDebounce(search, 400);
  useEffect(() => { if (dq !== f.q) setF({ q: dq, page: '' }); }, [dq]); // eslint-disable-line
  useEffect(() => { if (f.q !== dq) setSearch(f.q); }, [f.q]); // eslint-disable-line

  const badRange = Boolean(f.from && f.to && f.from > f.to);
  const params = {};
  Object.keys(DEFAULTS).forEach((k) => { if (f[k] && f[k] !== DEFAULTS[k]) params[k] = f[k]; });
  if (badRange) { delete params.from; delete params.to; }
  params.page = f.page;
  const key = JSON.stringify(params);
  const { data, loading, error, reload } = useAsync(async () => (await api.get('/activity', { params })).data, [key]);

  const change = (patch) => setF({ ...patch, page: '' });
  const filtered = Boolean(f.q || f.project || f.actor || f.type || f.from || f.to);
  const clear = () => { setSearch(''); setF({ q: '', project: '', actor: '', type: '', from: '', to: '', page: '' }); };
  const page = Number(f.page) || 1;

  return (
    <>
      <PageHeader title="Activity" subtitle="Everything that happened across your projects: assignments, status changes, comments and team changes." />
      <div className="toolbar" role="search">
        <div className="search"><Search size={18} aria-hidden="true" /><label className="sr-only" htmlFor="act-search">Search activity</label>
          <input id="act-search" className="input" type="search" placeholder="Search activity..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <SearchSelect id="act-proj" label="Project" value={f.project} onChange={(v) => change({ project: v })} allLabel="Project: All" options={(data?.projects || []).map((p) => ({ value: p._id, label: p.name }))} />
        <SearchSelect id="act-actor" label="Person" value={f.actor} onChange={(v) => change({ actor: v })} allLabel="Person: All" options={(data?.actors || []).map((a) => ({ value: a._id, label: a.name }))} />
        <label className="sr-only" htmlFor="act-type">Event type</label>
        <select id="act-type" className="select" value={f.type} onChange={(e) => change({ type: e.target.value })}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <label className="sr-only" htmlFor="act-sort">Sort</label>
        <select id="act-sort" className="select" value={f.sort} onChange={(e) => change({ sort: e.target.value })}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select>
      </div>
      <div className="toolbar" aria-label="Date range">
        <div className="field"><label htmlFor="act-from" className="xs">From</label><input id="act-from" type="date" className="input" value={f.from} max={f.to || undefined} onChange={(e) => change({ from: e.target.value })} /></div>
        <div className="field"><label htmlFor="act-to" className="xs">To</label><input id="act-to" type="date" className="input" value={f.to} min={f.from || undefined} onChange={(e) => change({ to: e.target.value })} /></div>
        {badRange && <span className="err-text" role="alert">Start date must be before the end date</span>}
        {filtered && <button className="btn" onClick={clear} style={{ alignSelf: 'flex-end' }}><FilterX size={16} />Clear filters</button>}
        {data && <span className="muted small" style={{ alignSelf: 'flex-end', marginLeft: 'auto' }} aria-live="polite">{data.total} event{data.total === 1 ? '' : 's'}</span>}
      </div>

      {error ? <ErrorState error={error} onRetry={reload} title="Could not load activity" />
        : !data ? <Card><LoadingBlock rows={6} label="Loading activity" /></Card>
        : !data.activity.length ? <Card><EmptyState icon={History} title={filtered ? 'No activity matches your filters' : 'No activity yet'} text={filtered ? 'Try a different search or widen the dates.' : 'Actions on your projects will appear here.'} action={filtered && <button className="btn" onClick={clear}>Clear filters</button>} /></Card>
        : <Card><div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}><ActivityFeed items={data.activity} showProject /></div></Card>}

      {data && data.pages > 1 && (
        <nav className="pager" aria-label="Pagination">
          <span className="small muted">Page {page} of {data.pages}</span>
          <div className="row"><button className="btn" disabled={page <= 1} onClick={() => setF({ page: String(page - 1) })}><ChevronLeft size={16} />Previous</button>
            <button className="btn" disabled={page >= data.pages} onClick={() => setF({ page: String(page + 1) })}>Next<ChevronRight size={16} /></button></div>
        </nav>)}
    </>
  );
}
