import { Router } from 'express';
import { getExecutiveAnalytics } from '../controllers/analyticsController.js';
import { authenticate, authorize } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/overview', authenticate, authorize('admin'), getExecutiveAnalytics);

export const analyticsRoutes = router;
