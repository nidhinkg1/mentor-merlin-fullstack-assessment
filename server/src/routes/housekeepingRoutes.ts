import { Router } from 'express';
import {
  getHousekeepingUnits,
  syncRoomUnits,
  updateRoomUnit,
  bulkUpdateRoomUnitStatus,
  assignStayToRoomUnit,
  releaseUnitByReservation,
  getCrewMembers,
  createCrewMember,
  updateCrewMember,
  getMaintenanceTickets,
  createMaintenanceTicket,
  updateMaintenanceTicket,
  getSupplyItems,
  createSupplyItem,
  adjustSupplyStock,
} from '../controllers/housekeepingController.js';
import { authenticate, authorize } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticate, authorize('staff', 'admin'));

// Units & Front Desk stay allocation
router.get('/units', getHousekeepingUnits);
router.post('/units/sync', syncRoomUnits);
router.patch('/units/bulk-status', bulkUpdateRoomUnitStatus);
router.post('/units/release-by-reservation', releaseUnitByReservation);
router.post('/units/:id/assign-stay', assignStayToRoomUnit);
router.patch('/units/:id', updateRoomUnit);

// Operations Crew Roster
router.get('/crew', getCrewMembers);
router.post('/crew', createCrewMember);
router.patch('/crew/:id', updateCrewMember);

// Maintenance Work Orders
router.get('/maintenance', getMaintenanceTickets);
router.post('/maintenance', createMaintenanceTicket);
router.patch('/maintenance/:id', updateMaintenanceTicket);

// Housekeeping & Maintenance Supplies Inventory
router.get('/supplies', getSupplyItems);
router.post('/supplies', createSupplyItem);
router.patch('/supplies/:id/adjust', adjustSupplyStock);

export const housekeepingRoutes = router;
