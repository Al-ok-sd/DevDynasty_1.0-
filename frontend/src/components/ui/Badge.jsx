const tones = {
  success: 'text-ok border-ok/40 bg-ok/10',
  warning: 'text-warn border-warn/40 bg-warn/10',
  danger: 'text-crimson border-crimson/50 bg-crimson/10',
  neutral: 'text-mute border-line bg-white/5',
};

export default function Badge({ tone = 'neutral', icon: Icon, className = '', children }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-display text-xs font-medium tracking-wide ${tones[tone]} ${className}`}
    >
      {Icon && <Icon size={12} />}
      {children}
    </span>
  );
}
