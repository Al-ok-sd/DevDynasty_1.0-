import {
  User,
  Room,
  Booking,
  BookingSlot,
  SecurityLog,
  VerificationToken,
  RevokedToken,
  CheckInLog,
  SystemLock,
  AcademicStore,
} from '../models/index.js';
import { supportsTransactions } from '../utils/transaction.js';

// Builds indexes and REFUSES to start if the index that prevents double booking is missing.
export const initDatabase = async () => {
  await Promise.all(
    [User, Room, Booking, BookingSlot, SecurityLog, VerificationToken, RevokedToken, CheckInLog, SystemLock, AcademicStore].map((model) =>
      model.init()
    )
  );
  await BookingSlot.createIndexes();

  const indexes = await BookingSlot.collection.indexes();
  const hasUniqueSlotIndex = indexes.some(
    (index) =>
      index.unique && index.key?.roomId === 1 && index.key?.date === 1 && index.key?.slot === 1
  );
  if (!hasUniqueSlotIndex) {
    throw new Error('Critical: the unique BookingSlot index is missing; double booking cannot be prevented.');
  }

  const transactions = await supportsTransactions();
  console.log(
    transactions
      ? 'Bookings: using MongoDB transactions + unique slot claims'
      : 'Bookings: transactions unavailable (standalone MongoDB); using unique slot claims with compensation'
  );
};
