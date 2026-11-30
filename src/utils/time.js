export const OPEN_HOUR = 8;
export const CLOSE_HOUR = 20;
export const HOURS = Array.from({ length: CLOSE_HOUR - OPEN_HOUR }, (_, i) => OPEN_HOUR + i);
export const MAX_HOURS = 4; // max booking length
export const MAX_DAYS = 30; // matches the backend's default advance-booking limit
export const DAY_MS = 86400000;

export const pad = (n) => String(n).padStart(2, '0');
export const hourLabel = (h) => `${pad(h)}:00`;
export const minuteLabel = (minutes) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
export const minutesOf = (time) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};
export const durationLabel = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return [hours && `${hours} hour${hours === 1 ? '' : 's'}`, remainder && `${remainder} minutes`].filter(Boolean).join(' ');
};
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const hourOf = (t) => parseInt(t.split(':')[0], 10);
export const stampH = (date, hour) => {
  const d = fromISO(date);
  d.setHours(hour, 0, 0, 0);
  return d;
};
export const stamp = (date, time) => {
  const [hours, minutes] = time.split(':').map(Number);
  const d = fromISO(date);
  d.setHours(hours, minutes, 0, 0);
  return d;
};
export const fmtDate = (iso, opts = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  fromISO(iso).toLocaleDateString('en-GB', opts);

// Check-in window: opens this many minutes before the booking starts and closes this many minutes after.
export const CHECKIN_GRACE_MIN = 10;
