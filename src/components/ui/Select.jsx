import { useId } from 'react';
import { ChevronDown } from 'lucide-react';

export default function Select({ label, icon: Icon, options, error, className = '', ...props }) {
  const id = useId();
  return (
    <div className={className}>
      {label && <label htmlFor={id} className="hud-label mb-2 block">{label}</label>}
      <div className="relative">
        {Icon && <Icon size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" />}
        <select
          id={id}
          aria-invalid={!!error}
          className={`h-11 w-full appearance-none rounded-md border bg-panel pr-10 text-sm text-ink transition-colors focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson ${
            Icon ? 'pl-10' : 'pl-3.5'
          } ${error ? 'border-crimson' : 'border-line'}`}
          {...props}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <ChevronDown size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-mute" />
      </div>
      {error && <p className="mt-1.5 text-xs text-crimson">{error}</p>}
    </div>
  );
}
