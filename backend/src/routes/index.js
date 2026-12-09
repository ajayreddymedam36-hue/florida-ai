import { Router } from 'express';
import healthRoutes from './healthRoutes.js';
import authRoutes from './authRoutes.js';
import platformRoutes from './platformRoutes.js';
import reportRoutes from './reportRoutes.js';
import agentRoutes from './agentRoutes.js';
import matchRoutes from './matchRoutes.js';
import claimRoutes from './claimRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import recoveryRoutes from './recoveryRoutes.js';
import adminRoutes from './adminRoutes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/platform', platformRoutes);
router.use('/reports', reportRoutes);
router.use('/agents', agentRoutes);
router.use('/matches', matchRoutes);
router.use('/claims', claimRoutes);
router.use('/notifications', notificationRoutes);
router.use('/recoveries', recoveryRoutes);
router.use('/admin', adminRoutes);

export default router;
