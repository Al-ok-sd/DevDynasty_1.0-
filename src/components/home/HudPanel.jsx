import { motion } from 'framer-motion';
import { Badge, HudCorners, StatusIndicator } from '../ui/index.js';
import { LIVE_FEED } from '../../data/landingData.js';

export default function HudPanel({ className = '' }) {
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
        <span className="hud-label">LIVE ROOM FEED</span>
        <StatusIndicator tone="danger" pulse label="" />
      </div>
      <ul className="divide-y divide-white/5">
        {LIVE_FEED.map((r, i) => (
          <motion.li
            key={r.room}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.2 + i * 0.15 }}
            className="flex items-center justify-between gap-3 py-2.5"
          >
            <div className="min-w-0">
              <p className="truncate font-display text-sm text-ink">{r.room}</p>
              <p className="text-xs">{r.block}</p>
            </div>
            <Badge tone={r.tone}>{r.status}</Badge>
          </motion.li>
        ))}
      </ul>
    </motion.aside>
  );
}
