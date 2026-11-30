import { Router } from 'express';
import * as qrController from '../controllers/qr.controller.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireAdmin } from '../middleware/roleMiddleware.js';
import validate from '../middleware/validate.js';
import noStore from '../middleware/noStore.js';
import { qrLimiter } from '../middleware/rateLimiter.js';
import {
  identifyRoomValidator,
  eligibleBookingValidator,
  checkInValidator,
  checkInHistoryValidator,
} from '../validators/qr.validators.js';

const router = Router();

// Scanning a room QR code never confirms attendance by itself: the user must be logged in and must
// explicitly confirm with POST /check-in. None of these responses may be cached.
router.use(authenticate, noStore);

router.post('/identify-room', qrLimiter, identifyRoomValidator, validate, qrController.identifyRoom);
router.get('/eligible-booking', qrLimiter, eligibleBookingValidator, validate, qrController.getEligibleBooking);
router.post('/check-in', qrLimiter, checkInValidator, validate, qrController.checkIn);

// Administrators only
router.get('/check-ins', requireAdmin, checkInHistoryValidator, validate, qrController.getCheckInHistory);

export default router;
