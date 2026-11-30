import { addDays, fromISO, toISO } from './time.js';

const HOUR = 3600000;
const inWindow = (l, now, ms) => now.getTime() - new Date(l.time).getTime() <= ms;

export const LEVELS = {
  LOW: { tone: 'ok', text: 'text-ok', hint: 'No significant threats detected' },
  ELEVATED: { tone: 'warn', text: 'text-warn', hint: 'Some suspicious activity' },
  HIGH: { tone: 'ember', text: 'text-ember', hint: 'Multiple warnings need review' },
  CRITICAL: { tone: 'crimson', text: 'text-crimson', hint: 'Active threats detected' },
};

// 24-hour summary + threat level
export function summarize(logs, now) {
  const recent = logs.filter((l) => inWindow(l, now, 24 * HOUR));
  const count = (tag, pred = () => true) => recent.filter((l) => l.tag === tag && pred(l)).length;
  const critical = recent.filter((l) => l.severity === 'critical');
  const warnings = recent.filter((l) => l.severity === 'warning').length;
  const score = critical.length * 3 + warnings;
  const level = score >= 15 ? 'CRITICAL' : score >= 8 ? 'HIGH' : score >= 3 ? 'ELEVATED' : 'LOW';
  return {
    level,
    score,
    logins: count('login'),
    failed: count('failed_login'),
    unauthorized: count('unauthorized'),
    suspicious: count('suspicious_booking'),
    qrDenied: count('qr', (l) => l.severity !== 'info'),
    criticalEvents: critical,
  };
}

// Successful vs failed sign-ins per day (last `days` days)
export function authTraffic(logs, now, days = 7) {
  const today = fromISO(toISO(now));
  const rows = Array.from({ length: days }, (_, i) => {
    const d = addDays(today, i - (days - 1));
    return { date: toISO(d), label: d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }), logins: 0, failed: 0 };
  });
  const idx = new Map(rows.map((r, i) => [r.date, i]));
  logs.forEach((l) => {
    const i = idx.get(toISO(new Date(l.time)));
    if (i === undefined) return;
    if (l.tag === 'login') rows[i].logins++;
    if (l.tag === 'failed_login') rows[i].failed++;
  });
  return rows;
}

export function threatsByType(logs) {
  const c = (tag, f = () => true) => logs.filter((l) => l.tag === tag && f(l)).length;
  return [
    { name: 'Failed logins', value: c('failed_login') },
    { name: 'Unauthorized access', value: c('unauthorized') },
    { name: 'Suspicious bookings', value: c('suspicious_booking') },
    { name: 'QR alerts', value: c('qr', (l) => l.severity !== 'info') },
  ].filter((d) => d.value > 0);
}

// Non-info events per hour for the last 24 hours
export function hourlyThreats(logs, now) {
  const start = new Date(now);
  start.setMinutes(0, 0, 0);
  const rows = Array.from({ length: 24 }, (_, i) => {
    const t = new Date(start.getTime() - (23 - i) * HOUR);
    return { t: t.getTime(), label: `${String(t.getHours()).padStart(2, '0')}:00`, threats: 0 };
  });
  logs.forEach((l) => {
    if (!l.tag || l.severity === 'info') return;
    const ts = new Date(l.time).getTime();
    const row = rows.find((r) => ts >= r.t && ts < r.t + HOUR);
    if (row) row.threats++;
  });
  return rows;
}

// Actors/IPs behind the most warning+ events
export function topSources(logs, limit = 5) {
  const map = new Map();
  logs.forEach((l) => {
    if (!l.tag || l.severity === 'info') return;
    const cur = map.get(l.actor) ?? { actor: l.actor, count: 0, ip: l.ip, critical: 0 };
    cur.count++;
    if (l.severity === 'critical') cur.critical++;
    map.set(l.actor, cur);
  });
  return [...map.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}
