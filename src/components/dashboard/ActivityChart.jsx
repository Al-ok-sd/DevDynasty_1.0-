import { useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity } from 'lucide-react';
import Panel from './Panel.jsx';
import ChartTooltip from './ChartTooltip.jsx';
import { useBookings } from '../../context/BookingContext.jsx';
import { weeklySeries } from '../../utils/bookings.js';

const METRICS = {
  bookings: { label: 'BOOKINGS', name: 'Bookings', unit: '' },
  hours: { label: 'HOURS', name: 'Hours booked', unit: ' h' },
};

export default function ActivityChart() {
  const { myBookings, now } = useBookings();
  const WEEKLY = useMemo(() => weeklySeries(myBookings, now), [myBookings, now]);
  const [metric, setMetric] = useState('bookings');
  const m = METRICS[metric];
  const sum = WEEKLY.reduce((s, w) => s + w[metric], 0);

  const toggle = (
    <div role="tablist" aria-label="Chart metric" className="flex rounded-md border border-line p-0.5">
      {Object.entries(METRICS).map(([key, v]) => (
        <button
          key={key}
          role="tab"
          aria-selected={metric === key}
          onClick={() => setMetric(key)}
          className={`rounded px-3 py-1 font-display text-xs tracking-wider transition-colors ${
            metric === key ? 'bg-crimson text-white shadow-glow' : 'text-mute hover:text-ink'
          }`}
        >
          {v.label}
        </button>
      ))}
    </div>
  );

  return (
    <Panel title="BOOKING TRENDS" icon={Activity} action={toggle}>
      <p className="mb-2 text-sm">
        <span className="font-display text-2xl font-bold text-ink">{sum}</span>{' '}
        {m.name.toLowerCase()} over the last 8 weeks
      </p>
      <div className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={WEEKLY} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#E63946" stopOpacity={0.5} />
                <stop offset="100%" stopColor="#E63946" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: '#9297A1', fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: '#9297A1', fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
            <Tooltip content={<ChartTooltip unit={m.unit} />} cursor={{ stroke: '#E63946', strokeOpacity: 0.4 }} />
            <Area
              type="monotone"
              dataKey={metric}
              name={m.name}
              stroke="#E63946"
              strokeWidth={2.5}
              fill="url(#areaFill)"
              activeDot={{ r: 5, fill: '#E63946', stroke: '#F5F5F5', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}
