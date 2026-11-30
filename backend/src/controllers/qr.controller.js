import { matchedData } from 'express-validator';
import asyncHandler from '../utils/asyncHandler.js';
import env from '../config/env.js';
import { toCheckInResponse } from '../utils/checkInSerializer.js';
import * as qrService from '../services/qr.service.js';

const toRoomSummary = (room) => ({ id: String(room._id), name: room.name, building: room.building, floor: room.floor });

// Step 1: scanned token -> room. No booking information is revealed here.
export const identifyRoom = asyncHandler(async (req, res) => {
  const { roomToken } = matchedData(req, { locations: ['body'] });
  const room = await qrService.identifyRoom(roomToken, req.user, req);

  res.status(200).json({ success: true, room: toRoomSummary(room) });
});

// Step 2: the caller's own bookings that may be checked in right now.
export const getEligibleBooking = asyncHandler(async (req, res) => {
  const { roomToken } = matchedData(req, { locations: ['query'] });
  const { booking, room, window } = await qrService.getEligibleBooking(roomToken, req.user, req);

  res.status(200).json({
    success: true,
    booking: {
      id: String(booking._id),
      bookingId: booking.bookingId,
      room: toRoomSummary(room),
      date: new Date(booking.date).toISOString().slice(0, 10),
      startTime: booking.startTime,
      endTime: booking.endTime,
      purpose: booking.purpose,
      participants: booking.participants,
      checkInStatus: booking.checkInStatus ?? 'pending',
      checkInWindow: {
        opensAt: window.opensAt.toISOString(),
        closesAt: window.closesAt.toISOString(),
        timezone: env.timezone,
      },
    },
  });
});

// Step 3: the user confirms their presence.
export const checkIn = asyncHandler(async (req, res) => {
  const { roomToken, bookingId } = matchedData(req, { locations: ['body'] });
  const result = await qrService.checkIn(roomToken, bookingId, req.user, req);

  res.status(200).json({
    success: true,
    message: 'CHECK-IN SUCCESSFUL',
    booking: {
      bookingId: result.booking.bookingId,
      room: result.room.name,
      checkInStatus: result.booking.checkInStatus,
      checkedInAt: result.checkedInAt.toISOString(),
      checkedInAtLocal: result.checkedInAtLocal,
      timezone: result.timezone,
    },
  });
});

export const getCheckInHistory = asyncHandler(async (req, res) => {
  const { logs, pagination } = await qrService.listCheckIns(matchedData(req, { locations: ['query'] }));

  res.status(200).json({ success: true, data: { checkIns: logs.map(toCheckInResponse), pagination } });
});
