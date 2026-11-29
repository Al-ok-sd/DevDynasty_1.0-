import { Check, X } from 'lucide-react';
import { PASSWORD_CHECKS, scorePassword } from '../../utils/validators.js';

const LEVELS = [
  { label: 'WEAK', bar: 'bg-crimson', text: 'text-crimson' },
  { label: 'WEAK', bar: 'bg-crimson', text: 'text-crimson' },
  { label: 'FAIR', bar: 'bg-ember', text: 'text-ember' },
  { label: 'GOOD', bar: 'bg-warn', text: 'text-warn' },
  { label: 'STRONG', bar: 'bg-ok', text: 'text-ok' },
];

export default function PasswordStrength({ password }) {
  if (!password) return null;
  const score = scorePassword(password);
  const lvl = LEVELS[score];
  return (
    <div className="mt-1" aria-live="polite">
      <div className="flex items-center gap-1.5">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i <= score ? lvl.bar : 'bg-line'}`} />
        ))}
        <span className={`ml-2 w-16 text-right font-display text-xs tracking-widest ${lvl.text}`}>{lvl.label}</span>
      </div>
      <ul className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1">
        {PASSWORD_CHECKS.map((c) => {
          const ok = c.test(password);
          return (
            <li key={c.key} className={`flex items-center gap-1.5 text-xs ${ok ? 'text-ok' : 'text-mute'}`}>
              {ok ? <Check size={12} /> : <X size={12} />}
              {c.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
