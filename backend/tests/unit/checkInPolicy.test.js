import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateRoomToken, isWellFormedRoomToken, tokenFingerprint, computeCheckInWindow, evaluateCheckInWindow,
} from '../../src/utils/checkInPolicy.js';

describe('room QR identity', () => {
  it('is random, unique, URL-safe and 32 characters', () => {
    const tokens = new Set(Array.from({ length: 5000 }, generateRoomToken));
    assert.equal(tokens.size, 5000);
    for (const token of [...tokens].slice(0, 50)) assert.match(token, /^[A-Za-z0-9_-]{32}$/);
  });

  it('is validated strictly before any database lookup', () => {
    assert.equal(isWellFormedRoomToken(generateRoomToken()), true);
    for (const bad of ['', 'short', 'x'.repeat(33), 'has space in it 123456789012345678', { $ne: null }, null, undefined, 42, 'a'.repeat(31) + '!']) {
      assert.equal(isWellFormedRoomToken(bad), false, String(bad));
    }
  });

  it('fingerprints for logs without revealing the token', () => {
    const token = generateRoomToken();
    const fingerprint = tokenFingerprint(token);
    assert.match(fingerprint, /^[a-f0-9]{12}$/);
    assert.equal(tokenFingerprint(token), fingerprint);
    assert.ok(!token.includes(fingerprint));
  });
});

describe('check-in window (default 10 minutes before, 10 minutes after)', () => {
  // 10:00 booking, 10:00-12:00, on the Asia/Dhaka clock (UTC+6): 04:00Z - 06:00Z
  const startsAt = new Date('2026-11-29T04:00:00Z');
  const endsAt = new Date('2026-11-29T06:00:00Z');
  const window = computeCheckInWindow({ startsAt, endsAt, earlyMinutes: 10, graceMinutes: 10 });

  it('matches the specified example: 09:50 - 10:10', () => {
    assert.equal(window.opensAt.toISOString(), '2026-11-29T03:50:00.000Z'); // 09:50 Dhaka
    assert.equal(window.closesAt.toISOString(), '2026-11-29T04:10:00.000Z'); // 10:10 Dhaka
  });

  it('allows check-in inside the window (inclusive) and refuses outside it', () => {
    assert.equal(evaluateCheckInWindow(window, new Date('2026-11-29T03:49:59Z')), 'TOO_EARLY');
    assert.equal(evaluateCheckInWindow(window, new Date('2026-11-29T03:50:00Z')), null);
    assert.equal(evaluateCheckInWindow(window, new Date('2026-11-29T04:00:00Z')), null);
    assert.equal(evaluateCheckInWindow(window, new Date('2026-11-29T04:10:00Z')), null);
    assert.equal(evaluateCheckInWindow(window, new Date('2026-11-29T04:10:01Z')), 'WINDOW_CLOSED');
  });

  it('is configurable and never extends past the end of the booking', () => {
    const wide = computeCheckInWindow({ startsAt, endsAt, earlyMinutes: 30, graceMinutes: 15 });
    assert.equal(wide.opensAt.toISOString(), '2026-11-29T03:30:00.000Z');
    assert.equal(wide.closesAt.toISOString(), '2026-11-29T04:15:00.000Z');
    const clamped = computeCheckInWindow({ startsAt, endsAt, earlyMinutes: 0, graceMinutes: 9999 });
    assert.equal(clamped.closesAt.toISOString(), endsAt.toISOString());
  });
});
