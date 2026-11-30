// Gives every existing room that has no QR identity one (rooms created through the API get theirs automatically).
// Usage: npm run backfill:room-qr   (then print each room's code from GET /api/admin/rooms/:roomId/qr)
import '../config/env.js';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import Room from '../models/Room.js';
import { generateRoomToken } from './checkInPolicy.js';

const run = async () => {
  await connectDB();
  await Room.init();

  const rooms = await Room.find({ $or: [{ qrCodeId: { $exists: false } }, { qrCodeId: null }] }).select('roomId name');
  let created = 0;
  for (const room of rooms) {
    // conditional update: never overwrites a QR identity created in the meantime
    const result = await Room.updateOne(
      { _id: room._id, $or: [{ qrCodeId: { $exists: false } }, { qrCodeId: null }] },
      { $set: { qrCodeId: generateRoomToken(), qrCodeActive: true, qrCodeGeneratedAt: new Date() } }
    );
    if (result.modifiedCount === 1) created += 1;
  }
  console.log(`Created a QR identity for ${created} room(s); ${rooms.length - created} already had one.`);
};

run()
  .catch((error) => {
    console.error('Backfill failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.connection.close());
