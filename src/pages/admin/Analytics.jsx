import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, Gauge, Trophy } from 'lucide-react';
import PageHead from '../../components/admin/PageHead.jsx';
import Panel from '../../components/dashboard/Panel.jsx';
import ChartTooltip from '../../components/dashboard/ChartTooltip.jsx';
import { Card } from '../../components/ui/index.js';
import { getRoomAnalytics } from '../../api/admin.js';

const PIE = ['#E63946', '#FF6B35', '#FFB020', '#39D98A', '#9297A1', '#8f2530', '#b4542c'];
const heat = (pct) => (pct >= 60 ? '#E63946' : pct >= 40 ? '#FF6B35' : '#39D98A');
const axis = { fill: '#9297A1', fontSize: 12 };
const roomTypeName = (type) => ({
  classroom: 'Classroom',
  laboratory: 'Laboratory',
  seminar_room: 'Seminar',
  conference_room: 'Conference',
  meeting_room: 'Meeting',
  auditorium: 'Auditorium',
  study_pod: 'Study pod',
}[type] ?? type);
const dateOnly = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export default function Analytics() {
  const [days, setDays] = useState(14);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const to = new Date();
    const from = new Date(to);
    from.setDate(from.getDate() - days + 1);
    setLoading(true);
    setError('');
    getRoomAnalytics({ dateFrom: dateOnly(from), dateTo: dateOnly(to), top: 5, page: 1, limit: 100 })
      .then((result) => { if (active) setData(result); })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [days]);

  const byType = useMemo(() => {
    const totals = new Map();
    for (const entry of data?.rooms ?? []) {
      const label = roomTypeName(entry.room.roomType);
      totals.set(label, (totals.get(label) ?? 0) + entry.bookingCount);
    }
    return [...totals].map(([name, value]) => ({ name, value })).filter((item) => item.value > 0);
  }, [data]);

  const approved = (data?.rooms ?? []).reduce((total, entry) => total + entry.byStatus.approved, 0);
  const rejected = (data?.rooms ?? []).reduce((total, entry) => total + entry.byStatus.rejected, 0);
  const approvalRate = approved + rejected ? Math.round((approved / (approved + rejected)) * 100) : 0;
  const top = data?.mostBooked ?? [];
  const metrics = [
    { label: 'ROOM UTILIZATION', value: `${data?.summary.utilizationPercent ?? 0}%`, icon: Gauge },
    { label: 'CONFIRMED BOOKINGS', value: data?.summary.bookings ?? 0, icon: BarChart3 },
    { label: 'NO-SHOW RATE', value: data?.noShows.rate == null ? '-' : `${data.noShows.rate}%`, icon: Gauge },
    { label: 'MOST BOOKED ROOM', value: top[0]?.room.name ?? '-', icon: Trophy },
  ];

  const toggle = (
    <div role="tablist" aria-label="Analysis window" className="flex rounded-md border border-line p-0.5">
      {[7, 14, 30].map((period) => (
        <button key={period} role="tab" aria-selected={days === period} onClick={() => setDays(period)}
          className={`rounded px-3 py-1 font-display text-xs tracking-wider transition-colors ${days === period ? 'bg-crimson text-white shadow-glow' : 'text-mute hover:text-ink'}`}>
          {period} DAYS
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHead title="ROOM ANALYTICS" subtitle="Server-reported booking utilization and outcomes for the selected date range.">{toggle}</PageHead>
      {error && <p role="alert" className="rounded-md border border-crimson/40 bg-crimson/10 p-3 text-sm text-ink">Could not load analytics: {error}</p>}
      {loading && <p className="text-sm">Loading server analytics...</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <Card key={metric.label} variant="glass" hud>
            <div className="flex items-start justify-between"><span className="hud-label">{metric.label}</span><metric.icon size={18} className="text-crimson" /></div>
            <p className="mt-3 break-words font-display text-2xl font-bold text-ink">{metric.value}</p>
          </Card>
        ))}
      </div>

      {data && (
        <div className="grid gap-6 xl:grid-cols-2">
          <Panel title={`UTILIZATION BY ROOM // ${days} DAYS`} icon={Gauge}>
            {data.rooms.length ? (
              <div style={{ height: Math.max(260, data.rooms.length * 34) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.rooms.map((entry) => ({ ...entry, name: entry.room.name, pct: entry.utilizationPercent }))} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} tick={axis} axisLine={false} tickLine={false} tickFormatter={(value) => `${value}%`} />
                    <YAxis type="category" dataKey="name" width={130} tick={{ ...axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTooltip unit="%" />} cursor={{ fill: 'rgba(230,57,70,0.08)' }} />
                    <Bar dataKey="pct" name="Utilization" radius={[0, 4, 4, 0]}>
                      {data.rooms.map((entry) => <Cell key={entry.room.id} fill={heat(entry.utilizationPercent)} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="py-6 text-center text-sm">No room analytics available.</p>}
          </Panel>

          <Panel title="BOOKINGS BY ROOM TYPE" icon={BarChart3}>
            {byType.length ? (
              <div className="grid items-center gap-4 sm:grid-cols-2">
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={byType} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={3} stroke="none">
                        {byType.map((item, index) => <Cell key={item.name} fill={PIE[index % PIE.length]} />)}
                      </Pie>
                      <Tooltip content={<ChartTooltip unit=" bookings" />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="space-y-2">
                  {byType.map((item, index) => (
                    <li key={item.name} className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: PIE[index % PIE.length] }} />{item.name}</span>
                      <span className="text-ink">{item.value}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : <p className="py-6 text-center text-sm">No booking data for this period.</p>}
          </Panel>

          <Panel title="MOST BOOKED ROOMS" icon={Trophy}>
            {top.length ? (
              <ol className="space-y-3">
                {top.map((entry, index) => (
                  <li key={entry.room.id} className="flex items-center gap-3 rounded-md border border-line bg-panel/60 p-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded border border-crimson/40 bg-crimson-soft font-display text-sm font-bold text-ink">{index + 1}</span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm text-ink">{entry.room.name}</p><p className="text-xs">{entry.room.building}</p></div>
                    <span className="font-display text-sm text-ink">{entry.bookingCount}</span>
                  </li>
                ))}
              </ol>
            ) : <p className="py-6 text-center text-sm">No booking data yet.</p>}
          </Panel>

          <Panel title="BOOKING APPROVAL RATE" icon={BarChart3}>
            <p className="font-display text-4xl font-bold text-ink">{approvalRate}%</p>
            <p className="mt-2 text-sm">{approved} approved and {rejected} rejected requests in the selected period.</p>
          </Panel>
        </div>
      )}
    </div>
  );
}
