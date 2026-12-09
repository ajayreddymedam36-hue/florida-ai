import { Router } from 'express';
import {
  getReportById,
  getReports,
  patchReport,
  removeReport,
  submitFoundReport,
  submitLostReport,
} from '../controllers/reportController.js';
import { optionalAuth, requireAuth } from '../middleware/authMiddleware.js';
import { uploadSingleItemImage } from '../middleware/uploadMiddleware.js';

const router = Router();

router.post('/lost', requireAuth, uploadSingleItemImage, submitLostReport);
router.post('/found', requireAuth, uploadSingleItemImage, submitFoundReport);
router.get('/', optionalAuth, getReports);
router.get('/:id', optionalAuth, getReportById);
router.patch('/:id', requireAuth, patchReport);
router.delete('/:id', requireAuth, removeReport);

export default router;
