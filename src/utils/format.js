export const firstName = (name = '') =>
  name.replace(/^(Dr|Mr|Ms|Mrs)\.?\s+/i, '').split(' ')[0];

export const initials = (name = '') => firstName(name).charAt(0).toUpperCase();

export const fmtTime = (d) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export function dayLabel(d) {
  const same = (a, b) => a.toDateString() === b.toDateString();
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  if (same(d, today)) return 'TODAY';
  if (same(d, tomorrow)) return 'TOMORROW';
  return d.toLocaleDateString('en-GB', { weekday: 'short' }).toUpperCase();
}

export function startsIn(d) {
  const ms = d.getTime() - Date.now();
  if (ms <= 0) return 'NOW';
  const h = Math.floor(ms / 3600000);
  if (h >= 24) return `${Math.floor(h / 24)}D`;
  if (h >= 1) return `${h}H`;
  return `${Math.max(1, Math.round(ms / 60000))}M`;
}
