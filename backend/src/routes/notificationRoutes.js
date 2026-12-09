import { Router } from 'express';
import {
  getNotifications,
  readAllNotifications,
  readNotification,
} from '../controllers/notificationController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/', requireAuth, getNotifications);
router.patch('/read-all', requireAuth, readAllNotifications);
router.patch('/:id/read', requireAuth, readNotification);

export default router;
