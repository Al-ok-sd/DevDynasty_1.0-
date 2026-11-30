import { Router } from 'express';
import * as roomController from '../controllers/room.controller.js';
import { authenticate, optionalAuth } from '../middleware/authMiddleware.js';
import { requireAdmin } from '../middleware/roleMiddleware.js';
import validate from '../middleware/validate.js';
import {
  roomIdParam,
  listRoomsValidator,
  createRoomValidator,
  updateRoomValidator,
  availabilityValidator,
} from '../validators/room.validators.js';

const router = Router();

// Room catalogue and availability contain no user data, so public browsing is allowed.
router.get('/', optionalAuth, listRoomsValidator, validate, roomController.getRooms);
router.get('/:id/availability', optionalAuth, roomIdParam, availabilityValidator, validate, roomController.getRoomAvailability);
router.get('/:id', optionalAuth, roomIdParam, validate, roomController.getRoom);

// Management: admin only (the role check runs BEFORE input validation)
router.post('/', authenticate, requireAdmin, createRoomValidator, validate, roomController.createRoom);
router.put('/:id', authenticate, requireAdmin, roomIdParam, updateRoomValidator, validate, roomController.updateRoom);
router.delete('/:id', authenticate, requireAdmin, roomIdParam, validate, roomController.deleteRoom);

export default router;
