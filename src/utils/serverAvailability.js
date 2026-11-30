import { HOURS, hourLabel } from './time.js';

const minutes = (time) => {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
};

const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && bStart < aEnd;

export function rangeIsAvailable(data, startTime, endTime) {
  if (!data?.isBookable) return false;
  const start = minutes(startTime);
  const end = minutes(endTime);
  return data.availableSlots.some((slot) => minutes(slot.startTime) <= start && minutes(slot.endTime) >= end);
}

export function serverDaySlots(room, date, data, userBookings, now) {
  return HOURS.map((hour) => {
    const startTime = hourLabel(hour);
    const endTime = hourLabel(hour + 1);
    const start = minutes(startTime);
    const end = minutes(endTime);
    const ownBooking = userBookings.find((booking) =>
      booking.roomId === room.id &&
      booking.date === date &&
      ['pending', 'approved'].includes(booking.status) &&
      overlaps(start, end, minutes(booking.start), minutes(booking.end))
    );

    if (data?.campusToday) {
      if (date < data.campusToday) return { hour, state: 'past' };
      if (date === data.campusToday && data.campusTime && minutes(startTime) < minutes(data.campusTime)) {
        return { hour, state: 'past' };
      }
    } else if (new Date(`${date}T${startTime}:00`) <= now) {
      return { hour, state: 'past' };
    }
    if (!room || room.status !== 'available' || !data?.isBookable) return { hour, state: 'closed' };
    if (rangeIsAvailable(data, startTime, endTime)) return { hour, state: 'free' };
    if (ownBooking) return { hour, state: 'mine', booking: ownBooking };
    return { hour, state: 'busy' };
  });
}
