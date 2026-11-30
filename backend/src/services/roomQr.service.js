import env from '../config/env.js';
import Room from '../models/Room.js';
import ApiError from '../utils/ApiError.js';
import { generateRoomToken } from '../utils/checkInPolicy.js';
import { logSecurityEvent } from '../utils/securityLogger.js';

const notFound = () => new ApiError(404, 'Room not found', null, 'ROOM_NOT_FOUND');
const isDuplicateKeyError = (error) => error?.code === 11000 || error?.cause?.code === 11000;
const ROOM_FIELDS = 'name roomId building floor status qrCodeActive qrCodeGeneratedAt +qrCodeId';

/** The text encoded in the printed QR code: an opaque token inside a link to the frontend check-in page. */
export const buildQrUrl = (token) => `${env.qr.baseUrl}${env.qr.checkInPath}?roomToken=${encodeURIComponent(token)}`;

// Ready-to-print images. Needs the optional "qrcode" package; without it the frontend can still draw the
// QR code from `destinationUrl` (for example with qrcode.react).
const renderImages = async (text) => {
  try {
    const module = await import('qrcode');
    const QRCode = module.default ?? module;
    const options = { errorCorrectionLevel: 'M', margin: 2 };
    const [pngDataUrl, svg] = await Promise.all([
      QRCode.toDataURL(text, { ...options, width: 512 }),
      QRCode.toString(text, { ...options, type: 'svg' }),
    ]);
    return { pngDataUrl, svg };
  } catch (error) {
    console.warn('QR image rendering unavailable:', error.message);
    return { pngDataUrl: null, svg: null };
  }
};

const toQrResponse = async (room) => {
  const destinationUrl = buildQrUrl(room.qrCodeId);
  return {
    room: { id: String(room._id), roomId: room.roomId, name: room.name, building: room.building, floor: room.floor, status: room.status },
    qr: {
      identity: room.qrCodeId, // the opaque token: admin-only, never returned by any other endpoint
      active: room.qrCodeActive,
      generatedAt: room.qrCodeGeneratedAt ?? null,
      destinationUrl,
      image: await renderImages(destinationUrl),
    },
  };
};

// Atomically stores a fresh token. A (practically impossible) token collision is retried.
const assignNewToken = async (roomObjectId, { onlyIfMissing }) => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const filter = { _id: roomObjectId };
    if (onlyIfMissing) filter.$or = [{ qrCodeId: { $exists: false } }, { qrCodeId: null }];
    try {
      return await Room.findOneAndUpdate(
        filter,
        { $set: { qrCodeId: generateRoomToken(), qrCodeActive: true, qrCodeGeneratedAt: new Date() } },
        { new: true }
      ).select(ROOM_FIELDS);
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
    }
  }
  throw new ApiError(500, 'Could not generate a unique QR identity. Please try again.', null, 'QR_GENERATION_FAILED');
};

// ------------------------------------------------------------------ generate
export const generateRoomQr = async (roomId, admin, req) => {
  const room = await Room.findById(roomId).select('+qrCodeId');
  if (!room) throw notFound();
  const exists = () =>
    new ApiError(409, 'This room already has a QR code. Use regenerate-qr to replace it.', null, 'QR_ALREADY_EXISTS');
  if (room.qrCodeId) throw exists();

  const updated = await assignNewToken(room._id, { onlyIfMissing: true });
  if (!updated) throw exists(); // someone generated it at the same moment

  await logSecurityEvent({
    req,
    userId: admin._id,
    action: 'room_qr_generated',
    description: `QR code generated for room ${updated.roomId}`,
  });
  return toQrResponse(updated);
};

// ---------------------------------------------------------------- regenerate
// The previous token stops working immediately: lookups only ever match the current value.
export const regenerateRoomQr = async (roomId, admin, req) => {
  const room = await Room.findById(roomId).select('_id');
  if (!room) throw notFound();

  const updated = await assignNewToken(room._id, { onlyIfMissing: false });
  if (!updated) throw notFound();

  await logSecurityEvent({
    req,
    userId: admin._id,
    action: 'room_qr_regenerated',
    description: `QR code regenerated for room ${updated.roomId}; the previous QR code no longer works`,
    status: 'warning',
  });
  return toQrResponse(updated);
};

// ----------------------------------------------------------------------- read
export const getRoomQr = async (roomId) => {
  const room = await Room.findById(roomId).select(ROOM_FIELDS);
  if (!room) throw notFound();
  if (!room.qrCodeId) {
    throw new ApiError(404, 'This room has no QR code yet. Use generate-qr first.', null, 'QR_NOT_GENERATED');
  }
  return toQrResponse(room);
};

// -------------------------------------------------------------- activate / deactivate
export const setRoomQrStatus = async (roomId, { active, reason }, admin, req) => {
  const updated = await Room.findOneAndUpdate(
    { _id: roomId, qrCodeId: { $type: 'string' } },
    { $set: { qrCodeActive: active } },
    { new: true }
  ).select(ROOM_FIELDS);

  if (!updated) {
    if (!(await Room.exists({ _id: roomId }))) throw notFound();
    throw new ApiError(409, 'This room has no QR code yet. Use generate-qr first.', null, 'QR_NOT_GENERATED');
  }

  await logSecurityEvent({
    req,
    userId: admin._id,
    action: 'room_qr_status_changed',
    description: `QR code of room ${updated.roomId} ${active ? 'activated' : 'deactivated'}${reason ? ` (${reason})` : ''}`,
    status: active ? 'success' : 'warning',
  });
  return toQrResponse(updated);
};
