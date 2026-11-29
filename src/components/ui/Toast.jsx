import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertTriangle, ShieldAlert, Info, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';

const tones = {
  success: { icon: CheckCircle2, color: 'text-ok', border: 'border-ok/40' },
  warning: { icon: AlertTriangle, color: 'text-warn', border: 'border-warn/40' },
  danger: { icon: ShieldAlert, color: 'text-crimson', border: 'border-crimson/60' },
  info: { icon: Info, color: 'text-mute', border: 'border-line' },
};

export default function ToastViewport() {
  const { toasts, removeToast } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-3">
      <AnimatePresence>
        {toasts.map((t) => {
          const { icon: Icon, color, border } = tones[t.tone] ?? tones.info;
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 40 }}
              className={`glass pointer-events-auto flex items-start gap-3 border p-4 ${border}`}
              role="status"
            >
              <Icon size={20} className={`mt-0.5 shrink-0 ${color}`} />
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-semibold text-ink">{t.title}</p>
                {t.message && <p className="mt-0.5 text-sm">{t.message}</p>}
              </div>
              <button onClick={() => removeToast(t.id)} aria-label="Dismiss" className="text-mute hover:text-ink">
                <X size={16} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
