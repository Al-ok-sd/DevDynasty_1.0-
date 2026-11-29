import { motion } from 'framer-motion';
import { Fingerprint } from 'lucide-react';
import { HudCorners, StatusIndicator } from '../ui/index.js';

export default function AuthShell({ eyebrow, title, wide = false, children, footer }) {
  return (
    <main className="container-x flex min-h-[calc(100svh-72px)] items-center justify-center py-12">
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className={`glass glow-border relative w-full overflow-hidden p-6 sm:p-9 ${wide ? 'max-w-2xl' : 'max-w-md'}`}
      >
        <HudCorners size={16} />
        <motion.span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-crimson to-transparent"
          animate={{ opacity: [0.3, 1, 0.3] }}
          transition={{ duration: 3, repeat: Infinity }}
        />

        <header className="mb-7 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-md border border-crimson/50 bg-crimson-soft text-crimson shadow-glow">
            <Fingerprint size={28} />
          </span>
          <div className="mt-5 flex justify-center">
            <StatusIndicator tone="warning" label={eyebrow} className="font-display text-xs font-medium tracking-[0.16em] text-warn" />
          </div>
          <h1 className="mt-3 text-2xl sm:text-3xl">{title}</h1>
          <p className="hud-label mt-2">PRESIDENCY UNIVERSITY SECURITY SYSTEM</p>
        </header>

        {children}

        {footer && <div className="mt-7 border-t border-white/5 pt-5 text-center text-sm">{footer}</div>}
        <p className="mt-5 text-center text-[0.7rem] text-mute/70">
          Demo build: accounts are stored locally in this browser. Not production security.
        </p>
      </motion.div>
    </main>
  );
}
