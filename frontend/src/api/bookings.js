import { api } from './client.js';

export function mapBooking(booking) {
  return {
    ...booking,
    bookingId: booking.bookingId,
    roomId: booking.roomId,
    userName: booking.user?.fullName ?? null,
    studentId: booking.user?.studentId ?? '',
    start: booking.startTime,
    end: booking.endTime,
    note: booking.rejectionReason ?? booking.cancellationReason ?? '',
    eff: booking.status,
  };
}

export const listMyBookings = async (query = {}) => {
  const first = (await api('/bookings/my-bookings', { query: { ...query, page: 1, limit: 50 } })).data;
  const bookings = [...first.bookings];
  for (let page = 2; page <= first.pagination.totalPages; page += 1) {
    const result = (await api('/bookings/my-bookings', { query: { ...query, page, limit: 50 } })).data;
    bookings.push(...result.bookings);
  }
  return { bookings: bookings.map(mapBooking), pagination: first.pagination };
};

export const listAllBookings = async (query = {}) => {
  const first = (await api('/admin/bookings', { query: { ...query, page: 1, limit: 50 } })).data;
  const bookings = [...first.bookings];
  for (let page = 2; page <= first.pagination.totalPages; page += 1) {
    const result = (await api('/admin/bookings', { query: { ...query, page, limit: 50 } })).data;
    bookings.push(...result.bookings);
  }
  return { bookings: bookings.map(mapBooking), pagination: first.pagination };
};

export const createBooking = async ({ roomId, date, start, end, purpose, participants }) =>
  mapBooking((await api('/bookings', {
    method: 'POST',
    body: { roomId, date, startTime: start, endTime: end, purpose, participants: Number(participants) },
  })).data.booking);

export const cancelBooking = async (id, reason) =>
  mapBooking((await api(`/bookings/${encodeURIComponent(id)}/cancel`, {
    method: 'PATCH',
    body: reason ? { reason } : {},
  })).data.booking);

export const decideBooking = async (id, decision, reason) =>
  mapBooking((await api(`/bookings/${encodeURIComponent(id)}/${decision}`, {
    method: 'PATCH',
    body: reason ? { reason } : {},
  })).data.booking);

export const identifyRoom = async (roomToken) => api('/qr/identify-room', {
  method: 'POST',
  body: { roomToken },
});

export const getEligibleBooking = async (roomToken) => api('/qr/eligible-booking', {
  query: { roomToken },
});

export const confirmCheckIn = async (roomToken, bookingId) => api('/qr/check-in', {
  method: 'POST',
  body: { roomToken, bookingId },
});
