import { Router } from 'express';
import * as adminController from '../controllers/admin.controller.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireAdmin } from '../middleware/roleMiddleware.js';
import validate from '../middleware/validate.js';
import noStore from '../middleware/noStore.js';
import { adminWriteLimiter } from '../middleware/rateLimiter.js';
import { roomIdParam } from '../validators/room.validators.js';
import { adminListValidator } from '../validators/booking.validators.js';
import {
  userIdParam,
  dashboardValidator,
  listUsersValidator,
  userStatusValidator,
  userRoleValidator,
  securityLogsValidator,
  roomAnalyticsValidator,
  affectedBookingsValidator,
  maintenanceValidator,
  roomQrParam,
  roomQrStatusValidator,
} from '../validators/admin.validators.js';

const router = Router();

// EVERY admin endpoint requires a logged-in administrator (non-admins get 403, which is logged),
// and responses contain personal data, so they must never be cached.
router.use(authenticate, requireAdmin, noStore);

router.get('/dashboard', dashboardValidator, validate, adminController.getDashboard);

router.get('/users', listUsersValidator, validate, adminController.listUsers);
router.get('/users/:id', userIdParam, validate, adminController.getUser);
router.patch('/users/:id/status', adminWriteLimiter, userIdParam, userStatusValidator, validate, adminController.updateUserStatus);
router.patch('/users/:id/role', adminWriteLimiter, userIdParam, userRoleValidator, validate, adminController.updateUserRole);

router.get('/bookings', adminListValidator, validate, adminController.listBookings);

router.get('/security-logs', securityLogsValidator, validate, adminController.listSecurityLogs);

router.get('/analytics/rooms', roomAnalyticsValidator, validate, adminController.getRoomAnalytics);

router.get('/rooms/:id/affected-bookings', roomIdParam, affectedBookingsValidator, validate, adminController.getAffectedBookings);
router.patch('/rooms/:id/maintenance', adminWriteLimiter, roomIdParam, maintenanceValidator, validate, adminController.updateRoomMaintenance);

// Permanent room QR codes (printed and attached to the room door)
router.post('/rooms/:roomId/generate-qr', adminWriteLimiter, roomQrParam, validate, adminController.generateRoomQr);
router.post('/rooms/:roomId/regenerate-qr', adminWriteLimiter, roomQrParam, validate, adminController.regenerateRoomQr);
router.get('/rooms/:roomId/qr', roomQrParam, validate, adminController.getRoomQr);
router.patch('/rooms/:roomId/qr/status', adminWriteLimiter, roomQrParam, roomQrStatusValidator, validate, adminController.setRoomQrStatus);

export default router;
