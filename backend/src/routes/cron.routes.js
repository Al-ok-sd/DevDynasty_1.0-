import { Router } from 'express';
import { runVercelMaintenance } from '../controllers/cron.controller.js';

const router = Router();

router.get('/booking-maintenance', runVercelMaintenance);

export default router;
