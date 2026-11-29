import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ArrowRight, Radar } from 'lucide-react';
import Panel from './Panel.jsx';
import ChartTooltip from './ChartTooltip.jsx';
import { AVAILABILITY } from '../../data/dashboardData.js';

const total = AVAILABILITY.reduce((s, r) => s + r.total, 0);
const free = AVAILABILITY.reduce((s, r) => s + r.free, 0);
const pie = [
  { name: 'Available', value: free, fill: '#39D98A' },
  { name: 'Occupied', value: total - free, fill: '#E63946' },
];

export default function AvailabilityOverview() {
  return (
    <Panel
      title="ROOM AVAILABILITY"
      icon={Radar}
      action={
        <Link to="/rooms" className="flex items-center gap-1 text-xs text-mute transition-colors hover:text-crimson">
          Explore <ArrowRight size={13} />
        </Link>
      }
    >
      <div className="relative h-44">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={pie} dataKey="value" innerRadius={56} outerRadius={78} paddingAngle={3} stroke="none" startAngle={90} endAngle={-270}>
              {pie.map((p) => (
                <Cell key={p.name} fill={p.fill} fillOpacity={p.name === 'Occupied' ? 0.55 : 1} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip unit=" rooms" />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-3xl font-bold text-ink">{free}</span>
          <span className="text-[0.65rem] tracking-[0.18em] text-mute">OF {total} FREE</span>
        </div>
      </div>

      <ul className="mt-5 space-y-3.5">
        {AVAILABILITY.map((r) => {
          const pct = Math.round((r.free / r.total) * 100);
          const tone = pct >= 30 ? 'bg-ok' : pct >= 15 ? 'bg-warn' : 'bg-crimson';
          return (
            <li key={r.type}>
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="text-ink">{r.type}</span>
                <span>{r.free}/{r.total} free</span>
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
    </Panel>
  );
}
