import { Router } from 'express';
import { getMatchById, getMatches } from '../controllers/matchController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/', requireAuth, getMatches);
router.get('/:id', requireAuth, getMatchById);

export default router;
