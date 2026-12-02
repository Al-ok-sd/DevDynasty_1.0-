import { timingSafeEqual } from 'node:crypto';

export const isValidCronAuthorization = (authorization, secret) => {
  if (typeof authorization !== 'string' || !secret) return false;

  const parts = authorization.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return false;

  const provided = Buffer.from(parts[1]);
  const expected = Buffer.from(secret);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
};
