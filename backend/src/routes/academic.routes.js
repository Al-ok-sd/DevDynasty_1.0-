import { Router } from 'express';
import * as academicController from '../controllers/academic.controller.js';
import { authenticate } from '../middleware/authMiddleware.js';
import validate from '../middleware/validate.js';
import { academicActionValidator } from '../validators/academic.validators.js';

const router = Router();

router.use(authenticate);
router.get('/', academicController.getAcademic);
router.post('/actions/:action', academicActionValidator, validate, academicController.runAction);

export default router;
