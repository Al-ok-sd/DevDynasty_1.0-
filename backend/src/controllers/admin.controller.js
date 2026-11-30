import { matchedData } from 'express-validator';
import asyncHandler from '../utils/asyncHandler.js';
import { toUserResponse } from '../utils/userSerializer.js';
import { toBookingResponse } from '../utils/bookingSerializer.js';
import { toAdminRoomResponse } from '../utils/roomSerializer.js';
import { toSecurityLogResponse } from '../utils/securityLogSerializer.js';
import * as bookingService from '../services/booking.service.js';
import * as adminUserService from '../services/adminUser.service.js';
import * as analyticsService from '../services/analytics.service.js';
import * as securityLogService from '../services/securityLog.service.js';
import * as maintenanceService from '../services/roomMaintenance.service.js';
import * as roomQrService from '../services/roomQr.service.js';

const bodyData = (req) => matchedData(req, { locations: ['body'] });
const queryData = (req) => matchedData(req, { locations: ['query'] });

// ---- dashboard & analytics ----
export const getDashboard = asyncHandler(async (req, res) => {
  const data = await analyticsService.getDashboard(queryData(req));
  res.status(200).json({ success: true, data });
});

export const getRoomAnalytics = asyncHandler(async (req, res) => {
  const data = await analyticsService.getRoomAnalytics(queryData(req));
  res.status(200).json({ success: true, data });
});

// ---- users ----
export const listUsers = asyncHandler(async (req, res) => {
  const { users, pagination } = await adminUserService.listUsers(queryData(req));
  res.status(200).json({ success: true, data: { users: users.map(toUserResponse), pagination } });
});

export const getUser = asyncHandler(async (req, res) => {
  const { user, bookingSummary } = await adminUserService.getUser(req.params.id);
  res.status(200).json({ success: true, data: { user: toUserResponse(user), bookingSummary } });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const { user, activeBookings } = await adminUserService.setUserStatus(req.params.id, bodyData(req), req.user, req);

  res.status(200).json({
    success: true,
    message: user.isActive
      ? 'Account activated'
      : activeBookings > 0
        ? `Account deactivated. The user still has ${activeBookings} upcoming booking(s), which were not changed.`
        : 'Account deactivated',
    data: { user: toUserResponse(user), ...(!user.isActive && { upcomingBookings: activeBookings }) },
  });
});

export const updateUserRole = asyncHandler(async (req, res) => {
  const { user, previousRole } = await adminUserService.setUserRole(req.params.id, bodyData(req), req.user, req);

  res.status(200).json({
    success: true,
    message: `Role changed from ${previousRole} to ${user.role}`,
    data: { user: toUserResponse(user), previousRole },
  });
});

// ---- bookings (same engine and filters as the booking list) ----
export const listBookings = asyncHandler(async (req, res) => {
  const { bookings, pagination } = await bookingService.listAllBookings(queryData(req));

  res.status(200).json({
    success: true,
    data: {
      bookings: bookings.map((b) => toBookingResponse(b, { includeUser: true, includeHistoryActors: true })),
      pagination,
    },
  });
});

// ---- security monitoring ----
export const listSecurityLogs = asyncHandler(async (req, res) => {
  const { logs, pagination, summary } = await securityLogService.listSecurityLogs(queryData(req));

  res.status(200).json({
    success: true,
    data: { summary, logs: logs.map(toSecurityLogResponse), pagination },
  });
});

// ---- room maintenance ----
export const getAffectedBookings = asyncHandler(async (req, res) => {
  const { room, bookings, summary, pagination } = await maintenanceService.listAffectedBookings(
    req.params.id,
    queryData(req)
  );

  res.status(200).json({
    success: true,
    data: {
      room: toAdminRoomResponse(room),
      summary,
      bookings: bookings.map((b) => toBookingResponse(b, { includeUser: true })),
      pagination,
    },
  });
});

export const updateRoomMaintenance = asyncHandler(async (req, res) => {
  const input = bodyData(req);
  const result = await maintenanceService.setRoomMaintenance(req.params.id, input, req.user, req);

  if (input.status === 'available') {
    return res.status(200).json({
      success: true,
      message: 'Room restored to available. Previously cancelled bookings are not reinstated.',
      data: { room: toAdminRoomResponse(result.room), upcomingBookings: result.upcomingBookings },
    });
  }

  const { affected } = result;
  const message =
    affected.cancelled > 0
      ? `Room placed under maintenance. ${affected.cancelled} booking(s) were cancelled and their owners notified.`
      : affected.keptForReview > 0
        ? `Room placed under maintenance. ${affected.keptForReview} booking(s) were kept for review; they cannot be used while the room is under maintenance.`
        : 'Room placed under maintenance';

  return res.status(200).json({
    success: true,
    message,
    data: { room: toAdminRoomResponse(result.room), affected },
  });
});

// ---- permanent room QR codes ----
export const generateRoomQr = asyncHandler(async (req, res) => {
  const data = await roomQrService.generateRoomQr(req.params.roomId, req.user, req);
  res.status(201).json({ success: true, message: 'Room QR code generated', data });
});

export const regenerateRoomQr = asyncHandler(async (req, res) => {
  const data = await roomQrService.regenerateRoomQr(req.params.roomId, req.user, req);
  res.status(200).json({
    success: true,
    message: 'Room QR code regenerated. The previous QR code no longer works: print and replace the sign on the door.',
    data,
  });
});

export const getRoomQr = asyncHandler(async (req, res) => {
  const data = await roomQrService.getRoomQr(req.params.roomId);
  res.status(200).json({ success: true, data });
});

export const setRoomQrStatus = asyncHandler(async (req, res) => {
  const data = await roomQrService.setRoomQrStatus(req.params.roomId, bodyData(req), req.user, req);
  res.status(200).json({
    success: true,
    message: data.qr.active ? 'Room QR code activated' : 'Room QR code deactivated. Scans of the printed code will be refused.',
    data,
  });
});
