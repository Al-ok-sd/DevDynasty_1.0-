import env from '../config/env.js';
import { bookingEndsAt, bookingCheckInWindow } from '../config/bookingPolicy.js';
import Booking from '../models/Booking.js';
import Room from '../models/Room.js';
import CheckInLog from '../models/CheckInLog.js';
import ApiError from '../utils/ApiError.js';
import { isWellFormedRoomToken, tokenFingerprint, evaluateCheckInWindow } from '../utils/checkInPolicy.js';
import { instantFor } from '../utils/bookingPolicy.js';
import { getLocalToday, parseDateOnly, formatLocalIso } from '../utils/dateTime.js';
import { buildPagination } from '../utils/pagination.js';
import { logSecurityEvent } from '../utils/securityLogger.js';

const ROOM_SELECT = 'name roomId building floor status qrCodeActive';
const BOOKING_CODE_REGEX = /^BK-[A-Z0-9-]{3,40}$/;

const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);
const iso = (date) => date.toISOString();
const windowDetails = (window) => ({ opensAt: iso(window.opensAt), closesAt: iso(window.closesAt) });

// ---------------------------------------------------------------- logging
// Room QR codes are permanent and printed, so the token itself is never logged: only a hash prefix.
const logQrInvalid = (ctx, reason) =>
  logSecurityEvent({
    req: ctx.req,
    userId: ctx.user._id,
    action: 'qr_invalid',
    description: `Invalid room QR code used (${reason}; fingerprint ${ctx.fingerprint})`,
    status: 'warning',
  });

const logVerificationFailed = (ctx, reason, room = null) =>
  logSecurityEvent({
    req: ctx.req,
    userId: ctx.user._id,
    action: 'booking_verification_failed',
    description: `Check-in verification failed${room ? ` for room ${room.roomId}` : ''}: ${reason}`,
    status: 'failure',
  });

// One row per check-in ATTEMPT (admin history). Never throws.
const writeCheckInLog = async (ctx, result, reason, { room = null, booking = null } = {}) => {
  try {
    await CheckInLog.create({
      result,
      reason,
      bookingId: booking?._id ?? null,
      roomId: room?._id ?? booking?.roomId ?? null,
      ownerId: booking?.userId ?? null,
      verifiedBy: ctx.user._id,
      tokenFingerprint: ctx.fingerprint,
      ipAddress: ctx.req?.ip ?? null,
      userAgent: ctx.req?.get?.('user-agent')?.slice(0, 500) ?? null,
    });
  } catch (error) {
    console.error('Failed to write check-in log:', error.message);
  }
};

const makeContext = (rawToken, user, req) => ({ req, user, fingerprint: tokenFingerprint(rawToken) });

// ------------------------------------------------------ token -> room
// Validates the scanned token. Unknown and re-generated tokens look identical (INVALID_QR); a deactivated
// code gets its own message because the token itself was valid and users need to know whom to contact.
const resolveRoom = async (rawToken, ctx) => {
  if (!isWellFormedRoomToken(rawToken)) {
    await logQrInvalid(ctx, 'malformed');
    throw new ApiError(404, 'Invalid QR code', null, 'INVALID_QR');
  }
  const room = await Room.findOne({ qrCodeId: rawToken }).select(ROOM_SELECT);
  if (!room) {
    await logQrInvalid(ctx, 'unknown or replaced');
    throw new ApiError(404, 'Invalid QR code', null, 'INVALID_QR');
  }
  if (!room.qrCodeActive) {
    await logQrInvalid(ctx, `deactivated, room ${room.roomId}`);
    throw new ApiError(403, 'This QR code has been deactivated. Please contact an administrator.', null, 'QR_DEACTIVATED');
  }
  if (room.status !== 'available') {
    await logQrInvalid(ctx, `room ${room.roomId} is ${room.status}`);
    throw new ApiError(409, 'This room is currently unavailable.', null, 'ROOM_UNAVAILABLE');
  }
  return room;
};

// ------------------------------------------------------------ identify
/** Step 1: which room does this QR code belong to? Reveals no booking information. */
export const identifyRoom = async (rawToken, user, req) => {
  const ctx = makeContext(rawToken, user, req);
  await logSecurityEvent({ req, userId: user._id, action: 'qr_scanned', description: `Room QR code scanned (fingerprint ${ctx.fingerprint})` });

  const room = await resolveRoom(rawToken, ctx);

  await logSecurityEvent({ req, userId: user._id, action: 'room_identified', description: `Room ${room.roomId} identified from its QR code` });
  return room;
};

// ------------------------------------------------------------ eligible
/** Step 2: which of MY bookings can I check in to right now at this room? */
export const getEligibleBooking = async (rawToken, user, req) => {
  const ctx = makeContext(rawToken, user, req);
  const room = await resolveRoom(rawToken, ctx);
  const now = new Date();

  // Only the caller's own bookings for this room today: the user id always comes from the session.
  const bookings = await Booking.find({
    userId: user._id,
    roomId: room._id,
    date: getLocalToday(),
    status: { $in: ['approved', 'pending', 'no_show', 'completed'] },
  })
    .sort({ startTime: 1 })
    .lean();

  const entries = bookings.map((booking) => ({ booking, window: bookingCheckInWindow(booking), endsAt: bookingEndsAt(booking) }));
  const waiting = entries.filter((e) => e.booking.status === 'approved' && !e.booking.checkedInAt);

  const fail = async (status, code, message, reason, details = null) => {
    await logVerificationFailed(ctx, reason, room);
    throw new ApiError(status, message, details, code);
  };

  const eligible = waiting.find((e) => evaluateCheckInWindow(e.window, now) === null);
  if (eligible) return { booking: eligible.booking, room, window: eligible.window };

  const ongoing = entries.find((e) => e.booking.checkedInAt && now >= e.window.opensAt && now <= e.endsAt);
  if (ongoing) await fail(409, 'ALREADY_CHECKED_IN', 'You have already checked in for this booking.', 'already checked in');

  const upcoming = waiting.find((e) => now < e.window.opensAt);
  if (upcoming) {
    await fail(409, 'CHECKIN_NOT_OPEN', 'Check-in for your booking has not opened yet.', 'check-in not open yet', windowDetails(upcoming.window));
  }

  if (entries.some((e) => e.booking.status === 'pending' && now <= e.endsAt)) {
    await fail(409, 'BOOKING_NOT_APPROVED', 'Your booking for this room is still waiting for approval.', 'booking not approved');
  }

  const missed = entries.find((e) => e.booking.status === 'no_show' || (waiting.includes(e) && now > e.window.closesAt));
  if (missed) {
    await fail(409, 'CHECKIN_WINDOW_CLOSED', 'The check-in window for your booking has closed.', 'check-in window closed', windowDetails(missed.window));
  }

  return fail(404, 'NO_BOOKING_FOR_ROOM', 'You have no booking for this room today.', 'no booking for this room today');
};

// ------------------------------------------------------------ check-in
/**
 * Step 3: the user confirms their presence. EVERYTHING is verified again on the server, using the server
 * clock and the campus time zone: the frontend's earlier answers are never trusted.
 */
export const checkIn = async (rawToken, bookingRef, user, req) => {
  const ctx = makeContext(rawToken, user, req);
  const now = new Date();

  // 1. The room QR code (valid, active, room usable).
  let room;
  try {
    room = await resolveRoom(rawToken, ctx);
  } catch (error) {
    if (error instanceof ApiError) await writeCheckInLog(ctx, 'denied', error.errorCode);
    throw error;
  }

  const deny = async (status, code, message, { booking = null, details = null, security = 'verification' } = {}) => {
    await writeCheckInLog(ctx, 'denied', code, { room, booking });
    if (security === 'duplicate') {
      await logSecurityEvent({
        req, userId: user._id, action: 'checkin_duplicate',
        description: `Duplicate check-in attempt for booking ${booking?.bookingId} in room ${room.roomId}`, status: 'warning',
      });
    } else {
      await logVerificationFailed(ctx, code, room);
    }
    throw new ApiError(status, message, details, code);
  };

  // 2. The booking: it must exist and belong to THIS user.
  const normalized = String(bookingRef).trim();
  const booking = await Booking.findOne(BOOKING_CODE_REGEX.test(normalized.toUpperCase()) ? { bookingId: normalized.toUpperCase() } : { _id: normalized });
  if (!booking) await deny(404, 'BOOKING_NOT_FOUND', 'Booking not found');

  if (!sameId(booking.userId, user._id)) {
    await logSecurityEvent({
      req, userId: user._id, action: 'unauthorized_access',
      description: `Attempted to check in using booking ${booking.bookingId} that belongs to another user`, status: 'warning',
    });
    await deny(403, 'FORBIDDEN', 'You can only check in to your own bookings', { booking });
  }

  // 3. It must be for the scanned room.
  if (!sameId(booking.roomId, room._id)) {
    await deny(409, 'WRONG_ROOM', 'This booking is for a different room', { booking });
  }

  // 4. Status, duplicates, date and time window.
  if (booking.checkedInAt) {
    await deny(409, 'ALREADY_CHECKED_IN', 'You have already checked in for this booking.', { booking, security: 'duplicate' });
  }
  if (booking.status === 'no_show') {
    await deny(409, 'CHECKIN_WINDOW_CLOSED', 'The check-in window for this booking has closed.', { booking });
  }
  if (booking.status !== 'approved') {
    await deny(
      409,
      booking.status === 'pending' ? 'BOOKING_NOT_APPROVED' : 'BOOKING_NOT_ELIGIBLE',
      booking.status === 'pending' ? 'This booking is still waiting for approval.' : `A ${booking.status} booking cannot be checked in.`,
      { booking }
    );
  }
  if (new Date(booking.date).getTime() !== getLocalToday().getTime()) {
    await deny(409, 'WRONG_DATE', 'This booking is not for today.', { booking });
  }

  const window = bookingCheckInWindow(booking);
  const timing = evaluateCheckInWindow(window, now);
  if (timing) {
    await deny(
      409,
      timing === 'TOO_EARLY' ? 'CHECKIN_NOT_OPEN' : 'CHECKIN_WINDOW_CLOSED',
      timing === 'TOO_EARLY' ? 'Check-in for this booking has not opened yet.' : 'The check-in window for this booking has closed.',
      { booking, details: windowDetails(window) }
    );
  }

  // 5. Atomic update: exactly one request can flip checkedInAt from null, and it only succeeds while the
  //    booking is still approved (so it can never race with the no-show job).
  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, userId: user._id, roomId: room._id, status: 'approved', checkedInAt: null },
    { $set: { checkedInAt: now, checkInStatus: 'checked_in' } },
    { new: true }
  );
  if (!updated) {
    const current = await Booking.findById(booking._id).select('status checkedInAt');
    if (current?.checkedInAt) {
      await deny(409, 'ALREADY_CHECKED_IN', 'You have already checked in for this booking.', { booking, security: 'duplicate' });
    }
    await deny(409, 'CHECKIN_CONFLICT', 'The booking changed while you were checking in. Please try again.', { booking });
  }

  await writeCheckInLog(ctx, 'granted', 'OK', { room, booking: updated });
  await logSecurityEvent({
    req, userId: user._id, action: 'checkin_success',
    description: `Checked in to booking ${updated.bookingId} in room ${room.roomId}`,
  });

  return {
    booking: updated,
    room,
    checkedInAt: now,
    checkedInAtLocal: formatLocalIso(now),
    timezone: env.timezone,
  };
};

// ------------------------------------------------------------------- history
export const listCheckIns = async (q) => {
  const page = q.page ?? 1;
  const limit = q.limit ?? 20;
  const direction = q.order === 'asc' ? 1 : -1;

  const filter = {};
  if (q.result) filter.result = q.result;
  if (q.reason) filter.reason = q.reason;
  if (q.bookingId) filter.bookingId = q.bookingId;
  if (q.roomId) filter.roomId = q.roomId;
  if (q.userId) filter.ownerId = q.userId;
  if (q.verifiedBy) filter.verifiedBy = q.verifiedBy;

  // dateFrom / dateTo are CAMPUS calendar days, converted to exact moments.
  if (q.dateFrom || q.dateTo) {
    filter.createdAt = {};
    if (q.dateFrom) filter.createdAt.$gte = instantFor(parseDateOnly(q.dateFrom), 0, env.localUtcOffsetMinutes);
    if (q.dateTo) {
      filter.createdAt.$lt = instantFor(parseDateOnly(q.dateTo), 24 * 60, env.localUtcOffsetMinutes);
    }
  }

  const [logs, total] = await Promise.all([
    CheckInLog.find(filter)
      .sort({ createdAt: direction, _id: direction })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('bookingId', 'bookingId date startTime endTime status')
      .populate('roomId', 'name roomId building floor')
      .populate('ownerId', 'fullName email studentId')
      .populate('verifiedBy', 'fullName role')
      .lean(),
    CheckInLog.countDocuments(filter),
  ]);

  return { logs, pagination: buildPagination(page, limit, total) };
};
