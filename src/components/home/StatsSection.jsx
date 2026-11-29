import { motion } from 'framer-motion';
import CountUp from './CountUp.jsx';
import { Card } from '../ui/index.js';
import { STATS } from '../../data/landingData.js';

const barTone = {
  crimson: 'bg-crimson shadow-[0_0_8px_#E63946]',
  ember: 'bg-ember shadow-[0_0_8px_#FF6B35]',
  ok: 'bg-ok shadow-[0_0_8px_#39D98A]',
};
const iconTone = { crimson: 'text-crimson', ember: 'text-ember', ok: 'text-ok' };

export default function StatsSection() {
  return (
    <section className="container-x relative z-10 -mt-8" aria-label="Campus statistics">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STATS.map((s, i) => (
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
                <s.icon size={20} className={iconTone[s.tone]} />
              </div>
              <p className="mt-4 font-display text-4xl font-bold text-ink sm:text-5xl">
                <CountUp to={s.value} />
              </p>
              <p className="mt-1 text-sm">{s.sub}</p>
              <div className="mt-5 h-1 overflow-hidden rounded bg-line">
                <motion.div
                  initial={{ width: 0 }}
                  whileInView={{ width: `${s.fill}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 1.4, ease: 'easeOut', delay: 0.2 }}
                  className={`h-full ${barTone[s.tone]}`}
                />
              </div>
            </Card>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
