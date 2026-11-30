import Room from '../models/Room.js';
import Booking, { ACTIVE_BOOKING_STATUSES } from '../models/Booking.js';
import ApiError from '../utils/ApiError.js';
import { applyTransition } from './booking.service.js';
import { sendBookingCancelledEmail } from './email.service.js';
import { bookingEndsAt } from '../config/bookingPolicy.js';
import { getLocalToday, parseDateOnly } from '../utils/dateTime.js';
import { buildPagination } from '../utils/pagination.js';
import { logSecurityEvent } from '../utils/securityLogger.js';
import { countUpcomingRoomClasses, withRoomReservationGuard } from './academic.service.js';

const BATCH_LIMIT = 1000;

const notFound = () => new ApiError(404, 'Room not found', null, 'ROOM_NOT_FOUND');

// Bookings that a maintenance period would affect: pending/approved, from today (until the expected end date, if given).
const affectedFilter = (roomObjectId, until) => ({
  roomId: roomObjectId,
  status: { $in: ACTIVE_BOOKING_STATUSES },
  date: { $gte: getLocalToday(), ...(until && { $lte: parseDateOnly(until) }) },
});

// ---------------------------------------------------------- view affected
export const listAffectedBookings = async (roomId, q) => {
  const room = await Room.findById(roomId);
  if (!room) throw notFound();

  const page = q.page ?? 1;
  const limit = q.limit ?? 20;
  const filter = affectedFilter(room._id, q.until);

  const [bookings, total, byStatus] = await Promise.all([
    Booking.find(filter)
      .sort({ date: 1, startTime: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('userId', 'fullName email studentId role')
      .lean(),
    Booking.countDocuments(filter),
    Booking.aggregate([{ $match: filter }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const count = (status) => byStatus.find((row) => row._id === status)?.count ?? 0;
  return {
    room,
    bookings,
    summary: { total, pending: count('pending'), approved: count('approved') },
    pagination: buildPagination(page, limit, total),
  };
};

// -------------------------------------------------------- cancel affected
// Cancels each affected booking through the same atomic transition used everywhere else, so slots are
// released, QR passes revoked and history recorded. Bookings that are already checked in or over are skipped.
const cancelAffectedBookings = async (room, until, admin, reason) => {
  const bookings = await Booking.find(affectedFilter(room._id, until))
    .sort({ date: 1, startTime: 1 })
    .limit(BATCH_LIMIT)
    .populate('userId', 'fullName email');

  const cancelledReason = reason || 'Room under maintenance';
  const cancelled = [];
  let skipped = 0;
  const now = new Date();

  for (const booking of bookings) {
    if (booking.checkedInAt || bookingEndsAt(booking) <= now) {
      skipped += 1;
      continue;
    }
    const updated = await applyTransition({
      id: booking._id,
      fromStatuses: ACTIVE_BOOKING_STATUSES,
      toStatus: 'cancelled',
      actorId: admin._id,
      note: `Cancelled by administrator: ${cancelledReason}`.slice(0, 300),
      extraFilter: { checkedInAt: null },
      extraSet: { cancelledBy: admin._id, cancelledAt: now, cancellationReason: cancelledReason.slice(0, 300) },
      releaseSlots: true,
    });
    if (updated) cancelled.push(booking);
    else skipped += 1; // changed by someone else meanwhile
  }

  // Owners are told, so nothing is cancelled silently. Email problems never undo a cancellation.
  await Promise.allSettled(
    cancelled
      .filter((booking) => booking.userId?.email)
      .map((booking) =>
        sendBookingCancelledEmail(booking.userId, {
          bookingCode: booking.bookingId,
          roomName: room.name,
          date: booking.date.toISOString().slice(0, 10),
          startTime: booking.startTime,
          endTime: booking.endTime,
          reason: cancelledReason,
        })
      )
  );

  return { cancelled: cancelled.length, skipped, truncated: bookings.length === BATCH_LIMIT };
};

// ---------------------------------------------------------------- set state
export const setRoomMaintenance = (roomId, input, admin, req) => withRoomReservationGuard(async () => {
  const room = await Room.findById(roomId);
  if (!room) throw notFound();

  return input.status === 'maintenance'
    ? startMaintenance(room, input, admin, req)
    : endMaintenance(room, admin, req);
});

const startMaintenance = async (room, { bookingAction, reason, until }, admin, req) => {
  if (room.status === 'inactive') {
    throw new ApiError(409, 'Inactive rooms cannot be placed under maintenance', null, 'ROOM_INACTIVE');
  }
  if (until && parseDateOnly(until) < getLocalToday()) {
    throw new ApiError(400, 'until cannot be in the past', null, 'INVALID_DATE');
  }

  const alreadyInMaintenance = room.status === 'maintenance';
  const affectedClasses = await countUpcomingRoomClasses(room._id, until);
  if (affectedClasses > 0) {
    throw new ApiError(
      409,
      `This room has ${affectedClasses} upcoming academic class(es) during the maintenance period. Reschedule or cancel them first.`,
      { affectedClasses },
      'AFFECTED_CLASSES_REQUIRE_DECISION'
    );
  }
  const affectedCount = await Booking.countDocuments(affectedFilter(room._id, until));

  // The key rule: an admin must consciously decide what happens to existing bookings.
  if (!alreadyInMaintenance && affectedCount > 0 && !bookingAction) {
    throw new ApiError(
      409,
      `This room has ${affectedCount} upcoming booking(s). Set bookingAction to "cancel" (owners are notified) or "keep" (bookings stay but cannot be used while the room is under maintenance).`,
      { affectedBookings: affectedCount },
      'AFFECTED_BOOKINGS_REQUIRE_DECISION'
    );
  }

  // 1. Close the room first, so no new booking can be created or approved while we deal with the old ones.
  const now = new Date();
  const $set = { status: 'maintenance' };
  if (!alreadyInMaintenance) $set.maintenanceSince = now;
  if (until) $set.maintenanceUntil = parseDateOnly(until);
  if (reason !== undefined) $set.maintenanceNote = reason || null;

  const updatedRoom = await Room.findOneAndUpdate(
    { _id: room._id, status: room.status },
    { $set },
    { new: true }
  );
  if (!updatedRoom) {
    throw new ApiError(409, 'The room was changed by someone else. Please refresh.', null, 'STATE_CHANGED');
  }

  // 2. Apply the admin's decision.
  const affected = { found: affectedCount, cancelled: 0, skipped: 0, keptForReview: 0 };
  if (bookingAction === 'cancel' && affectedCount > 0) {
    const result = await cancelAffectedBookings(updatedRoom, until, admin, reason);
    affected.cancelled = result.cancelled;
    affected.skipped = result.skipped;
    if (result.truncated) affected.note = `Only the first ${BATCH_LIMIT} bookings were processed; run again to continue.`;
  } else if (bookingAction === 'keep') {
    affected.keptForReview = affectedCount;
  }

  await logSecurityEvent({
    req,
    userId: admin._id,
    action: 'room_maintenance_started',
    description:
      `Room ${updatedRoom.roomId} set to maintenance (${alreadyInMaintenance ? 'updated, ' : ''}` +
      `bookingAction=${bookingAction ?? 'none'}, affected=${affectedCount}, cancelled=${affected.cancelled}, kept=${affected.keptForReview})`,
    status: affected.keptForReview > 0 ? 'warning' : 'success',
  });

  return { room: updatedRoom, affected };
};

const endMaintenance = async (room, admin, req) => {
  if (room.status !== 'maintenance') {
    throw new ApiError(
      409,
      room.status === 'inactive'
        ? 'Inactive rooms must be reactivated through the room update endpoint'
        : 'The room is not under maintenance',
      null,
      room.status === 'inactive' ? 'ROOM_INACTIVE' : 'NOT_IN_MAINTENANCE'
    );
  }

  const updatedRoom = await Room.findOneAndUpdate(
    { _id: room._id, status: 'maintenance' },
    { $set: { status: 'available', maintenanceSince: null, maintenanceUntil: null, maintenanceNote: null } },
    { new: true }
  );
  if (!updatedRoom) {
    throw new ApiError(409, 'The room was changed by someone else. Please refresh.', null, 'STATE_CHANGED');
  }

  // Bookings that were kept during maintenance become usable again; cancelled ones stay cancelled.
  const restoredBookings = await Booking.countDocuments(affectedFilter(room._id));

  await logSecurityEvent({
    req,
    userId: admin._id,
    action: 'room_maintenance_ended',
    description: `Room ${updatedRoom.roomId} restored to available (${restoredBookings} upcoming booking(s) remain)`,
  });

  return { room: updatedRoom, upcomingBookings: restoredBookings };
};
