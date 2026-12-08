import { Router } from 'express';
import {
  createReview,
  getMyReviews,
  getReviewSummary,
  getRoomReviews,
} from '../controllers/reviewController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

// Open public rating endpoints
router.get('/summary', getReviewSummary);
router.get('/room/:roomTypeId', getRoomReviews);

// Authenticated guest review endpoints
router.get('/my', authenticate, getMyReviews);
router.post('/', authenticate, createReview);

export const reviewRoutes = router;
