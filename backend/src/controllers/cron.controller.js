import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import env from '../config/env.js';
import { runBookingMaintenance } from '../services/bookingMaintenance.service.js';
import { isValidCronAuthorization } from '../utils/cronAuthorization.js';

export const runVercelMaintenance = asyncHandler(async (req, res) => {
  if (!env.cronSecret) {
    throw new ApiError(503, 'Scheduled maintenance is not configured', null, 'CRON_NOT_CONFIGURED');
  }
  if (!isValidCronAuthorization(req.get('authorization'), env.cronSecret)) {
    throw new ApiError(401, 'Unauthorized scheduled maintenance request', null, 'CRON_UNAUTHORIZED');
  }

  const summary = await runBookingMaintenance();
  res.status(200).json({ success: true, message: 'Booking maintenance completed', data: summary });
});
