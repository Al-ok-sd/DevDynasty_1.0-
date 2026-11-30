import { HOURS, hourLabel, stampH } from './time.js';

const ACTIVE = ['pending', 'approved'];

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rng(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic "background" occupancy (timetabled classes, other users) so rooms look lived-in.
const bgCache = new Map();
export function backgroundBlocks(room, date) {
  const key = `${room.id}|${date}`;
  if (bgCache.has(key)) return bgCache.get(key);
  const r = rng(hashStr(key));
  const last = HOURS[HOURS.length - 1] + 1;
  const blocks = [];
  let h = HOURS[0];
  while (h < last) {
    if (r() < room.busy) {
      const end = Math.min(h + 1 + Math.floor(r() * 3), last);
      blocks.push({ start: h, end, source: 'bg' });
      h = end + (r() < 0.5 ? 0 : 1);
    } else h++;
  }
  bgCache.set(key, blocks);
  return blocks;
}

export function busyBlocks(room, date, bookings, userId) {
  const own = bookings
    .filter((b) => b.roomId === room.id && b.date === date && ACTIVE.includes(b.status))
    .map((b) => ({
      start: parseInt(b.start, 10),
      end: parseInt(b.end, 10),
      source: 'booking',
      mine: b.userId === userId,
      booking: b,
    }));
  return [...backgroundBlocks(room, date), ...own];
}

// state: 'free' | 'busy' | 'mine' | 'past' | 'closed'
export function daySlots(room, date, bookings, userId, now) {
  // maintenance / unavailable rooms cannot be booked at all
  if (room.status && room.status !== 'available') return HOURS.map((hour) => ({ hour, state: 'closed' }));
  const blocks = busyBlocks(room, date, bookings, userId);
  return HOURS.map((hour) => {
    if (stampH(date, hour) <= now) return { hour, state: 'past' };
    const inBlock = (b) => hour >= b.start && hour < b.end;
    // real bookings take precedence over the background timetable so "mine" shows correctly
    const blk = blocks.find((b) => b.source === 'booking' && inBlock(b)) ?? blocks.find(inBlock);
    return { hour, state: blk ? (blk.mine ? 'mine' : 'busy') : 'free', booking: blk?.booking };
  });
}

export const freeHours = (room, date, bookings, userId, now) =>
  daySlots(room, date, bookings, userId, now).filter((s) => s.state === 'free').map((s) => s.hour);

// reason: 'closed' | 'past' | 'busy'
export function rangeCheck(room, date, s, e, bookings, userId, now) {
  if (room.status === 'maintenance') return { free: false, reason: 'maintenance' };
  if (room.status === 'unavailable') return { free: false, reason: 'offline' };
  const slots = daySlots(room, date, bookings, userId, now);
  for (let h = s; h < e; h++) {
    const slot = slots.find((x) => x.hour === h);
    if (!slot) return { free: false, conflictHour: h, reason: 'closed' };
    if (slot.state === 'past') return { free: false, conflictHour: h, reason: 'past' };
    if (slot.booking?.kind === 'academic') return { free: false, conflictHour: h, reason: 'class', label: slot.booking.label };
    if (slot.state !== 'free') return { free: false, conflictHour: h, reason: 'busy' };
  }
  return { free: true };
}

export const conflictMessage = (r) =>
  r.reason === 'class'
    ? `Conflict: a scheduled class (${r.label}) uses this room at ${hourLabel(r.conflictHour)}.`
    : r.reason === 'maintenance'
    ? 'This room is under maintenance and cannot be booked.'
    : r.reason === 'offline'
    ? 'This room is currently unavailable for booking.'
    : r.reason === 'closed'
    ? 'Outside operating hours (08:00-20:00).'
    : r.reason === 'past'
    ? 'This time has already started or passed.'
    : `Conflict: overlaps an existing booking at ${hourLabel(r.conflictHour)}.`;
