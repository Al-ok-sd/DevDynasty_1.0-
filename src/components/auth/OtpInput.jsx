import { useRef } from 'react';

export default function OtpInput({ value, onChange, length = 6, error = false }) {
  const refs = useRef([]);
  const latest = useRef(value); // value as of the most recent keystroke (state can lag behind focus changes)
  latest.current = value;
  const commit = (next) => {
    latest.current = next;
    onChange(next);
  };

  const handleChange = (i, e) => {
    const ch = e.target.value.replace(/\D/g, '').slice(-1);
    if (!ch) return;
    const cur = latest.current;
    commit((cur.slice(0, i) + ch + cur.slice(i + 1)).slice(0, length));
    refs.current[Math.min(i + 1, length - 1)]?.focus();
  };

  const handleKeyDown = (i, e) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const cur = latest.current;
      const idx = i < cur.length ? i : cur.length - 1;
      if (idx >= 0) {
        commit(cur.slice(0, idx) + cur.slice(idx + 1));
        refs.current[idx]?.focus();
      }
    } else if (e.key === 'ArrowLeft') refs.current[Math.max(i - 1, 0)]?.focus();
    else if (e.key === 'ArrowRight') refs.current[Math.min(i + 1, length - 1)]?.focus();
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    commit(pasted);
    refs.current[Math.min(pasted.length, length - 1)]?.focus();
  };

  return (
    <div className="flex justify-center gap-2 sm:gap-3" onPaste={handlePaste}>
      {Array.from({ length }, (_, i) => (
        <input
          key={i}
          ref={(el) => (refs.current[i] = el)}
          value={value[i] ?? ''}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onFocus={() => i > latest.current.length && refs.current[latest.current.length]?.focus()}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1}`}
          maxLength={1}
          className={`h-12 w-10 rounded-md border bg-panel text-center font-display text-xl text-ink transition-colors focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson sm:h-14 sm:w-12 ${
            error ? 'border-crimson' : 'border-line'
          }`}
        />
      ))}
    </div>
  );
}
