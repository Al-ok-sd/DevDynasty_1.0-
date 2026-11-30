import { motion } from 'framer-motion';
import { ArrowRight, Building2 } from 'lucide-react';
import HeroBackdrop from './HeroBackdrop.jsx';
import HudPanel from './HudPanel.jsx';
import { Button, StatusIndicator } from '../ui/index.js';
import { useRooms } from '../../context/RoomContext.jsx';

const container = { hidden: {}, show: { transition: { staggerChildren: 0.13, delayChildren: 0.25 } } };
const item = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeOut' } },
};

export default function HeroSection() {
  const { loading, error } = useRooms();
  const status = loading ? 'ROOM SERVICE CONNECTING' : error ? 'ROOM SERVICE UNAVAILABLE' : 'ROOM SERVICE CONNECTED';

  return (
    <section className="relative isolate flex min-h-[calc(100svh-72px)] items-center overflow-hidden">
      {/* scene */}
      <div className="absolute inset-0 -z-10 lg:left-[18%]">
        <HeroBackdrop />
      </div>
      <div className="grid-floor -z-10" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-void via-void/75 to-void/10 lg:via-void/55" />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-void to-transparent" />

      <div className="container-x py-20">
        <motion.div variants={container} initial="hidden" animate="show" className="max-w-3xl">
          <motion.div
            variants={item}
            className="glass inline-flex items-center rounded-full px-4 py-2 font-display text-xs font-medium tracking-[0.14em] text-ink sm:text-sm"
          >
            <StatusIndicator tone={loading ? 'warning' : error ? 'danger' : 'success'} pulse label={status} className="text-ink" />
          </motion.div>

          <motion.h1
            variants={item}
            className="mt-7 text-4xl font-bold leading-[1.02] sm:text-5xl lg:text-6xl xl:text-7xl [text-shadow:0_0_42px_rgba(230,57,70,0.4)]"
          >
            THE FUTURE OF
            <br />
            CAMPUS SPACE
            <br />
            MANAGEMENT
          </motion.h1>

          <motion.p variants={item} className="mt-6 max-w-xl text-base sm:text-lg">
            Discover, reserve, and manage university spaces through one intelligent and secure platform.
          </motion.p>

          <motion.div variants={item} className="mt-9 flex flex-wrap items-center gap-4">
            <Button to="/login" size="lg" icon={ArrowRight} iconRight>ACCESS THE SYSTEM</Button>
            <Button to="/rooms" size="lg" variant="secondary" icon={Building2}>EXPLORE ROOMS</Button>
          </motion.div>
        </motion.div>
      </div>

      <HudPanel className="absolute bottom-16 right-8 hidden xl:block" />

      <p className="absolute bottom-6 left-4 hidden font-display text-[0.68rem] tracking-[0.22em] text-mute/80 sm:block sm:left-6 lg:left-8">
        SECTOR 07 // DHAKA, BD // 23.8103°N 90.4125°E
      </p>
    </section>
  );
}
