// One-time cleanup of the retired per-booking QR design:
//  - removes the plain-text `qrToken` that early versions stored on bookings (and its index)
//  - drops the `qrpasses` collection used by the per-booking pass system
// Room QR codes (permanent, one per room) replace both. Usage: npm run migrate:legacy-qr
// Usage: npm run migrate:legacy-qr
import '../config/env.js';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';

const run = async () => {
  await connectDB();
  const bookings = mongoose.connection.collection('bookings'); // native driver: bypasses the schema

  const result = await bookings.updateMany({ qrToken: { $exists: true } }, { $unset: { qrToken: '' } });
  console.log(`Removed legacy qrToken from ${result.modifiedCount} booking(s).`);

  const hasQrPasses = (await mongoose.connection.db.listCollections({ name: 'qrpasses' }).toArray()).length > 0;
  if (hasQrPasses) {
    await mongoose.connection.db.dropCollection('qrpasses');
    console.log('Dropped the old qrpasses collection.');
  } else {
    console.log('No old qrpasses collection to drop.');
  }

  try {
    await bookings.dropIndex('qrToken_1');
    console.log('Dropped legacy index qrToken_1.');
  } catch (error) {
    if (error.codeName === 'IndexNotFound' || error.code === 27 || /index not found/i.test(error.message)) {
      console.log('No legacy qrToken index to drop.');
    } else {
      throw error;
    }
  }
};

run()
  .catch((error) => {
    console.error('Cleanup failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.connection.close());
