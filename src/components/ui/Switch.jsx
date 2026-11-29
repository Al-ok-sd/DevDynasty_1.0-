export default function Switch({ checked, onChange, label, description, tone = 'crimson' }) {
  const on = tone === 'ok' ? 'bg-ok' : 'bg-crimson';
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="min-w-0">
        <p className="font-display text-sm text-ink">{label}</p>
        {description && <p className="mt-0.5 text-xs">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full border border-line transition-colors ${checked ? `${on} border-transparent shadow-glow` : 'bg-panel'}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
    </div>
  );
}
