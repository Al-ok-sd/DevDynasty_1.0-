// Pure helpers for "HH:mm" time math. No configuration or database access.

export const toMinutes = (time) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

export const toTimeString = (totalMinutes) =>
  `${String(Math.floor(totalMinutes / 60)).padStart(2, '0')}:${String(totalMinutes % 60).padStart(2, '0')}`;

/**
 * Returns the free gaps between bookings inside [fromMinute, toMinute].
 * @param {Array<{startTime: string, endTime: string}>} bookings may overlap and be unsorted
 * @returns {Array<{startTime: string, endTime: string}>}
 */
export const computeFreeSlots = (bookings, fromMinute, toMinute) => {
  const intervals = bookings
    .map((b) => ({ start: toMinutes(b.startTime), end: toMinutes(b.endTime) }))
    .sort((a, b) => a.start - b.start);

  const free = [];
  let cursor = fromMinute;

  for (const { start, end } of intervals) {
    if (cursor >= toMinute) break;
    const gapEnd = Math.min(start, toMinute);
    if (gapEnd > cursor) free.push({ startTime: toTimeString(cursor), endTime: toTimeString(gapEnd) });
    cursor = Math.max(cursor, end);
  }

  if (cursor < toMinute) free.push({ startTime: toTimeString(cursor), endTime: toTimeString(toMinute) });
  return free;
};
