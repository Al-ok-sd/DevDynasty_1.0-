import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import roomRoutes from './room.routes.js';
import bookingRoutes from './booking.routes.js';
import qrRoutes from './qr.routes.js';
import adminRoutes from './admin.routes.js';
import academicRoutes from './academic.routes.js';
import cronRoutes from './cron.routes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/rooms', roomRoutes);
router.use('/bookings', bookingRoutes);
router.use('/qr', qrRoutes);
router.use('/admin', adminRoutes);
router.use('/academic', academicRoutes);
router.use('/cron', cronRoutes);

export default router;
