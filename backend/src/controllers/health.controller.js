import mongoose from 'mongoose';
import asyncHandler from '../utils/asyncHandler.js';

export const getHealth = asyncHandler(async (req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;
  res.status(databaseConnected ? 200 : 503).json({
    success: databaseConnected,
    message: databaseConnected ? 'CampusSpace API is operational' : 'CampusSpace API is unavailable',
    data: { database: databaseConnected ? 'connected' : 'disconnected' },
  });
});
