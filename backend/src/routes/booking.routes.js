import { Router } from 'express';
import * as bookingController from '../controllers/booking.controller.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireAdmin } from '../middleware/roleMiddleware.js';
import validate from '../middleware/validate.js';
import { createBookingLimiter } from '../middleware/rateLimiter.js';
import {
  bookingIdParam,
  createBookingValidator,
  myBookingsValidator,
  adminListValidator,
  reasonValidator,
} from '../validators/booking.validators.js';

const router = Router();

router.use(authenticate);

// Any logged-in user
router.post('/', createBookingLimiter, createBookingValidator, validate, bookingController.createBooking);
router.get('/my-bookings', myBookingsValidator, validate, bookingController.getMyBookings); // before /:id

// Admin only (role check runs before validation)
router.get('/', requireAdmin, adminListValidator, validate, bookingController.listBookings);
router.post('/maintenance/run', requireAdmin, bookingController.runMaintenance);

// Owner or admin (ownership is enforced in the service)
router.get('/:id', bookingIdParam, validate, bookingController.getBooking);
router.patch('/:id/cancel', bookingIdParam, reasonValidator, validate, bookingController.cancelBooking);

// Admin only
router.patch('/:id/approve', requireAdmin, bookingIdParam, validate, bookingController.approveBooking);
router.patch('/:id/reject', requireAdmin, bookingIdParam, reasonValidator, validate, bookingController.rejectBooking);

export default router;
