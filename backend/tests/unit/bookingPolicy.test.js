import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateBookingWindow, listSlotStarts, instantFor, localToday } from '../../src/utils/bookingPolicy.js';

const settings = { slotMinutes: 30, maxDurationMinutes: 240, maxAdvanceDays: 30, openMinutes: 480, closeMinutes: 1200, offsetMinutes: 360 };
const now = new Date('2026-11-28T04:00:00Z'); // 10:00 in Dhaka (UTC+6)
const day = (s) => new Date(`${s}T00:00:00.000Z`);
const check = (date, startTime, endTime) => evaluateBookingWindow({ date: day(date), startTime, endTime }, settings, now);

describe('booking window rules', () => {
  it('accepts a valid booking', () => {
    assert.equal(check('2026-12-01', '09:00', '10:30'), null);
    assert.equal(check('2026-12-01', '19:00', '20:00'), null); // ending exactly at closing time
  });

  it('rejects bad ranges, alignment, duration and operating hours', () => {
    assert.equal(check('2026-12-01', '10:00', '10:00').code, 'INVALID_TIME_RANGE');
    assert.equal(check('2026-12-01', '11:00', '10:00').code, 'INVALID_TIME_RANGE');
    assert.equal(check('2026-12-01', '09:10', '10:00').code, 'INVALID_SLOT_ALIGNMENT');
    assert.equal(check('2026-12-01', '09:00', '13:30').code, 'DURATION_EXCEEDED');
    assert.equal(check('2026-12-01', '07:30', '08:30').code, 'OUTSIDE_OPERATING_HOURS');
    assert.equal(check('2026-12-01', '19:30', '20:30').code, 'OUTSIDE_OPERATING_HOURS');
  });

  it('rejects the past using the campus clock', () => {
    assert.equal(check('2026-11-28', '09:00', '09:30').code, 'BOOKING_IN_PAST');
    assert.equal(check('2026-11-27', '12:00', '13:00').code, 'BOOKING_IN_PAST');
    assert.equal(check('2026-11-28', '10:30', '11:00'), null);
  });

  it('enforces the advance-booking limit', () => {
    assert.equal(check('2026-12-28', '09:00', '10:00'), null);
    assert.equal(check('2026-12-29', '09:00', '10:00').code, 'TOO_FAR_AHEAD');
  });

  it('handles the time-zone offset', () => {
    assert.equal(localToday(new Date('2026-11-27T23:00:00Z'), 360).toISOString(), '2026-11-28T00:00:00.000Z');
    assert.equal(instantFor(day('2026-12-01'), 540, 360).toISOString(), '2026-12-01T03:00:00.000Z');
  });

  it('overlapping bookings always share a slot; back-to-back bookings do not', () => {
    const a = new Set(listSlotStarts('09:00', '10:30', 30));
    assert.deepEqual(listSlotStarts('09:00', '10:30', 30), [540, 570, 600]);
    assert.equal(listSlotStarts('10:00', '11:00', 30).some((s) => a.has(s)), true);
    assert.equal(listSlotStarts('10:30', '11:30', 30).some((s) => a.has(s)), false);
  });
});
