import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, Clock, Gauge, PieChart as PieIcon, Trophy } from 'lucide-react';
import PageHead from '../../components/admin/PageHead.jsx';
import Panel from '../../components/dashboard/Panel.jsx';
import ChartTooltip from '../../components/dashboard/ChartTooltip.jsx';
import { Card } from '../../components/ui/index.js';
import { typeLabel } from '../../data/rooms.js';
import { useBookings } from '../../context/BookingContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { approvalRate, bookingsByType, occupancy, topRooms } from '../../utils/analytics.js';

const PIE = ['#E63946', '#FF6B35', '#FFB020', '#39D98A', '#9297A1', '#8f2530', '#b4542c'];
const heat = (pct) => (pct >= 60 ? '#E63946' : pct >= 40 ? '#FF6B35' : '#39D98A');
const axis = { fill: '#9297A1', fontSize: 12 };

export default function Analytics() {
  const { rooms } = useRooms();
  const { bookings, availability, now } = useBookings();
  const [days, setDays] = useState(7);

  const occ = useMemo(() => occupancy(rooms, availability, now, days), [rooms, availability, now, days]);
  const byType = useMemo(() => bookingsByType(bookings, rooms, typeLabel), [bookings, rooms]);
  const top = useMemo(() => topRooms(bookings, rooms), [bookings, rooms]);
  const busiest = [...occ.byHour].sort((a, b) => b.pct - a.pct)[0];

  const metrics = [
    { label: 'AVG UTILIZATION', value: `${occ.overall}%`, icon: Gauge },
    { label: 'BUSIEST HOUR', value: busiest ? `${busiest.label} (${busiest.pct}%)` : '-', icon: Clock },
    { label: 'MOST BOOKED ROOM', value: top[0]?.room.name ?? '-', icon: Trophy },
    { label: 'APPROVAL RATE', value: `${approvalRate(bookings)}%`, icon: BarChart3 },
  ];

  const toggle = (
    <div role="tablist" aria-label="Analysis window" className="flex rounded-md border border-line p-0.5">
      {[7, 14].map((d) => (
        <button key={d} role="tab" aria-selected={days === d} onClick={() => setDays(d)}
          className={`rounded px-3 py-1 font-display text-xs tracking-wider transition-colors ${days === d ? 'bg-crimson text-white shadow-glow' : 'text-mute hover:text-ink'}`}>
          {d} DAYS
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHead title="ROOM ANALYTICS" subtitle="Utilization is the share of bookable hours occupied by timetables and reservations." >{toggle}</PageHead>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((m) => (
          <Card key={m.label} variant="glass" hud>
            <div className="flex items-start justify-between"><span className="hud-label">{m.label}</span><m.icon size={18} className="text-crimson" /></div>
            <p className="mt-3 break-words font-display text-2xl font-bold text-ink">{m.value}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title={`UTILIZATION BY ROOM // NEXT ${days} DAYS`} icon={Gauge}>
          <div style={{ height: Math.max(260, occ.byRoom.length * 34) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={occ.byRoom} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={axis} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                <YAxis type="category" dataKey="name" width={130} tick={{ ...axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip unit="%" />} cursor={{ fill: 'rgba(230,57,70,0.08)' }} />
                <Bar dataKey="pct" name="Utilization" radius={[0, 4, 4, 0]}>
                  {occ.byRoom.map((r) => <Cell key={r.room.id} fill={heat(r.pct)} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="PEAK HOURS" icon={Clock}>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={occ.byHour} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="label" tick={{ ...axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={axis} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                <Tooltip content={<ChartTooltip unit="%" />} cursor={{ fill: 'rgba(230,57,70,0.08)' }} />
                <Bar dataKey="pct" name="Occupied" radius={[4, 4, 0, 0]}>
                  {occ.byHour.map((h) => <Cell key={h.hour} fill={heat(h.pct)} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs">Green under 40%, orange 40-59%, red 60% and above.</p>
        </Panel>

        <Panel title="BOOKINGS BY ROOM TYPE" icon={PieIcon}>
          <div className="grid items-center gap-4 sm:grid-cols-2">
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={byType} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={3} stroke="none">
                    {byType.map((d, i) => <Cell key={d.name} fill={PIE[i % PIE.length]} />)}
                  </Pie>
                  <Tooltip content={<ChartTooltip unit=" bookings" />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="space-y-2">
              {byType.map((d, i) => (
                <li key={d.name} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: PIE[i % PIE.length] }} />{d.name}</span>
                  <span className="text-ink">{d.value}</span>
                </li>
              ))}
            </ul>
          </div>
        </Panel>

        <Panel title="MOST BOOKED ROOMS" icon={Trophy}>
          {top.length ? (
            <ol className="space-y-3">
              {top.map((t, i) => (
                <li key={t.room.id} className="flex items-center gap-3 rounded-md border border-line bg-panel/60 p-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded border border-crimson/40 bg-crimson-soft font-display text-sm font-bold text-ink">{i + 1}</span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm text-ink">{t.room.name}</p><p className="text-xs">{t.room.building}</p></div>
                  <span className="font-display text-sm text-ink">{t.count}</span>
                </li>
              ))}
            </ol>
          ) : <p className="py-6 text-center text-sm">No booking data yet.</p>}
        </Panel>
      </div>
    </div>
  );
}
