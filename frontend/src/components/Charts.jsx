import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, AreaChart, Area, XAxis, YAxis, CartesianGrid } from 'recharts';
import { useChartTheme } from './useChartTheme.js';
import { STATUS_META } from '../utils/format.js';

export function StatusDonut({ data, centerLabel = 'Tasks' }) {
  const c = useChartTheme();
  const total = data.reduce((s, d) => s + d.count, 0);
  if (!total) return <p className="muted small" style={{ padding: 20, textAlign: 'center' }}>No tasks to show yet.</p>;
  return (
    <div className="row wrap" style={{ justifyContent: 'center', gap: 20 }}>
      <div style={{ position: 'relative', width: 170, height: 170 }} role="img" aria-label={`Task status: ${data.map((d) => `${d.label} ${d.count}`).join(', ')}`}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="count" nameKey="label" innerRadius={55} outerRadius={80} paddingAngle={2} stroke="none">
              {data.map((d) => <Cell key={d.status} fill={c.status[d.status]} />)}
            </Pie>
            <Tooltip contentStyle={{ background: c.tooltipBg, border: `1px solid ${c.grid}`, borderRadius: 8 }} />
          </PieChart>
        </ResponsiveContainer>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', textAlign: 'center' }}>
          <div><div style={{ fontSize: '1.6rem', fontWeight: 700 }}>{total}</div><div className="xs muted">{centerLabel}</div></div>
        </div>
      </div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, minWidth: 150 }}>
        {data.map((d) => (
          <li key={d.status} className="row between small" style={{ padding: '4px 0', gap: 16 }}>
            <span className="row gap-s"><span className="dot" style={{ background: STATUS_META[d.status].color }} />{d.label}</span>
            <span className="bold">{d.count} <span className="muted xs">({Math.round((d.count / total) * 100)}%)</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TrendChart({ data, height = 220, label = 'Tasks completed' }) {
  const c = useChartTheme();
  const total = data.reduce((s, d) => s + d.count, 0);
  if (!total) return <p className="muted small" style={{ padding: 20, textAlign: 'center' }}>No completed tasks in this period.</p>;
  return (
    <div style={{ height }} role="img" aria-label={`${label} over time, ${total} in total`}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <defs><linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c.success} stopOpacity={0.35} /><stop offset="100%" stopColor={c.success} stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid stroke={c.grid} vertical={false} />
          <XAxis dataKey="date" tickFormatter={(d) => new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} tick={{ fill: c.text, fontSize: 11 }} minTickGap={24} stroke={c.grid} />
          <YAxis allowDecimals={false} tick={{ fill: c.text, fontSize: 11 }} stroke={c.grid} />
          <Tooltip contentStyle={{ background: c.tooltipBg, border: `1px solid ${c.grid}`, borderRadius: 8 }} labelFormatter={(d) => new Date(d).toLocaleDateString()} formatter={(v) => [v, label]} />
          <Area type="monotone" dataKey="count" stroke={c.success} strokeWidth={2} fill="url(#trendFill)" dot={{ r: 2.5 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
