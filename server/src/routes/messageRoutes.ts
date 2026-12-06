import { Router } from 'express';
import {
  getConversationMessages,
  getConversations,
  getUnreadCount,
  markConversationRead,
  sendMessage,
} from '../controllers/messageController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/conversations', getConversations);
router.get('/conversations/:conversationId', getConversationMessages);
router.patch('/conversations/:conversationId/read', markConversationRead);
router.get('/unread-count', getUnreadCount);
router.post('/', sendMessage);

export const messageRoutes = router;
