import { matchedData } from 'express-validator';
import asyncHandler from '../utils/asyncHandler.js';
import { toRoomResponse } from '../utils/roomSerializer.js';
import * as roomService from '../services/room.service.js';

// matchedData() keeps only validated fields, so unexpected body fields are dropped.
const bodyData = (req) => matchedData(req, { locations: ['body'] });
const queryData = (req) => matchedData(req, { locations: ['query'] });

export const getRooms = asyncHandler(async (req, res) => {
  const { rooms, pagination } = await roomService.listRooms(queryData(req), req.user);

  res.status(200).json({
    success: true,
    data: { rooms: rooms.map(toRoomResponse), pagination },
  });
});

export const getRoom = asyncHandler(async (req, res) => {
  const room = await roomService.getRoom(req.params.id, req.user);

  res.status(200).json({ success: true, data: { room: toRoomResponse(room) } });
});

export const createRoom = asyncHandler(async (req, res) => {
  const room = await roomService.createRoom(bodyData(req), req.user, req);

  res.status(201).json({
    success: true,
    message: 'Room created successfully',
    data: { room: toRoomResponse(room) },
  });
});

export const updateRoom = asyncHandler(async (req, res) => {
  const { room, upcomingActiveBookings } = await roomService.updateRoom(
    req.params.id,
    bodyData(req),
    req.user,
    req
  );

  res.status(200).json({
    success: true,
    message:
      upcomingActiveBookings > 0
        ? `Room updated. ${upcomingActiveBookings} upcoming booking(s) for this room need review.`
        : 'Room updated successfully',
    data: { room: toRoomResponse(room), upcomingActiveBookings },
  });
});

export const deleteRoom = asyncHandler(async (req, res) => {
  const { action, room } = await roomService.deleteRoom(req.params.id, req.user, req);

  res.status(200).json({
    success: true,
    message:
      action === 'deactivated'
        ? 'Room has booking history, so it was deactivated instead of deleted'
        : 'Room deleted successfully',
    data: { action, room: toRoomResponse(room) },
  });
});

export const getRoomAvailability = asyncHandler(async (req, res) => {
  const availability = await roomService.getAvailability(req.params.id, queryData(req), req.user);

  res.status(200).json({ success: true, data: availability });
});
