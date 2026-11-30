// Pure check-in rules for permanent room QR codes (no database, no env), so they are easy to test.
import crypto from 'crypto';

// 24 random bytes (192 bits) from the OS CSPRNG, URL-safe, 32 characters. It encodes NO room or personal data.
export const generateRoomToken = () => crypto.randomBytes(24).toString('base64url');

export const ROOM_TOKEN_REGEX = /^[A-Za-z0-9_-]{32}$/;
export const isWellFormedRoomToken = (value) => typeof value === 'string' && ROOM_TOKEN_REGEX.test(value);

// Short hash prefix used in logs to correlate attempts without ever storing the token itself.
export const tokenFingerprint = (token) => crypto.createHash('sha256').update(String(token), 'utf8').digest('hex').slice(0, 12);

/**
 * Check-in window of a booking: from (start - early) to (start + grace), never later than the booking end.
 * Default 10 + 10 minutes: a 10:00 booking can be checked in between 09:50 and 10:10 (inclusive).
 */
export const computeCheckInWindow = ({ startsAt, endsAt, earlyMinutes, graceMinutes }) => ({
  opensAt: new Date(startsAt.getTime() - earlyMinutes * 60 * 1000),
  closesAt: new Date(Math.min(startsAt.getTime() + graceMinutes * 60 * 1000, endsAt.getTime())),
});

/** null when `now` is inside the window, otherwise 'TOO_EARLY' or 'WINDOW_CLOSED'. */
export const evaluateCheckInWindow = ({ opensAt, closesAt }, now) => {
  if (now < opensAt) return 'TOO_EARLY';
  if (now > closesAt) return 'WINDOW_CLOSED';
  return null;
};
