import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ArrowRight, Radar } from 'lucide-react';
import Panel from './Panel.jsx';
import ChartTooltip from './ChartTooltip.jsx';
import { ROOM_TYPES } from '../../data/rooms.js';
import { useRooms } from '../../context/RoomContext.jsx';

export default function AvailabilityOverview() {
  const { rooms, loading, error } = useRooms();
  const total = rooms.length;
  const bookable = rooms.filter((room) => room.status === 'available').length;
  const pie = [
    { name: 'Bookable', value: bookable, fill: '#39D98A' },
    { name: 'Not bookable', value: total - bookable, fill: '#E63946' },
  ];
  const byType = ROOM_TYPES
    .map(({ value, label }) => ({ type: label, count: rooms.filter((room) => room.type === value).length }))
    .filter((item) => item.count > 0);

  return (
    <Panel
      title="ROOM CATALOGUE"
      icon={Radar}
      action={
        <Link to="/rooms" className="flex items-center gap-1 text-xs text-mute transition-colors hover:text-crimson">
          Explore <ArrowRight size={13} />
        </Link>
      }
    >
      {loading ? (
        <p role="status" className="py-12 text-center text-sm">Loading room catalogue…</p>
      ) : error ? (
        <p role="alert" className="py-12 text-center text-sm">Room catalogue unavailable: {error}</p>
      ) : !total ? (
        <p className="py-12 text-center text-sm">No rooms are published yet.</p>
      ) : (
        <>
      <div className="relative h-44">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={pie} dataKey="value" innerRadius={56} outerRadius={78} paddingAngle={3} stroke="none" startAngle={90} endAngle={-270}>
              {pie.map((p) => (
                <Cell key={p.name} fill={p.fill} fillOpacity={p.name === 'Not bookable' ? 0.55 : 1} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip unit=" rooms" />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-3xl font-bold text-ink">{bookable}</span>
          <span className="text-[0.65rem] tracking-[0.18em] text-mute">OF {total} BOOKABLE</span>
        </div>
      </div>

      <ul className="mt-5 space-y-3.5">
        {byType.map((r) => {
          const pct = Math.round((r.count / total) * 100);
          const tone = 'bg-crimson';
          return (
            <li key={r.type}>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="text-ink">{r.type}</span>
                <span>{r.count}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded bg-line">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 1, ease: 'easeOut' }}
                  className={`h-full ${tone}`}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-mute">Bookable status does not mean a time slot is free; check the server availability calendar.</p>
        </>
      )}
    </Panel>
  );
}
