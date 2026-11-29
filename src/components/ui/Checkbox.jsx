import { Check } from 'lucide-react';

export default function Checkbox({ label, className = '', ...props }) {
  return (
    <label className={`inline-flex cursor-pointer select-none items-center gap-2.5 text-sm text-mute ${className}`}>
      <input type="checkbox" className="peer sr-only" {...props} />
      <span className="flex h-5 w-5 items-center justify-center rounded border border-line bg-panel text-white transition-colors peer-checked:border-crimson peer-checked:bg-crimson peer-focus-visible:ring-2 peer-focus-visible:ring-crimson/60 [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100">
        <Check size={14} strokeWidth={3} />
      </span>
      {label}
    </label>
  );
}
