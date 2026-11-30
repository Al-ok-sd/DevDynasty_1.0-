// Creates the FIRST admin account (public registration can never create admins).
// Usage: set ADMIN_EMAIL, ADMIN_PASSWORD (and optionally ADMIN_FULL_NAME) in .env, then: npm run seed:admin
import '../config/env.js';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import User from '../models/User.js';

const run = async () => {
  const { ADMIN_FULL_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env before running the seed.');
  }

  await connectDB();

  const email = ADMIN_EMAIL.trim().toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    console.log(`A user with email ${email} already exists (role: ${existing.role}). Nothing changed.`);
    return;
  }

  await User.create({
    fullName: ADMIN_FULL_NAME || 'System Administrator',
    email,
    password: ADMIN_PASSWORD, // hashed by the model
    role: 'admin',
    isEmailVerified: true,
  });
  console.log(`Admin account created for ${email}. Remove ADMIN_PASSWORD from .env now.`);
};

run()
  .catch((error) => {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.connection.close());
