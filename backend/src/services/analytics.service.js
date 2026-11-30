import env from '../config/env.js';
import Room, { ROOM_STATUSES } from '../models/Room.js';
import User, { USER_ROLES } from '../models/User.js';
import Booking, { BOOKING_STATUSES, ACTIVE_BOOKING_STATUSES } from '../models/Booking.js';
import ApiError from '../utils/ApiError.js';
import { toMinutes } from '../utils/timeSlots.js';
import { addDays, getLocalToday, parseDateOnly, formatDateOnly } from '../utils/dateTime.js';
import { buildPagination } from '../utils/pagination.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const round1 = (n) => Math.round(n * 10) / 10;

// Booked time counts for bookings that hold (or held) the room: approved and completed.
// Pending bookings are not confirmed, and no-shows / cancellations did not use the room.
const UTILIZED_STATUSES = ['approved', 'completed'];

const operatingMinutesPerDay = () => toMinutes(env.booking.closeTime) - toMinutes(env.booking.openTime);

// "HH:mm" strings -> minutes, inside an aggregation pipeline.
const minutesOf = (field) => ({
  $add: [
    { $multiply: [{ $toInt: { $substrBytes: [field, 0, 2] } }, 60] },
    { $toInt: { $substrBytes: [field, 3, 2] } },
  ],
});
const durationMinutes = { $subtract: [minutesOf('$endTime'), minutesOf('$startTime')] };

const countsByKey = (rows, keys) => {
  const result = Object.fromEntries(keys.map((key) => [key, 0]));
  for (const row of rows) if (row._id in result) result[row._id] = row.count;
  return result;
};

const daysBetween = (from, to) => Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1;

// -------------------------------------------------------------- utilization
/**
 * Share of bookable room time that is booked in [from, to].
 *   percentage = booked minutes / (rooms x days x daily operating minutes)
 * Rooms that are not inactive are counted (maintenance rooms count as capacity that was not used).
 * Every day is treated as an operating day, and a room's CURRENT status is applied to the whole period.
 */
export const computeUtilization = async ({ from, to }) => {
  const rooms = await Room.find({ status: { $ne: 'inactive' } }).select('_id').lean();
  const roomIds = rooms.map((room) => room._id);
  const days = daysBetween(from, to);

  const [row] = roomIds.length
    ? await Booking.aggregate([
        {
          $match: {
            roomId: { $in: roomIds },
            status: { $in: UTILIZED_STATUSES },
            date: { $gte: from, $lte: to },
          },
        },
        { $group: { _id: null, bookedMinutes: { $sum: durationMinutes } } },
      ])
    : [];

  const bookedMinutes = row?.bookedMinutes ?? 0;
  const availableMinutes = roomIds.length * days * operatingMinutesPerDay();
  const percentage = availableMinutes > 0 ? Math.min(100, round1((bookedMinutes / availableMinutes) * 100)) : 0;

  return {
    from: formatDateOnly(from),
    to: formatDateOnly(to),
    days,
    rooms: roomIds.length,
    bookedMinutes,
    availableMinutes,
    percentage,
  };
};

// ---------------------------------------------------------------- dashboard
export const getDashboard = async ({ days = 30 } = {}) => {
  const today = getLocalToday();
  const periodFrom = addDays(today, -(days - 1));

  const [
    totalRooms,
    totalUsers,
    totalBookings,
    activeBookings,
    pendingApprovals,
    availableRooms,
    roomRows,
    userRows,
    bookingRows,
    todayUtilization,
    periodUtilization,
  ] = await Promise.all([
    Room.countDocuments(),
    User.countDocuments(),
    Booking.countDocuments(),
    // Active = pending or approved, from today onward (upcoming or in progress).
    Booking.countDocuments({ status: { $in: ACTIVE_BOOKING_STATUSES }, date: { $gte: today } }),
    Booking.countDocuments({ status: 'pending', date: { $gte: today } }),
    Room.countDocuments({ status: 'available' }),
    Room.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    computeUtilization({ from: today, to: today }),
    computeUtilization({ from: periodFrom, to: today }),
  ]);

  return {
    generatedAt: new Date(),
    totals: { rooms: totalRooms, users: totalUsers, bookings: totalBookings, activeBookings, pendingApprovals, availableRooms },
    breakdown: {
      roomsByStatus: countsByKey(roomRows, ROOM_STATUSES),
      usersByRole: countsByKey(userRows, USER_ROLES),
      bookingsByStatus: countsByKey(bookingRows, BOOKING_STATUSES),
    },
    utilization: {
      operatingHours: { open: env.booking.openTime, close: env.booking.closeTime },
      today: todayUtilization,
      period: periodUtilization,
    },
  };
};

// -------------------------------------------------------------- room analytics
export const getRoomAnalytics = async (q) => {
  const today = getLocalToday();
  const to = q.dateTo ? parseDateOnly(q.dateTo) : today;
  const from = q.dateFrom ? parseDateOnly(q.dateFrom) : addDays(to, -29);

  if (to < from) throw new ApiError(400, 'dateTo cannot be before dateFrom', null, 'INVALID_RANGE');
  const days = daysBetween(from, to);
  if (days > 366) throw new ApiError(400, 'The date range cannot exceed 366 days', null, 'INVALID_RANGE');

  const top = q.top ?? 5;
  const page = q.page ?? 1;
  const limit = q.limit ?? 20;
  const availablePerRoom = days * operatingMinutesPerDay();

  const [rooms, rows] = await Promise.all([
    Room.find({ status: { $ne: 'inactive' } })
      .select('name roomId building floor capacity roomType status')
      .lean(),
    Booking.aggregate([
      { $match: { date: { $gte: from, $lte: to } } },
      { $group: { _id: { roomId: '$roomId', status: '$status' }, count: { $sum: 1 }, minutes: { $sum: durationMinutes } } },
    ]),
  ]);

  // Build one stats record per room (rooms with no bookings are included, with zeros).
  const stats = new Map(
    rooms.map((room) => [
      String(room._id),
      {
        room: {
          id: String(room._id),
          roomId: room.roomId,
          name: room.name,
          building: room.building,
          floor: room.floor,
          capacity: room.capacity,
          roomType: room.roomType,
          status: room.status,
        },
        byStatus: Object.fromEntries(BOOKING_STATUSES.map((status) => [status, 0])),
        bookedMinutes: 0,
      },
    ])
  );

  for (const row of rows) {
    const entry = stats.get(String(row._id.roomId));
    if (!entry) continue; // inactive or deleted rooms are not part of the analytics
    entry.byStatus[row._id.status] = row.count;
    if (UTILIZED_STATUSES.includes(row._id.status)) entry.bookedMinutes += row.minutes;
  }

  const perRoom = [...stats.values()].map((entry) => {
    const { byStatus } = entry;
    const bookingCount = byStatus.approved + byStatus.completed + byStatus.no_show; // bookings that reached approval
    const resolved = byStatus.completed + byStatus.no_show;
    return {
      room: entry.room,
      bookingCount,
      totalRequests: Object.values(byStatus).reduce((a, b) => a + b, 0),
      byStatus,
      bookedMinutes: entry.bookedMinutes,
      utilizationPercent:
        availablePerRoom > 0 ? Math.min(100, round1((entry.bookedMinutes / availablePerRoom) * 100)) : 0,
      noShowCount: byStatus.no_show,
      noShowRate: resolved > 0 ? round1((byStatus.no_show / resolved) * 100) : null,
    };
  });

  const byName = (a, b) => a.room.name.localeCompare(b.room.name);
  const mostBookedOrder = (a, b) =>
    b.bookingCount - a.bookingCount || b.utilizationPercent - a.utilizationPercent || byName(a, b);
  const leastBookedOrder = (a, b) =>
    a.bookingCount - b.bookingCount || a.utilizationPercent - b.utilizationPercent || byName(a, b);

  const ranked = [...perRoom].sort(mostBookedOrder);
  const totalNoShows = perRoom.reduce((sum, r) => sum + r.byStatus.no_show, 0);
  const totalResolved = perRoom.reduce((sum, r) => sum + r.byStatus.completed + r.byStatus.no_show, 0);
  const totalBooked = perRoom.reduce((sum, r) => sum + r.bookedMinutes, 0);
  const totalAvailable = perRoom.length * availablePerRoom;

  return {
    period: { from: formatDateOnly(from), to: formatDateOnly(to), days },
    summary: {
      rooms: perRoom.length,
      bookings: perRoom.reduce((sum, r) => sum + r.bookingCount, 0),
      utilizationPercent: totalAvailable > 0 ? Math.min(100, round1((totalBooked / totalAvailable) * 100)) : 0,
    },
    mostBooked: ranked.slice(0, top),
    leastBooked: [...perRoom].sort(leastBookedOrder).slice(0, top),
    noShows: {
      count: totalNoShows,
      resolvedBookings: totalResolved, // completed + no-show: bookings whose outcome is known
      rate: totalResolved > 0 ? round1((totalNoShows / totalResolved) * 100) : null,
      byRoom: perRoom
        .filter((r) => r.noShowCount > 0)
        .sort((a, b) => b.noShowCount - a.noShowCount || byName(a, b))
        .slice(0, top)
        .map((r) => ({ room: r.room, noShowCount: r.noShowCount, noShowRate: r.noShowRate })),
    },
    rooms: ranked.slice((page - 1) * limit, page * limit),
    pagination: buildPagination(page, limit, ranked.length),
  };
};
