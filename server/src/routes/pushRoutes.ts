import { Router } from 'express';
import {
  getVapidPublicKey,
  subscribePush,
  unsubscribePush,
  sendTestNotification,
} from '../controllers/pushController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/vapid-public-key', getVapidPublicKey);
router.post('/subscribe', authenticate, subscribePush);
router.post('/unsubscribe', authenticate, unsubscribePush);
router.post('/test', authenticate, sendTestNotification);

export const pushRoutes = router;
