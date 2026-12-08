import { Router } from 'express';
import {
  getActivePublicPromos,
  validatePromoPreview,
  getAllPromosAdmin,
  createPromoAdmin,
  updatePromoAdmin,
  deletePromoAdmin,
} from '../controllers/promoController.js';
import { authenticate, authorize } from '../middleware/authMiddleware.js';

const router = Router();

// Public guest endpoints (discover featured offers & preview discount)
router.get('/active', getActivePublicPromos);
router.post('/validate', validatePromoPreview);

// Admin campaign management endpoints
router.get('/', authenticate, authorize('admin'), getAllPromosAdmin);
router.post('/', authenticate, authorize('admin'), createPromoAdmin);
router.patch('/:id', authenticate, authorize('admin'), updatePromoAdmin);
router.delete('/:id', authenticate, authorize('admin'), deletePromoAdmin);

export const promoRoutes = router;
