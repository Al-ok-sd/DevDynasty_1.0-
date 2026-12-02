import mongoose from 'mongoose';
import env, { assertConfig } from './config/env.js';
import connectDB from './config/db.js';
import app from './app.js';
import { initDatabase } from './config/initDatabase.js';
import { startBookingMaintenance, stopBookingMaintenance } from './services/bookingMaintenance.service.js';

let server;

const startServer = async () => {
  try {
    assertConfig();
    await connectDB();
    await initDatabase();
    server = app.listen(env.port, () => {
      console.log(`Sentinel API running in ${env.nodeEnv} mode on port ${env.port}`);
      if (process.env.VERCEL !== '1') startBookingMaintenance();
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

const shutdown = async (signal) => {
  console.log(`${signal} received. Shutting down gracefully...`);
  stopBookingMaintenance();
  if (server) {
    server.close(async () => {
      await mongoose.connection.close();
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection:', reason);
  shutdown('unhandledRejection');
});

startServer();
