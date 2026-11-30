import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeFreeSlots, toMinutes, toTimeString } from '../../src/utils/timeSlots.js';

const OPEN = 8 * 60;
const CLOSE = 20 * 60;

describe('time slot maths', () => {
  it('converts between HH:mm and minutes', () => {
    assert.equal(toMinutes('09:05'), 545);
    assert.equal(toTimeString(545), '09:05');
  });

  it('returns the whole day when nothing is booked', () => {
    assert.deepEqual(computeFreeSlots([], OPEN, CLOSE), [{ startTime: '08:00', endTime: '20:00' }]);
  });

  it('returns the gaps between bookings', () => {
    const free = computeFreeSlots(
      [{ startTime: '10:00', endTime: '12:00' }, { startTime: '14:00', endTime: '15:30' }],
      OPEN,
      CLOSE
    );
    assert.deepEqual(free, [
      { startTime: '08:00', endTime: '10:00' },
      { startTime: '12:00', endTime: '14:00' },
      { startTime: '15:30', endTime: '20:00' },
    ]);
  });

  it('handles unsorted and overlapping bookings', () => {
    const free = computeFreeSlots(
      [{ startTime: '11:00', endTime: '13:00' }, { startTime: '09:00', endTime: '12:00' }],
      OPEN,
      CLOSE
    );
    assert.deepEqual(free, [{ startTime: '08:00', endTime: '09:00' }, { startTime: '13:00', endTime: '20:00' }]);
  });

  it('handles full-day, edge and out-of-range bookings', () => {
    assert.deepEqual(computeFreeSlots([{ startTime: '08:00', endTime: '20:00' }], OPEN, CLOSE), []);
    assert.deepEqual(computeFreeSlots([{ startTime: '19:00', endTime: '22:00' }], OPEN, CLOSE), [{ startTime: '08:00', endTime: '19:00' }]);
    assert.deepEqual(computeFreeSlots([], CLOSE + 15, CLOSE), []);
  });
});
