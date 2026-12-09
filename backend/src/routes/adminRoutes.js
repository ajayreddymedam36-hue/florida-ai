import { Router } from 'express';
import {
  getAdminAuditLogs,
  getAdminClaims,
  getAdminDashboard,
  getAdminReports,
  getAdminUsers,
  moderateAdminReport,
  reviewAdminClaim,
  updateAdminUserStatus,
} from '../controllers/adminController.js';
import { requireAdmin, requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

// Enforce authentication and admin role across EVERY admin endpoint
router.use(requireAuth, requireAdmin);

router.get('/dashboard', getAdminDashboard);
router.get('/reports', getAdminReports);
router.patch('/reports/:id', moderateAdminReport);
router.get('/claims', getAdminClaims);
router.patch('/claims/:id', reviewAdminClaim);
router.get('/users', getAdminUsers);
router.patch('/users/:id/status', updateAdminUserStatus);
router.get('/audit-logs', getAdminAuditLogs);

export default router;
