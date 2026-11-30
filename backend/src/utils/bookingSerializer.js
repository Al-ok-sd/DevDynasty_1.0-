import { formatDateOnly } from './dateTime.js';
import { bookingStartsAt, bookingEndsAt, bookingCheckInWindow } from '../config/bookingPolicy.js';

const idOf = (value) => (value?._id ? String(value._id) : value ? String(value) : null);
const isPopulated = (value) => Boolean(value && value._id && value.constructor?.name !== 'ObjectId');

export const toBookingResponse = (
  booking,
  { includeUser = false, includeHistoryActors = false } = {}
) => {
  const room = isPopulated(booking.roomId) && booking.roomId.name ? booking.roomId : null;
  const user = isPopulated(booking.userId) && booking.userId.fullName ? booking.userId : null;

  return {
    id: String(booking._id),
    bookingId: booking.bookingId,
    // `roomId` is the room's database id; `room.roomId` below is its human-readable code.
    roomId: idOf(booking.roomId),
    ...(room && {
      room: {
        id: String(room._id),
        roomId: room.roomId,
        name: room.name,
        building: room.building,
        floor: room.floor,
        capacity: room.capacity,
        roomType: room.roomType,
        status: room.status,
        image: room.image ?? null,
      },
    }),
    userId: idOf(booking.userId),
    ...(includeUser &&
      user && {
        user: {
          id: String(user._id),
          fullName: user.fullName,
          email: user.email,
          studentId: user.studentId ?? null,
          role: user.role,
        },
      }),
    date: formatDateOnly(new Date(booking.date)),
    startTime: booking.startTime,
    endTime: booking.endTime,
    startsAt: bookingStartsAt(booking).toISOString(),
    endsAt: bookingEndsAt(booking).toISOString(),
    purpose: booking.purpose,
    participants: booking.participants,
    status: booking.status,
    checkInStatus: booking.checkInStatus ?? (booking.checkedInAt ? 'checked_in' : 'pending'),
    checkedInAt: booking.checkedInAt ?? null,
    checkInWindow: (() => {
      const window = bookingCheckInWindow(booking);
      return { opensAt: window.opensAt.toISOString(), closesAt: window.closesAt.toISOString() };
    })(),
    approvedAt: booking.approvedAt ?? null,
    rejectedAt: booking.rejectedAt ?? null,
    rejectionReason: booking.rejectionReason ?? null,
    cancelledAt: booking.cancelledAt ?? null,
    cancellationReason: booking.cancellationReason ?? null,
    statusHistory: (booking.statusHistory ?? []).map((entry) => ({
      status: entry.status,
      changedAt: entry.changedAt,
      note: entry.note ?? null,
      ...(includeHistoryActors && { changedBy: idOf(entry.changedBy) }),
    })),
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
  };
};
