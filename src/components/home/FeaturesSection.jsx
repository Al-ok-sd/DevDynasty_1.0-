import { motion } from 'framer-motion';
import { Badge, Card, SectionHeading } from '../ui/index.js';
import { FEATURES } from '../../data/landingData.js';

export default function FeaturesSection() {
  return (
    <section className="container-x py-24" aria-labelledby="capabilities">
      <SectionHeading
        align="center"
        title="SYSTEM CAPABILITIES"
        subtitle="Four core systems keep every room on campus visible, secure and under control."
        className="[&_h2]:tracking-[0.12em]"
      />
      <div id="capabilities" className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((f, i) => (
          <motion.div
            key={f.title}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.5, delay: i * 0.08 }}
          >
            <Card hover className="flex h-full flex-col">
              <div className="flex items-start justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-md border border-crimson/50 bg-crimson-soft text-crimson shadow-glow">
                  <f.icon size={24} />
                </span>
                <Badge tone="success">Online</Badge>
              </div>
              <h3 className="mt-6 text-ink">{f.title}</h3>
              <p className="mt-2 text-sm">{f.text}</p>
            </Card>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
