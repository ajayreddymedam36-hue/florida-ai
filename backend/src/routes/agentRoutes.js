import { Router } from 'express';
import {
  analyzeWithVisionAgent,
  coordinateRecoveryWithAgent,
  evaluateWithAgent,
  findMatchesWithAgent,
  generateQuestionsWithAgent,
  sendNotificationWithAgent,
} from '../controllers/agentController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { uploadSingleItemImage } from '../middleware/uploadMiddleware.js';

const router = Router();

router.post('/vision/analyze', requireAuth, uploadSingleItemImage, analyzeWithVisionAgent);
router.post('/matching/find', requireAuth, findMatchesWithAgent);
router.post('/verification/questions', requireAuth, generateQuestionsWithAgent);
router.post('/verification/evaluate', requireAuth, evaluateWithAgent);
router.post('/notifications/send', requireAuth, sendNotificationWithAgent);
router.post('/recovery/coordinate', requireAuth, coordinateRecoveryWithAgent);

export default router;
