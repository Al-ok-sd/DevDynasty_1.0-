import env from '../config/env.js';
import { checkBookingWindow } from '../config/bookingPolicy.js';
import Room from '../models/Room.js';
import Booking, { ACTIVE_BOOKING_STATUSES } from '../models/Booking.js';
import ApiError from '../utils/ApiError.js';
import { escapeRegex } from '../utils/regex.js';
import { generateRoomToken } from '../utils/checkInPolicy.js';
import { logSecurityEvent } from '../utils/securityLogger.js';
import {
  countUpcomingRoomClasses,
  findRoomAcademicConflict,
  getRoomAcademicReservations,
  roomHasAcademicHistory,
  withRoomReservationGuard,
} from './academic.service.js';
import { computeFreeSlots, toMinutes } from '../utils/timeSlots.js';
import {
  parseDateOnly,
  formatDateOnly,
  getLocalToday,
  getLocalMinutesNow,
} from '../utils/dateTime.js';

const notFound = () => new ApiError(404, 'Room not found', null, 'ROOM_NOT_FOUND');
const isAdmin = (user) => user?.role === 'admin';

// Non-admins never see inactive rooms (they are retired and cannot be booked).
const VISIBLE_STATUSES_FOR_USERS = ['available', 'maintenance'];

// ------------------------------------------------------------------ helpers
const buildListFilter = (q, user) => {
  const filter = {};

  if (q.search) {
    const pattern = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ name: pattern }, { roomId: pattern }, { building: pattern }];
  }
  if (q.building) filter.building = new RegExp(`^${escapeRegex(q.building)}$`, 'i');

  if (q.capacity !== undefined || q.maxCapacity !== undefined) {
    filter.capacity = {};
    if (q.capacity !== undefined) filter.capacity.$gte = q.capacity;
    if (q.maxCapacity !== undefined) filter.capacity.$lte = q.maxCapacity;
  }

  if (q.roomType?.length) filter.roomType = { $in: q.roomType };
  if (q.facilities?.length) filter.facilities = { $all: q.facilities };

  let statuses = q.status?.length ? q.status : null;
  if (!isAdmin(user)) {
    statuses = (statuses ?? VISIBLE_STATUSES_FOR_USERS).filter((s) => VISIBLE_STATUSES_FOR_USERS.includes(s));
  }
  if (statuses) filter.status = { $in: statuses };

  return filter;
};

const buildSort = (sort) => {
  if (!sort) return { building: 1, floor: 1, name: 1, _id: 1 };
  const direction = sort.startsWith('-') ? -1 : 1;
  const field = sort.replace(/^-/, '');
  return { [field]: direction, _id: 1 };
};

const assertRoomUnique = async ({ roomId, name, building }, excludeId = null) => {
  const notSelf = excludeId ? { _id: { $ne: excludeId } } : {};

  if (roomId && (await Room.exists({ roomId, ...notSelf }))) {
    throw new ApiError(409, 'A room with this room ID already exists', null, 'ROOM_ID_TAKEN');
  }
  if (name && building) {
    const duplicate = await Room.exists({
      name: new RegExp(`^${escapeRegex(name)}$`, 'i'),
      building: new RegExp(`^${escapeRegex(building)}$`, 'i'),
      ...notSelf,
    });
    if (duplicate) {
      throw new ApiError(409, 'A room with this name already exists in this building', null, 'ROOM_NAME_TAKEN');
    }
  }
};

const countUpcomingActiveBookings = (roomObjectId) =>
  Booking.countDocuments({
    roomId: roomObjectId,
    status: { $in: ACTIVE_BOOKING_STATUSES },
    date: { $gte: getLocalToday() },
  });

const findVisibleRoom = async (id, user) => {
  const room = await Room.findById(id);
  if (!room || (!isAdmin(user) && room.status === 'inactive')) throw notFound();
  return room;
};

// --------------------------------------------------------------------- list
export const listRooms = async (q, user) => {
  const page = q.page ?? 1;
  const limit = q.limit ?? 10;
  const filter = buildListFilter(q, user);

  const [rooms, total] = await Promise.all([
    Room.find(filter).sort(buildSort(q.sort)).skip((page - 1) * limit).limit(limit).lean(),
    Room.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / limit);
  return {
    rooms,
    pagination: { page, limit, total, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 },
  };
};

// ---------------------------------------------------------------------- get
export const getRoom = (id, user) => findVisibleRoom(id, user);

// ------------------------------------------------------------------- create
export const createRoom = async (data, actor, req) => {
  await assertRoomUnique(data);

  // Every room gets its own permanent QR identity when an administrator creates it.
  const room = await Room.create({
    ...data,
    image: data.image || null,
    qrCodeId: generateRoomToken(),
    qrCodeActive: true,
    qrCodeGeneratedAt: new Date(),
  });

  await logSecurityEvent({
    req,
    userId: actor._id,
    action: 'room_created',
    description: `Room ${room.roomId} (${room.name}) created`,
  });
  return room;
};

// ------------------------------------------------------------------- update
// Accepts any subset of fields; fields that are not sent keep their current value.
export const updateRoom = (id, data, actor, req) => withRoomReservationGuard(async () => {
  if (Object.keys(data).length === 0) {
    throw new ApiError(400, 'Provide at least one field to update', null, 'NO_FIELDS');
  }

  const room = await Room.findById(id);
  if (!room) throw notFound();

  await assertRoomUnique(
    {
      roomId: data.roomId !== undefined && data.roomId !== room.roomId ? data.roomId : undefined,
      ...(data.name !== undefined || data.building !== undefined
        ? { name: data.name ?? room.name, building: data.building ?? room.building }
        : {}),
    },
    room._id
  );

  // Taking a room out of service must never silently invalidate existing bookings.
  const takingOutOfService =
    room.status !== data.status &&
    (data.status === 'inactive' || (data.status === 'maintenance' && room.status === 'available'));
  if (takingOutOfService) {
    const activeClasses = await countUpcomingRoomClasses(room._id);
    if (activeClasses > 0) {
      throw new ApiError(
        409,
        `This room has ${activeClasses} upcoming academic class(es). Reschedule or cancel them before taking the room out of service.`,
        { affectedClasses: activeClasses },
        'AFFECTED_CLASSES_REQUIRE_DECISION'
      );
    }
    const upcoming = await countUpcomingActiveBookings(room._id);
    if (upcoming > 0) {
      throw new ApiError(
        409,
        `This room has ${upcoming} upcoming booking(s). Handle them first: use PATCH /api/admin/rooms/${room._id}/maintenance for maintenance, or cancel them before deactivating.`,
        { affectedBookings: upcoming },
        'AFFECTED_BOOKINGS_REQUIRE_DECISION'
      );
    }
  }

  const { image, ...rest } = data;
  room.set(rest);
  if (image !== undefined) room.image = image || null;
  if (data.status && data.status !== 'maintenance') {
    room.maintenanceSince = null;
    room.maintenanceUntil = null;
    room.maintenanceNote = null;
  }
  await room.save(); // runs schema validation and normalisation

  const upcomingActiveBookings = 0; // kept for response compatibility: bookings can no longer be affected silently

  await logSecurityEvent({
    req,
    userId: actor._id,
    action: 'room_updated',
    description: `Room ${room.roomId} updated (fields: ${Object.keys(data).join(', ')})`,
  });

  return { room, upcomingActiveBookings };
});

// ------------------------------------------------------------------- delete
export const deleteRoom = (id, actor, req) => withRoomReservationGuard(async () => {
  const room = await Room.findById(id);
  if (!room) throw notFound();

  const activeClasses = await countUpcomingRoomClasses(room._id);
  if (activeClasses > 0) {
    throw new ApiError(
      409,
      `This room has ${activeClasses} upcoming academic class(es). Reschedule or cancel them first.`,
      { affectedClasses: activeClasses },
      'ROOM_HAS_ACTIVE_CLASSES'
    );
  }

  const activeCount = await countUpcomingActiveBookings(room._id);
  if (activeCount > 0) {
    throw new ApiError(
      409,
      `This room has ${activeCount} active booking(s). Cancel or complete them first.`,
      null,
      'ROOM_HAS_ACTIVE_BOOKINGS'
    );
  }

  // Rooms with any booking history are deactivated so past records keep their reference.
  if (await Booking.exists({ roomId: room._id }) || await roomHasAcademicHistory(room._id)) {
    if (room.status !== 'inactive') {
      room.status = 'inactive';
      await room.save();
    }
    await logSecurityEvent({
      req,
      userId: actor._id,
      action: 'room_deactivated',
      description: `Room ${room.roomId} deactivated (has booking history)`,
    });
    return { action: 'deactivated', room };
  }

  await room.deleteOne();
  await logSecurityEvent({
    req,
    userId: actor._id,
    action: 'room_deleted',
    description: `Room ${room.roomId} (${room.name}) deleted`,
  });
  return { action: 'deleted', room };
});

// ------------------------------------------------------------- availability
export const getAvailability = async (id, { date: dateString, startTime, endTime }, user) => {
  const room = await findVisibleRoom(id, user);

  const date = parseDateOnly(dateString);
  const today = getLocalToday();
  const campusMinutes = getLocalMinutesNow();
  const campusTime = `${String(Math.floor(campusMinutes / 60)).padStart(2, '0')}:${String(campusMinutes % 60).padStart(2, '0')}`;
  const isPast = date < today;
  const isToday = date.getTime() === today.getTime();

  const open = toMinutes(env.booking.openTime);
  const close = toMinutes(env.booking.closeTime);

  // Maintenance and inactive rooms cannot be booked.
  const isBookable = room.status === 'available';
  const roomReason = isBookable
    ? null
    : room.status === 'maintenance'
      ? 'Room is under maintenance and cannot be booked'
      : 'Room is inactive and cannot be booked';

  // Only pending and approved bookings block a slot (booking policy).
  const bookings = await Booking.find({
    roomId: room._id,
    date,
    status: { $in: ACTIVE_BOOKING_STATUSES },
  })
    .sort({ startTime: 1 })
    .select('bookingId startTime endTime status')
    .lean();

  const academicReservations = await getRoomAcademicReservations(room._id, dateString);
  const occupiedSlots = [
    ...bookings.map((b) => ({
      startTime: b.startTime,
      endTime: b.endTime,
      status: b.status,
      ...(isAdmin(user) && { bookingId: b.bookingId }),
      kind: 'booking',
    })),
    ...academicReservations.map((reservation) => ({
      startTime: reservation.startTime,
      endTime: reservation.endTime,
      status: 'academic',
      kind: 'academic',
      courseCode: reservation.courseCode,
      courseName: reservation.courseName,
      batch: reservation.batch,
      section: reservation.section,
    })),
  ];

  let reason = roomReason;
  if (!reason && isPast) reason = 'Date is in the past';

  let availableSlots = [];
  if (!reason) {
    // For today, slots that have already started are not offered (rounded up to the next quarter hour).
    const from = isToday ? Math.max(open, Math.ceil(getLocalMinutesNow() / 15) * 15) : open;
    availableSlots = computeFreeSlots(occupiedSlots, from, close);
  }

  const result = {
    room: { id: String(room._id), roomId: room.roomId, name: room.name, status: room.status },
    date: formatDateOnly(date),
    campusToday: formatDateOnly(today),
    campusTime,
    campusTimezone: env.timezone,
    operatingHours: { open: env.booking.openTime, close: env.booking.closeTime },
    bookingPolicy: {
      slotMinutes: env.booking.slotMinutes,
      maxDurationMinutes: env.booking.maxDurationMinutes,
      maxAdvanceDays: env.booking.maxAdvanceDays,
    },
    isBookable,
    reason,
    availableSlots,
    occupiedSlots,
  };

  // Optional check of one specific window.
  if (startTime && endTime) {
    // Same rules the booking endpoint enforces (alignment, duration, hours, past, advance limit).
    let windowReason = reason ?? checkBookingWindow({ date, startTime, endTime })?.message ?? null;

    let conflicts = [];
    if (!windowReason) {
      const academicConflict = await findRoomAcademicConflict(room._id, date, startTime, endTime);
      if (academicConflict) {
        windowReason = `Time slot conflicts with an academic class (${academicConflict.courseCode})`;
        conflicts = [{
          startTime: academicConflict.startTime,
          endTime: academicConflict.endTime,
          status: 'academic',
          courseCode: academicConflict.courseCode,
        }];
      } else {
        conflicts = await Booking.findConflicts(room._id, date, startTime, endTime);
        if (conflicts.length > 0) windowReason = 'Time slot overlaps with an existing booking';
      }
    }

    result.requested = {
      startTime,
      endTime,
      isAvailable: !windowReason,
      reason: windowReason,
      conflicts: conflicts.map((c) => ({ startTime: c.startTime, endTime: c.endTime, status: c.status, ...(c.courseCode && { courseCode: c.courseCode }) })),
    };
  }

  return result;
};
