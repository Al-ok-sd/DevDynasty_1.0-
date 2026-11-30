import { motion } from 'framer-motion';
import { ROLES } from '../../data/authData.js';

export default function RoleSelector({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="Role" className="grid gap-3 sm:grid-cols-3">
      {ROLES.map((r) => {
        const active = value === r.value;
        return (
          <motion.button
            key={r.value}
            type="button"
            role="radio"
            aria-checked={active}
            whileTap={{ scale: 0.98 }}
            onClick={() => onChange(r.value)}
            className={`rounded-md border p-3 text-left transition-all ${
              active ? 'border-crimson bg-crimson-soft shadow-glow' : 'border-line bg-panel hover:border-crimson/40'
            }`}
          >
            <r.icon size={20} className={active ? 'text-crimson' : 'text-mute'} />
            <p className="mt-2 font-display text-sm font-semibold text-ink">{r.label}</p>
            <p className="mt-0.5 text-xs leading-snug">{r.description}</p>
          </motion.button>
        );
      })}
    </div>
  );
}
