import { Router } from 'express';
import {
  createClaim,
  getClaimById,
  getClaims,
  reviewClaimByFinder,
  verifyClaim,
} from '../controllers/claimController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/', requireAuth, createClaim);
router.get('/', requireAuth, getClaims);
router.get('/:id', requireAuth, getClaimById);
router.post('/:id/verify', requireAuth, verifyClaim);
router.patch('/:id/review', requireAuth, reviewClaimByFinder);

export default router;
