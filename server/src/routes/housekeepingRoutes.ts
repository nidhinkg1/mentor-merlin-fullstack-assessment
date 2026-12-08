import { Router } from 'express';
import {
  getHousekeepingUnits,
  syncRoomUnits,
  updateRoomUnit,
  bulkUpdateRoomUnitStatus,
} from '../controllers/housekeepingController.js';
import { authenticate, authorize } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticate, authorize('staff', 'admin'));

router.get('/units', getHousekeepingUnits);
router.post('/units/sync', syncRoomUnits);
router.patch('/units/bulk-status', bulkUpdateRoomUnitStatus);
router.patch('/units/:id', updateRoomUnit);

export const housekeepingRoutes = router;
