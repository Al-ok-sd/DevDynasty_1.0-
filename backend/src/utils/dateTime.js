import env from '../config/env.js';
import { instantFor } from './bookingPolicy.js';

// Booking dates are stored as UTC midnight of the calendar date (see Booking model).
export const parseDateOnly = (value) => new Date(`${value}T00:00:00.000Z`);
export const formatDateOnly = (date) => date.toISOString().slice(0, 10);

// "Now" on the campus clock. Read it with UTC getters.
const getLocalNow = () => new Date(Date.now() + env.localUtcOffsetMinutes * 60 * 1000);

// Today's campus calendar date, as UTC midnight (comparable with Booking.date).
export const getLocalToday = () => {
  const now = getLocalNow();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
};

export const getLocalMinutesNow = () => {
  const now = getLocalNow();
  return now.getUTCHours() * 60 + now.getUTCMinutes();
};

export const addDays = (date, days) => new Date(date.getTime() + days * 24 * 60 * 60 * 1000);

// Converts campus calendar days into exact moments: [start of dateFrom, end of dateTo).
export const campusDayRange = (dateFrom, dateTo) => {
  const range = {};
  if (dateFrom) range.$gte = instantFor(parseDateOnly(dateFrom), 0, env.localUtcOffsetMinutes);
  if (dateTo) range.$lt = instantFor(parseDateOnly(dateTo), 24 * 60, env.localUtcOffsetMinutes);
  return range;
};

// "2026-11-29T16:05:00": the given moment on the campus clock, without a zone suffix.
export const formatLocalIso = (date) =>
  new Date(date.getTime() + env.localUtcOffsetMinutes * 60 * 1000).toISOString().slice(0, 19);
