import { motion } from 'framer-motion';
import CountUp from '../home/CountUp.jsx';
import { Card } from '../ui/index.js';

const TONES = {
  crimson: { icon: 'text-crimson', bar: 'bg-crimson shadow-[0_0_8px_#E63946]' },
  ember: { icon: 'text-ember', bar: 'bg-ember shadow-[0_0_8px_#FF6B35]' },
  ok: { icon: 'text-ok', bar: 'bg-ok shadow-[0_0_8px_#39D98A]' },
  warn: { icon: 'text-warn', bar: 'bg-warn shadow-[0_0_8px_#FFB020]' },
};

export default function StatCard({ label, value, note, fill, icon: Icon, tone, index, suffix = '' }) {
  const t = TONES[tone];
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: index * 0.07 }}
    >
      <Card variant="glass" hud className="h-full">
        <div className="flex items-start justify-between gap-3">
          <span className="hud-label leading-snug">{label}</span>
          <Icon size={20} className={`shrink-0 ${t.icon}`} />
        </div>
        <p className="mt-4 font-display text-4xl font-bold text-ink sm:text-5xl">
          {typeof value === 'number' ? <CountUp to={value} suffix={suffix} /> : value}
        </p>
        <p className="mt-1 text-sm">{note}</p>
        {Number.isFinite(fill) && (
          <div className="mt-5 h-1 overflow-hidden rounded bg-line">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(100, Math.max(0, fill))}%` }}
              transition={{ duration: 1.3, ease: 'easeOut', delay: 0.2 + index * 0.07 }}
              className={`h-full ${t.bar}`}
            />
          </div>
        )}
      </Card>
    </motion.div>
  );
}
