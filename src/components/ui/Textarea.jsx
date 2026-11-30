import { useId } from 'react';

export default function Textarea({ label, error, hint, className = '', ...props }) {
  const id = useId();
  return (
    <div className={className}>
      {label && <label htmlFor={id} className="hud-label mb-2 block">{label}</label>}
      <textarea
        id={id}
        rows={3}
        aria-invalid={!!error}
        className={`w-full rounded-md border bg-panel px-3.5 py-2.5 text-sm text-ink placeholder:text-mute/60 focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson ${error ? 'border-crimson' : 'border-line'}`}
        {...props}
      />
      {(error || hint) && <p className={`mt-1.5 text-xs ${error ? 'text-crimson' : 'text-mute'}`}>{error || hint}</p>}
    </div>
  );
}
