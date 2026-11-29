import { daySlots } from './availability.js';
import { effectiveStatus } from './bookings.js';
import { HOURS, addDays, fmtDate, fromISO, hourLabel, toISO } from './time.js';

// Share of bookable hours that are occupied (timetable + bookings) over the next `days` days.
export function occupancy(rooms, bookings, now, days = 7) {
  const byHour = new Map(HOURS.map((h) => [h, { busy: 0, total: 0 }]));
  const byRoom = [];
  let busyAll = 0;
  let totalAll = 0;

  rooms.filter((r) => r.status === 'available').forEach((room) => {
    let busy = 0;
    let total = 0;
    for (let d = 0; d < days; d++) {
      const date = toISO(addDays(now, d));
      daySlots(room, date, bookings, undefined, now).forEach((s) => {
        if (s.state === 'past' || s.state === 'closed') return;
        const isBusy = s.state === 'busy' || s.state === 'mine';
        total++;
        byHour.get(s.hour).total++;
        if (isBusy) {
          busy++;
          byHour.get(s.hour).busy++;
        }
      });
    }
    busyAll += busy;
    totalAll += total;
    byRoom.push({ room, name: room.name, pct: total ? Math.round((busy / total) * 100) : 0 });
  });

  return {
    overall: totalAll ? Math.round((busyAll / totalAll) * 100) : 0,
    byRoom: byRoom.sort((a, b) => b.pct - a.pct),
    byHour: HOURS.map((h) => {
      const v = byHour.get(h);
      return { hour: h, label: hourLabel(h), pct: v.total ? Math.round((v.busy / v.total) * 100) : 0 };
    }),
  };
}

// Stacked bar data for [today - back, today + fwd].
export function bookingsPerDay(bookings, now, back = 6, fwd = 7) {
  const today = fromISO(toISO(now));
  const days = Array.from({ length: back + fwd + 1 }, (_, i) => {
    const date = toISO(addDays(today, i - back));
    return { date, label: fmtDate(date, { day: 'numeric', month: 'short' }), confirmed: 0, pending: 0, closed: 0 };
  });
  const idx = new Map(days.map((d, i) => [d.date, i]));
  bookings.forEach((b) => {
    const i = idx.get(b.date);
    if (i === undefined) return;
    const s = effectiveStatus(b, now);
    if (s === 'approved' || s === 'completed') days[i].confirmed++;
    else if (s === 'pending') days[i].pending++;
    else days[i].closed++;
  });
  return days;
}

export function bookingsByType(bookings, rooms, typeLabel) {
  const map = new Map();
  bookings.forEach((b) => {
    if (b.status === 'cancelled' || b.status === 'rejected') return;
    const room = rooms.find((r) => r.id === b.roomId);
    if (!room) return;
    const label = typeLabel(room.type);
    map.set(label, (map.get(label) ?? 0) + 1);
  });
  return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

export function topRooms(bookings, rooms, limit = 5) {
  const map = new Map();
  bookings.forEach((b) => {
    if (b.status === 'cancelled' || b.status === 'rejected') return;
    map.set(b.roomId, (map.get(b.roomId) ?? 0) + 1);
  });
  return [...map.entries()]
    .map(([id, count]) => ({ room: rooms.find((r) => r.id === id), count }))
    .filter((x) => x.room)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function approvalRate(bookings) {
  const approved = bookings.filter((b) => b.status === 'approved').length;
  const rejected = bookings.filter((b) => b.status === 'rejected').length;
  return approved + rejected ? Math.round((approved / (approved + rejected)) * 100) : 0;
}
