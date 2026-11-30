import { motion } from 'framer-motion';
import { BadgeCheck, Building2, DoorOpen, LayoutGrid } from 'lucide-react';
import CountUp from './CountUp.jsx';
import { Card } from '../ui/index.js';
import { useRooms } from '../../context/RoomContext.jsx';

const ICONS = [DoorOpen, BadgeCheck, Building2, LayoutGrid];

export default function StatsSection() {
  const { rooms, loading, error } = useRooms();
  const stats = [
    { label: 'ROOMS IN CATALOG', value: rooms.length, detail: 'Published room records' },
    { label: 'BOOKABLE ROOMS', value: rooms.filter((room) => room.status === 'available').length, detail: 'Booking policy is checked by the server' },
    { label: 'BUILDINGS', value: new Set(rooms.map((room) => room.building).filter(Boolean)).size, detail: 'Based on published rooms' },
    { label: 'ROOM TYPES', value: new Set(rooms.map((room) => room.type).filter(Boolean)).size, detail: 'Based on published rooms' },
  ];

  return (
    <section className="container-x relative z-10 -mt-8" aria-label="Campus statistics">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.5, delay: i * 0.08 }}
          >
            <Card variant="glass" hud className="h-full">
              <div className="flex items-center justify-between">
                <span className="hud-label">{s.label}</span>
                {(() => { const Icon = ICONS[i]; return <Icon size={20} className="text-crimson" />; })()}
              </div>
              <p className="mt-4 font-display text-4xl font-bold text-ink sm:text-5xl">
                {loading || error ? '—' : <CountUp to={s.value} />}
              </p>
              <p className="mt-1 text-sm">{error ? 'Live data unavailable' : loading ? 'Loading live data…' : s.detail}</p>
            </Card>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
