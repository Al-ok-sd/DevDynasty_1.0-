import { matchedData } from 'express-validator';
import asyncHandler from '../utils/asyncHandler.js';
import { toBookingResponse } from '../utils/bookingSerializer.js';
import * as bookingService from '../services/booking.service.js';
import { runBookingMaintenance } from '../services/bookingMaintenance.service.js';

const bodyData = (req) => matchedData(req, { locations: ['body'] });
const queryData = (req) => matchedData(req, { locations: ['query'] });

export const createBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.createBooking(bodyData(req), req.user, req);

  res.status(201).json({
    success: true,
    message:
      booking.status === 'approved'
        ? 'Booking confirmed'
        : 'Booking request submitted and is awaiting approval',
    data: { booking: toBookingResponse(booking) },
  });
});

export const getMyBookings = asyncHandler(async (req, res) => {
  const { bookings, pagination } = await bookingService.listMyBookings(queryData(req), req.user);

  res.status(200).json({
    success: true,
    data: { bookings: bookings.map((b) => toBookingResponse(b)), pagination },
  });
});

export const getBooking = asyncHandler(async (req, res) => {
  const { booking } = await bookingService.getBooking(req.params.id, req.user, req);
  const admin = req.user.role === 'admin';

  res.status(200).json({
    success: true,
    data: {
      booking: toBookingResponse(booking, {
        includeUser: admin,
        includeHistoryActors: admin,
      }),
    },
  });
});

export const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.cancelBooking(req.params.id, req.user, bodyData(req), req);

  res.status(200).json({
    success: true,
    message: 'Booking cancelled. The reserved time has been released.',
    data: { booking: toBookingResponse(booking) },
  });
});

export const listBookings = asyncHandler(async (req, res) => {
  const { bookings, pagination } = await bookingService.listAllBookings(queryData(req));

  res.status(200).json({
    success: true,
    data: { bookings: bookings.map((b) => toBookingResponse(b, { includeUser: true })), pagination },
  });
});

export const approveBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.approveBooking(req.params.id, req.user, req);

  res.status(200).json({
    success: true,
    message: 'Booking approved',
    data: { booking: toBookingResponse(booking, { includeHistoryActors: true }) },
  });
});

export const rejectBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.rejectBooking(req.params.id, req.user, bodyData(req), req);

  res.status(200).json({
    success: true,
    message: 'Booking rejected. The reserved time has been released.',
    data: { booking: toBookingResponse(booking, { includeHistoryActors: true }) },
  });
});

export const runMaintenance = asyncHandler(async (req, res) => {
  const summary = await runBookingMaintenance();

  res.status(200).json({ success: true, message: 'Booking maintenance completed', data: summary });
});
