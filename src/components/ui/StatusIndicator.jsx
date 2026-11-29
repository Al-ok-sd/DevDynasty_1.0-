const dot = { success: 'bg-ok', warning: 'bg-warn', danger: 'bg-crimson' };

// Animated status light. Pulses for warning / danger by default; pass `pulse` to force it.
export default function StatusIndicator({ tone = 'success', label, pulse, className = '' }) {
  const shouldPulse = pulse ?? tone !== 'success';
  return (
    <span className={`inline-flex items-center gap-2 text-sm text-mute ${className}`}>
      <span className="relative flex h-2.5 w-2.5">
        {shouldPulse && (
          <span className={`absolute inline-flex h-full w-full rounded-full ${dot[tone]} animate-warn-pulse`} />
        )}
        <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${dot[tone]}`} />
      </span>
      {label}
    </span>
  );
}
