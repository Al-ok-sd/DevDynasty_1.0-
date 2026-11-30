import mongoose from 'mongoose';
import env from '../config/env.js';
import { checkBookingWindow, bookingStartsAt } from '../config/bookingPolicy.js';
import Booking, { ACTIVE_BOOKING_STATUSES } from '../models/Booking.js';
import BookingSlot from '../models/BookingSlot.js';
import Room from '../models/Room.js';
import ApiError from '../utils/ApiError.js';
import { listSlotStarts } from '../utils/bookingPolicy.js';
import { parseDateOnly } from '../utils/dateTime.js';
import { buildPagination } from '../utils/pagination.js';
import { escapeRegex } from '../utils/regex.js';
import { runInTransaction, withSession } from '../utils/transaction.js';
import { logSecurityEvent } from '../utils/securityLogger.js';
import { findRoomAcademicConflict, withRoomReservationGuard } from './academic.service.js';

export const ROOM_FIELDS = 'name roomId building floor capacity roomType status image';
const USER_FIELDS = 'fullName email studentId role';

const isAdmin = (user) => user?.role === 'admin';
const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);

const notFound = () => new ApiError(404, 'Booking not found', null, 'BOOKING_NOT_FOUND');

const isDuplicateKeyError = (error) =>
  error?.code === 11000 ||
  error?.cause?.code === 11000 ||
  Boolean(error?.writeErrors?.some((e) => e.code === 11000));

const slotConflictError = () =>
  new ApiError(409, 'This room is already booked for part or all of the requested time', null, 'SLOT_CONFLICT');

// ------------------------------------------------------------------ policy
// Approval rules are configuration (BOOKING_AUTO_APPROVE_ROLES), not hard-coded.
const initialStatusFor = (role, room) =>
  !room.requiresApproval && env.booking.autoApproveRoles.includes(role) ? 'approved' : 'pending';

// ------------------------------------------------- the reservation mechanism
/**
 * Claims every slot of the booking and creates the booking as ONE unit.
 *
 * Safety comes from the unique index on BookingSlot (roomId, date, slot): if any slot is already
 * claimed, the insert fails with a duplicate-key error and no booking is created, even when many
 * requests arrive at the same instant. With transactions the claim and the booking commit or
 * roll back together. Without transactions (standalone MongoDB) the unique index still prevents
 * double booking and we clean up our own partial claims explicitly.
 */
const createWithClaims = async ({ bookingDoc, slotDocs }) =>
  runInTransaction(async (session) => {
    try {
      try {
        await BookingSlot.insertMany(slotDocs, { ordered: true, ...withSession(session) });
      } catch (error) {
        if (isDuplicateKeyError(error)) throw slotConflictError();
        throw error;
      }
      const [booking] = await Booking.create([bookingDoc], withSession(session));
      return booking;
    } catch (error) {
      if (!session) await BookingSlot.deleteMany({ bookingId: bookingDoc._id }); // compensation
      throw error;
    }
  });

/**
 * Atomically moves a booking to a new status ONLY if it is currently in one of fromStatuses,
 * appends to its history, and (optionally) releases its slots. Returns null if the booking was
 * not in an allowed state (someone else changed it first).
 */
export const applyTransition = async ({
  id,
  fromStatuses,
  toStatus,
  actorId = null,
  note = null,
  extraSet = {},
  extraFilter = {},
  releaseSlots = false,
}) =>
  runInTransaction(async (session) => {
    const update = {
      $set: { status: toStatus, ...extraSet },
      $push: { statusHistory: { status: toStatus, changedAt: new Date(), changedBy: actorId, note } },
    };

    const booking = await Booking.findOneAndUpdate(
      { _id: id, status: { $in: fromStatuses }, ...extraFilter },
      update,
      { new: true, ...withSession(session) }
    );
    if (!booking) return null;

    if (releaseSlots) {
      await BookingSlot.deleteMany({ bookingId: booking._id }, withSession(session));
    }
    return booking;
  });

const populateForResponse = (booking) => booking.populate('roomId', ROOM_FIELDS);

// ------------------------------------------------------------------- create
export const createBooking = (data, user, req) => withRoomReservationGuard(async () => {
  // 1. Room must exist and be bookable. Nothing from the client's "availability" view is trusted.
  const room = await Room.findById(data.roomId);
  if (!room || (!isAdmin(user) && room.status === 'inactive')) {
    throw new ApiError(404, 'Room not found', null, 'ROOM_NOT_FOUND');
  }
  if (room.status !== 'available') {
    throw new ApiError(
      409,
      room.status === 'maintenance'
        ? 'This room is under maintenance and cannot be booked'
        : 'This room is inactive and cannot be booked',
      null,
      'ROOM_NOT_BOOKABLE'
    );
  }

  // 2. Date and time rules (alignment, duration, operating hours, not in the past, advance limit).
  const date = parseDateOnly(data.date);
  const problem = checkBookingWindow({ date, startTime: data.startTime, endTime: data.endTime });
  if (problem) throw new ApiError(400, problem.message, null, problem.code);

  // 3. Capacity.
  if (data.participants > room.capacity) {
    throw new ApiError(
      400,
      `Participants (${data.participants}) exceed the room capacity (${room.capacity})`,
      null,
      'CAPACITY_EXCEEDED'
    );
  }

  const academicConflict = await findRoomAcademicConflict(room._id, date, data.startTime, data.endTime);
  if (academicConflict) {
    throw new ApiError(
      409,
      `This time conflicts with an academic class (${academicConflict.courseCode})`,
      { date: academicConflict.date, startTime: academicConflict.startTime, endTime: academicConflict.endTime },
      'ACADEMIC_CONFLICT'
    );
  }

  // 4. Initial status from the configurable approval policy.
  const status = initialStatusFor(user.role, room);
  const now = new Date();
  const bookingObjectId = new mongoose.Types.ObjectId();

  const bookingDoc = {
    _id: bookingObjectId,
    userId: user._id,
    roomId: room._id,
    date,
    startTime: data.startTime,
    endTime: data.endTime,
    purpose: data.purpose,
    participants: data.participants,
    status,
    statusHistory: [
      {
        status,
        changedAt: now,
        changedBy: status === 'approved' ? null : user._id,
        note:
          status === 'approved'
            ? `Auto-approved by policy (role: ${user.role})`
            : 'Booking request submitted',
      },
    ],
    ...(status === 'approved' && { approvedAt: now }),
  };

  const slotDocs = listSlotStarts(data.startTime, data.endTime, env.booking.slotMinutes).map((slot) => ({
    roomId: room._id,
    date,
    slot,
    bookingId: bookingObjectId,
  }));

  // 5. Claim the slots and create the booking (concurrency-safe).
  const booking = await createWithClaims({ bookingDoc, slotDocs });

  await logSecurityEvent({
    req,
    userId: user._id,
    action: 'booking_created',
    description: `Booking ${booking.bookingId} created for room ${room.roomId} on ${data.date} ${data.startTime}-${data.endTime} (${status})`,
  });

  return populateForResponse(booking);
});

// ------------------------------------------------------------------- lists
const buildFilter = (q, base = {}) => {
  const filter = { ...base };

  if (q.status?.length) filter.status = { $in: q.status };

  if (q.date) {
    filter.date = parseDateOnly(q.date);
  } else if (q.dateFrom || q.dateTo) {
    filter.date = {};
    if (q.dateFrom) filter.date.$gte = parseDateOnly(q.dateFrom);
    if (q.dateTo) filter.date.$lte = parseDateOnly(q.dateTo);
  }

  if (q.roomId) filter.roomId = q.roomId;
  if (q.userId) filter.userId = q.userId;
  if (q.search) filter.bookingId = new RegExp(`^${escapeRegex(q.search)}`, 'i');

  return filter;
};

const runList = async (filter, q, { withUser }) => {
  const page = q.page ?? 1;
  const limit = q.limit ?? 10;
  const direction = q.order === 'asc' ? 1 : -1;

  let query = Booking.find(filter)
    .sort({ date: direction, startTime: direction, _id: direction })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('roomId', ROOM_FIELDS)
    .lean();
  if (withUser) query = query.populate('userId', USER_FIELDS);

  const [bookings, total] = await Promise.all([query, Booking.countDocuments(filter)]);
  return { bookings, pagination: buildPagination(page, limit, total) };
};

// Only ever the caller's own bookings: userId comes from the session, never from the request.
export const listMyBookings = (q, user) =>
  runList(buildFilter({ ...q, userId: undefined }, { userId: user._id }), q, { withUser: false });

export const listAllBookings = (q) => runList(buildFilter(q), q, { withUser: true });

// ------------------------------------------------------------------ details
export const getBooking = async (id, user, req) => {
  const booking = await Booking.findById(id)
    .populate('roomId', ROOM_FIELDS)
    .populate('userId', USER_FIELDS);
  if (!booking) throw notFound();

  const isOwner = sameId(booking.userId, user._id);
  if (!isOwner && !isAdmin(user)) {
    await logSecurityEvent({
      req,
      userId: user._id,
      action: 'unauthorized_access',
      description: `Attempted to view booking ${booking.bookingId} owned by another user`,
      status: 'warning',
    });
    throw new ApiError(403, 'You do not have access to this booking', null, 'FORBIDDEN');
  }
  return { booking, isOwner };
};

// ------------------------------------------------------------------ approve
export const approveBooking = (id, admin, req) => withRoomReservationGuard(async () => {
  const booking = await Booking.findById(id);
  if (!booking) throw notFound();

  if (booking.status !== 'pending') {
    throw new ApiError(
      409,
      `Only pending bookings can be approved (current status: ${booking.status})`,
      null,
      'INVALID_STATUS'
    );
  }

  const room = await Room.findById(booking.roomId);
  if (!room || room.status !== 'available') {
    throw new ApiError(
      409,
      'The room is no longer available for booking. Reject this request instead.',
      null,
      'ROOM_NOT_BOOKABLE'
    );
  }
  const academicConflict = await findRoomAcademicConflict(room._id, booking.date, booking.startTime, booking.endTime);
  if (academicConflict) {
    throw new ApiError(
      409,
      `This booking conflicts with an academic class (${academicConflict.courseCode}); reject it instead.`,
      { date: academicConflict.date, startTime: academicConflict.startTime, endTime: academicConflict.endTime },
      'ACADEMIC_CONFLICT'
    );
  }
  if (bookingStartsAt(booking) <= new Date()) {
    throw new ApiError(409, 'This booking request has already started or expired', null, 'BOOKING_EXPIRED');
  }

  // Conditional update: succeeds only if the booking is STILL pending (safe against races).
  const now = new Date();
  const updated = await applyTransition({
    id,
    fromStatuses: ['pending'],
    toStatus: 'approved',
    actorId: admin._id,
    note: 'Approved by administrator',
    extraSet: { approvedBy: admin._id, approvedAt: now },
  });
  if (!updated) {
    throw new ApiError(409, 'The booking was changed by someone else. Please refresh.', null, 'STATE_CHANGED');
  }

  await logSecurityEvent({
    req,
    userId: admin._id,
    action: 'booking_approved',
    description: `Booking ${updated.bookingId} approved`,
  });
  return populateForResponse(updated);
});

// ------------------------------------------------------------------- reject
export const rejectBooking = async (id, admin, { reason } = {}, req) => {
  const booking = await Booking.findById(id);
  if (!booking) throw notFound();

  if (booking.status !== 'pending') {
    throw new ApiError(
      409,
      `Only pending bookings can be rejected (current status: ${booking.status})`,
      null,
      'INVALID_STATUS'
    );
  }

  const updated = await applyTransition({
    id,
    fromStatuses: ['pending'],
    toStatus: 'rejected',
    actorId: admin._id,
    note: reason ? `Rejected: ${reason}` : 'Rejected by administrator',
    extraSet: { rejectedBy: admin._id, rejectedAt: new Date(), rejectionReason: reason || null },
    releaseSlots: true, // the time becomes bookable again immediately
  });
  if (!updated) {
    throw new ApiError(409, 'The booking was changed by someone else. Please refresh.', null, 'STATE_CHANGED');
  }

  await logSecurityEvent({
    req,
    userId: admin._id,
    action: 'booking_rejected',
    description: `Booking ${updated.bookingId} rejected`,
  });
  return populateForResponse(updated);
};

// ------------------------------------------------------------------- cancel
export const cancelBooking = async (id, user, { reason } = {}, req) => {
  const booking = await Booking.findById(id);
  if (!booking) throw notFound();

  const admin = isAdmin(user);
  if (!sameId(booking.userId, user._id) && !admin) {
    await logSecurityEvent({
      req,
      userId: user._id,
      action: 'unauthorized_access',
      description: `Attempted to cancel booking ${booking.bookingId} owned by another user`,
      status: 'warning',
    });
    throw new ApiError(403, 'You can only cancel your own bookings', null, 'FORBIDDEN');
  }

  if (booking.status === 'completed') {
    throw new ApiError(409, 'Completed bookings cannot be cancelled', null, 'BOOKING_COMPLETED');
  }
  if (!ACTIVE_BOOKING_STATUSES.includes(booking.status)) {
    throw new ApiError(
      409,
      `A booking with status "${booking.status}" cannot be cancelled`,
      null,
      'BOOKING_NOT_CANCELLABLE'
    );
  }
  if (booking.checkedInAt) {
    throw new ApiError(409, 'A booking that has been checked in cannot be cancelled', null, 'ALREADY_CHECKED_IN');
  }
  if (!admin) {
    const cutoff = new Date(bookingStartsAt(booking).getTime() - env.booking.cancelCutoffMinutes * 60 * 1000);
    if (new Date() >= cutoff) {
      throw new ApiError(
        409,
        'The cancellation window for this booking has closed',
        null,
        'CANCELLATION_WINDOW_CLOSED'
      );
    }
  }

  const updated = await applyTransition({
    id,
    fromStatuses: ACTIVE_BOOKING_STATUSES,
    toStatus: 'cancelled',
    actorId: user._id,
    note: reason ? `Cancelled: ${reason}` : admin && !sameId(booking.userId, user._id) ? 'Cancelled by administrator' : 'Cancelled by owner',
    extraFilter: { checkedInAt: null },
    extraSet: { cancelledBy: user._id, cancelledAt: new Date(), cancellationReason: reason || null },
    releaseSlots: true, // free the time for other users
  });
  if (!updated) {
    throw new ApiError(409, 'The booking was changed by someone else. Please refresh.', null, 'STATE_CHANGED');
  }

  await logSecurityEvent({
    req,
    userId: user._id,
    action: 'booking_cancelled',
    description: `Booking ${updated.bookingId} cancelled${sameId(updated.userId, user._id) ? '' : ' by an administrator'}`,
  });
  return populateForResponse(updated);
};
