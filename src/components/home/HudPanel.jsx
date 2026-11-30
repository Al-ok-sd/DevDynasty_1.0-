import { motion } from 'framer-motion';
import { Badge, HudCorners, StatusIndicator } from '../ui/index.js';
import { useRooms } from '../../context/RoomContext.jsx';

export default function HudPanel({ className = '' }) {
  const { rooms, loading, error } = useRooms();
  const feed = rooms.slice(0, 4);

  return (
    <motion.aside
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.9, duration: 0.7, ease: 'easeOut' }}
      className={`glass w-72 p-4 ${className}`}
      aria-label="Live room feed"
    >
      <HudCorners />
      <div className="mb-3 flex items-center justify-between">
        <span className="hud-label">ROOM CATALOG</span>
        <StatusIndicator tone={loading ? 'warning' : error ? 'danger' : 'success'} pulse label="" />
      </div>
      <ul className="divide-y divide-white/5">
        {feed.map((r, i) => (
          <motion.li
            key={r.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.2 + i * 0.15 }}
            className="flex items-center justify-between gap-3 py-2.5"
          >
            <div className="min-w-0">
              <p className="truncate font-display text-sm text-ink">{r.name}</p>
              <p className="text-xs">{r.building}</p>
            </div>
            <Badge tone={r.status === 'available' ? 'success' : 'warning'}>
              {r.status === 'available' ? 'Bookable' : r.status === 'maintenance' ? 'Maintenance' : 'Unavailable'}
            </Badge>
          </motion.li>
        ))}
        {!loading && !error && !feed.length && <li className="py-4 text-xs text-mute">No rooms are published yet.</li>}
        {error && <li role="status" className="py-4 text-xs text-mute">Room data is unavailable.</li>}
        {loading && <li role="status" className="py-4 text-xs text-mute">Loading room data…</li>}
      </ul>
    </motion.aside>
  );
}
