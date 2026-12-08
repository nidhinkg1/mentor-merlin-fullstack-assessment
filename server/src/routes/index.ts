import { Router } from 'express';
import { healthRoutes } from './healthRoutes.js';
import { authRoutes } from './authRoutes.js';
import { roomRoutes } from './roomRoutes.js';
import { availabilityRoutes } from './availabilityRoutes.js';
import { reservationRoutes } from './reservationRoutes.js';
import { staffRoutes } from './staffRoutes.js';
import { pushRoutes } from './pushRoutes.js';
import { messageRoutes } from './messageRoutes.js';
import { reviewRoutes } from './reviewRoutes.js';
import { analyticsRoutes } from './analyticsRoutes.js';
import { housekeepingRoutes } from './housekeepingRoutes.js';
import { promoRoutes } from './promoRoutes.js';

const router = Router();

// Health check endpoint
router.use('/health', healthRoutes);

// Authentication endpoints
router.use('/auth', authRoutes);

// Room management endpoints
router.use('/rooms', roomRoutes);

// Availability search endpoints
router.use('/availability', availabilityRoutes);

// Reservation & booking endpoints
router.use('/reservations', reservationRoutes);

// Staff front desk & operations dashboard endpoints
router.use('/staff', staffRoutes);

// Web Push notification endpoints
router.use('/push', pushRoutes);

// Guest <-> Front Desk messaging endpoints
router.use('/messages', messageRoutes);

// Guest reviews & open ratings endpoints
router.use('/reviews', reviewRoutes);

// Executive revenue & occupancy analytics endpoints
router.use('/analytics', analyticsRoutes);

// Housekeeping & room readiness endpoints
router.use('/housekeeping', housekeepingRoutes);

// Promo codes & VIP discount campaigns
router.use('/promos', promoRoutes);

export const apiRouter = router;


