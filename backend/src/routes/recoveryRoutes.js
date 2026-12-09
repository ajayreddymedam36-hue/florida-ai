import { Router } from 'express';
import {
  confirmRecovery,
  getRecoveries,
  initiateRecovery,
  updateRecoveryStatus,
} from '../controllers/recoveryController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/', requireAuth, initiateRecovery);
router.get('/', requireAuth, getRecoveries);
router.patch('/:id/status', requireAuth, updateRecoveryStatus);
router.post('/:id/confirm', requireAuth, confirmRecovery);

export default router;
