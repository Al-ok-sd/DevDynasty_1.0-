const TONES = {
  default: 'hover:border-crimson/60 hover:text-ink',
  ok: 'hover:border-ok/60 hover:text-ok',
  danger: 'hover:border-crimson hover:text-crimson',
};

export default function IconButton({ icon: Icon, label, tone = 'default', ...props }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={`rounded border border-line p-1.5 text-mute transition-colors disabled:pointer-events-none disabled:opacity-30 ${TONES[tone]}`}
      {...props}
    >
      <Icon size={15} />
    </button>
  );
}
