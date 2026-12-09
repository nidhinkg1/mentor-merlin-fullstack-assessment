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
  getOperationsAccounts,
  createOperationsAccount,
} from '../controllers/housekeepingController.js';
import { authenticate, authorize } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticate, authorize('housekeeper', 'staff', 'admin'));

// Units & Front Desk stay allocation
router.get('/units', getHousekeepingUnits);
router.post('/units/sync', authorize('staff', 'admin'), syncRoomUnits);
router.patch('/units/bulk-status', authorize('staff', 'admin'), bulkUpdateRoomUnitStatus);
router.post('/units/release-by-reservation', authorize('staff', 'admin'), releaseUnitByReservation);
router.post('/units/:id/assign-stay', authorize('staff', 'admin'), assignStayToRoomUnit);
router.patch('/units/:id', updateRoomUnit);

// Operations Crew Roster
router.get('/crew', getCrewMembers);
router.post('/crew', authorize('staff', 'admin'), createCrewMember);
router.patch('/crew/:id', authorize('staff', 'admin'), updateCrewMember);

// Maintenance Work Orders
router.get('/maintenance', getMaintenanceTickets);
router.post('/maintenance', createMaintenanceTicket);
router.patch('/maintenance/:id', authorize('staff', 'admin'), updateMaintenanceTicket);

// Housekeeping & Maintenance Supplies Inventory
router.get('/supplies', getSupplyItems);
router.post('/supplies', authorize('staff', 'admin'), createSupplyItem);
router.patch('/supplies/:id/adjust', adjustSupplyStock);

// Operations Login Account Provisioning (Admin Only)
router.get('/accounts', authorize('admin'), getOperationsAccounts);
router.post('/accounts', authorize('admin'), createOperationsAccount);

export const housekeepingRoutes = router;
