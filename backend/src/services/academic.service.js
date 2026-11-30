import AcademicStore from '../models/AcademicStore.js';
import Booking, { ACTIVE_BOOKING_STATUSES } from '../models/Booking.js';
import Room from '../models/Room.js';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import { getLocalToday, formatDateOnly, formatLocalIso } from '../utils/dateTime.js';
import { withNamedGuard } from '../utils/adminGuard.js';
import { logSecurityEvent } from '../utils/securityLogger.js';
import {
  EMPTY_STORE,
  cancelOccurrenceByAdmin,
  cancelOccurrenceByTeacher,
  cancelSchedule,
  changeOccurrenceRoom,
  createSchedule,
  createSemester,
  reconcileOccurrences,
  rescheduleOccurrence,
  sanitizeStore,
  setScheduleStatus,
  setSemesterStatus,
  assignSubstitute,
  sweepCompleted,
  updateSchedule,
  updateSemester,
} from '../../../frontend/src/utils/academicOps.js';
import {
  ACTIVE_OCC,
  effective,
  maps,
  occStart,
  scheduleLive,
  toMin,
} from '../../../frontend/src/utils/academic.js';
import { classesOn, overlaps } from '../../../frontend/src/utils/roomAvailability.js';

const STORE_KEY = 'main';
const RESERVATION_LOCK = 'room-reservations';
const MAX_STORE_BYTES = 8 * 1024 * 1024;
const ACTIVE_ACTIONS = {
  createSemester,
  updateSemester,
  setSemesterStatus,
  createSchedule,
  updateSchedule,
  setScheduleStatus,
  cancelSchedule,
  cancelOccurrenceByTeacher,
  cancelOccurrenceByAdmin,
  changeOccurrenceRoom,
  rescheduleOccurrence,
  assignSubstitute,
};

const cloneEmptyStore = () => JSON.parse(JSON.stringify(EMPTY_STORE));
const isDuplicateKeyError = (error) => error?.code === 11000 || error?.cause?.code === 11000;

const campusClock = () => {
  const actualNow = new Date();
  const campusNow = formatLocalIso(actualNow);
  const [date, time] = campusNow.split('T');
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes, seconds] = time.split(':').map(Number);
  const wallClock = new Date(year, month - 1, day, hours, minutes, seconds);
  const actualIso = actualNow.toISOString();
  Object.defineProperty(wallClock, 'toISOString', { value: () => actualIso });
  return { now: wallClock, campusNow };
};

const getDocument = async () => {
  try {
    return await AcademicStore.findOneAndUpdate(
      { key: STORE_KEY },
      { $setOnInsert: { store: cloneEmptyStore(), revision: 0 } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const existing = await AcademicStore.findOne({ key: STORE_KEY });
    if (!existing) throw error;
    return existing;
  }
};

const parseStore = (document, now) => {
  const parsed = sanitizeStore(document.store);
  if (!parsed.ok) {
    throw new ApiError(500, 'Stored academic scheduling data is invalid', null, 'ACADEMIC_DATA_INVALID');
  }
  const store = reconcileOccurrences(sweepCompleted(parsed.store, now), now);
  return { store, revision: document.revision };
};

const loadStore = async () => {
  const { now, campusNow } = campusClock();
  const document = await getDocument();
  return { ...parseStore(document, now), document, now, campusNow };
};

const buildEnvironment = async (actor, now) => {
  const [rooms, users, bookings] = await Promise.all([
    Room.find().select('name roomId building floor capacity roomType status').lean(),
    User.find({ role: 'teacher' }).select('fullName studentId role isActive').lean(),
    Booking.find({ status: { $in: ACTIVE_BOOKING_STATUSES }, date: { $gte: getLocalToday() } })
      .select('bookingId roomId date startTime endTime purpose userId status')
      .populate('userId', 'fullName')
      .lean(),
  ]);

  return {
    now,
    actor: {
      id: String(actor._id),
      name: actor.fullName,
      role: actor.role === 'club_moderator' ? 'moderator' : actor.role,
    },
    rooms: rooms.map((room) => ({ ...room, id: String(room._id) })),
    users: users.map((user) => ({
      id: String(user._id),
      name: user.fullName,
      studentId: user.studentId ?? '',
      role: user.role,
      status: user.isActive ? 'active' : 'suspended',
    })),
    bookings: bookings.map((booking) => ({
      id: booking.bookingId,
      roomId: String(booking.roomId),
      date: formatDateOnly(booking.date),
      start: booking.startTime,
      end: booking.endTime,
      purpose: booking.purpose,
      userName: booking.userId?.fullName ?? 'User',
      status: booking.status,
    })),
  };
};

export const getAcademicSnapshot = async () => {
  const { store, revision, campusNow } = await loadStore();
  return { store, revision, campusNow };
};

export const runAcademicAction = async (action, args, actor, req, expectedRevision) => {
  const operation = ACTIVE_ACTIONS[action];
  if (!operation) throw new ApiError(404, 'Academic action not found', null, 'ACTION_NOT_FOUND');

  return withNamedGuard(RESERVATION_LOCK, async () => {
    const { store, revision, document, now, campusNow } = await loadStore();
    if (revision !== expectedRevision) {
      throw new ApiError(409, 'Academic data changed in another request. Refresh and try again.', null, 'ACADEMIC_STATE_CHANGED');
    }
    const context = await buildEnvironment(actor, now);
    const result = operation(store, args, context);

    if (!result.ok) {
      if (result.denied) {
        await logSecurityEvent({
          req,
          userId: actor._id,
          action: 'unauthorized_access',
          description: `Rejected academic action ${action} for ${context.actor.role}`,
          status: 'warning',
        });
      }
      const status = result.denied ? 403 : result.conflicts?.length ? 409 : 400;
      throw new ApiError(status, result.error, result.errors ?? result.conflicts ?? null, result.denied ? 'FORBIDDEN' : 'ACADEMIC_VALIDATION_FAILED');
    }

    const next = sanitizeStore(result.store);
    if (!next.ok) throw new ApiError(500, 'Academic action produced invalid scheduling data', null, 'ACADEMIC_DATA_INVALID');
    const serialized = JSON.stringify(next.store);
    if (Buffer.byteLength(serialized, 'utf8') > MAX_STORE_BYTES) {
      throw new ApiError(413, 'Academic data has reached the storage limit', null, 'ACADEMIC_STORE_LIMIT');
    }

    const updated = await AcademicStore.findOneAndUpdate(
      { _id: document._id, revision },
      { $set: { store: next.store }, $inc: { revision: 1 } },
      { new: true, runValidators: true }
    );
    if (!updated) {
      throw new ApiError(409, 'Academic data changed in another request. Refresh and try again.', null, 'ACADEMIC_STATE_CHANGED');
    }

    const { store: _discarded, ...resultData } = result;
    return { result: resultData, store: next.store, revision: updated.revision, campusNow };
  });
};

export const getRoomAcademicReservations = async (roomId, date) => {
  const { store } = await loadStore();
  return classesOn(String(roomId), typeof date === 'string' ? date : formatDateOnly(date), {
    bookings: [],
    academic: store,
  });
};

export const findRoomAcademicConflict = async (roomId, date, startTime, endTime) => {
  const reservations = await getRoomAcademicReservations(roomId, date);
  const start = toMin(startTime);
  const end = toMin(endTime);
  return reservations.find((item) => overlaps(start, end, item.startMin, item.endMin)) ?? null;
};

export const countUpcomingRoomClasses = async (roomId, until) => {
  const { store, now } = await loadStore();
  const cutoff = until ? (typeof until === 'string' ? until : formatDateOnly(until)) : null;
  const { sch, sem } = maps(store);
  return store.occurrences.filter((occurrence) => {
    if (!ACTIVE_OCC.includes(occurrence.status) || !scheduleLive(sch.get(occurrence.scheduleId), sem)) return false;
    const current = effective(occurrence);
    return current.roomId === String(roomId) &&
      (!cutoff || current.date <= cutoff) &&
      occStart(occurrence) > now;
  }).length;
};

export const roomHasAcademicHistory = async (roomId) => {
  const { store } = await loadStore();
  const id = String(roomId);
  return store.schedules.some((schedule) => schedule.roomId === id) || store.occurrences.some((occurrence) =>
    occurrence.roomId === id || occurrence.override?.roomId === id
  );
};

export const withRoomReservationGuard = (work) => withNamedGuard(RESERVATION_LOCK, work);
