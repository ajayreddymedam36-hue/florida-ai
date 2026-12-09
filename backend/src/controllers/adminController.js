import { sendBulkNotifications, sendNotification } from '../agents/notificationAgent.js';
import { COLLECTIONS, USER_STATUS } from '../config/collections.js';
import { getSupabaseStatus } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  applyAdminClaimDecision,
  getAdminDashboardOverview,
  listAdminClaims,
  listAdminReports,
  listAdminUsers,
  updateAdminReportStatus,
  updateAdminUserAccountStatus,
} from '../services/adminService.js';
import { listAuditLogs, recordAuditLog } from '../services/auditService.js';
import { createRecoveryRecord } from '../services/recoveryService.js';
import { toPublicReport } from '../services/reportService.js';
import { REPORT_STATUSES } from '../validators/reportValidators.js';

function assertDatabaseConfigured() {
  if (!getSupabaseStatus().configured) {
    throw new AppError('Supabase is not configured on the backend.', 503, 'SUPABASE_NOT_CONFIGURED');
  }
}

/**
 * GET /api/admin/dashboard
 */
export async function getAdminDashboard(_req, res, next) {
  try {
    assertDatabaseConfigured();
    const overview = await getAdminDashboardOverview();
    return res.status(200).json({
      success: true,
      ...overview,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/admin/reports
 */
export async function getAdminReports(req, res, next) {
  try {
    assertDatabaseConfigured();
    const { type = 'all', status = '', category = '', limit = 50 } = req.query;
    const result = await listAdminReports({ type, status, category, limit });
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/admin/reports/:id
 */
export async function moderateAdminReport(req, res, next) {
  try {
    assertDatabaseConfigured();
    const { status, reason = '' } = req.body || {};
    if (!REPORT_STATUSES.includes(status)) {
      throw new AppError('Invalid report status.', 400, 'VALIDATION_ERROR');
    }

    const updated = await updateAdminReportStatus(req.params.id, status);
    if (!updated) {
      throw new AppError('Report not found.', 404, 'REPORT_NOT_FOUND');
    }

    await recordAuditLog({
      actorId: req.user.uid,
      actorRole: req.user.role,
      action: 'admin_update_report_status',
      targetCollection: updated.collection,
      targetId: updated.doc.id,
      details: { newStatus: status, reason },
    });

    await sendNotification({
      userId: updated.doc.userId,
      type: 'report_status_changed',
      title: 'Report Moderated by Admin',
      message: `Your report "${updated.doc.itemName}" status was updated to "${status}".`,
      relatedId: updated.doc.id,
      metadata: { reportId: updated.doc.id, status },
    });

    return res.status(200).json({
      success: true,
      report: toPublicReport(updated.doc),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/admin/claims
 */
export async function getAdminClaims(req, res, next) {
  try {
    assertDatabaseConfigured();
    const { status = '' } = req.query;
    const claims = await listAdminClaims({ status });
    return res.status(200).json({
      success: true,
      claims,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/admin/claims/:id
 * Approves or rejects a disputed/review claim and records an immutable audit log.
 */
export async function reviewAdminClaim(req, res, next) {
  try {
    assertDatabaseConfigured();
    const { decision, reviewNote = '' } = req.body || {};
    if (!['approve', 'reject'].includes(decision)) {
      throw new AppError('Decision must be either "approve" or "reject".', 400, 'VALIDATION_ERROR');
    }

    const updated = await applyAdminClaimDecision({
      claimId: req.params.id,
      decision,
      adminId: req.user.uid,
      reviewNote,
    });

    if (!updated) {
      throw new AppError('Claim not found.', 404, 'CLAIM_NOT_FOUND');
    }

    let recovery = null;
    if (decision === 'approve') {
      recovery = await createRecoveryRecord({
        claim: updated.claim,
        foundItem: updated.foundItem,
        actorId: req.user.uid,
        actorRole: req.user.role,
      });
    }

    await recordAuditLog({
      actorId: req.user.uid,
      actorRole: req.user.role,
      action: decision === 'approve' ? 'admin_approve_claim' : 'admin_reject_claim',
      targetCollection: COLLECTIONS.CLAIMS,
      targetId: updated.claim.id,
      details: {
        decision,
        reviewNote,
        recoveryId: recovery?.id || null,
      },
    });

    const notifications = [
      {
        userId: updated.claim.claimantId,
        type: decision === 'approve' ? 'verification_approved' : 'verification_rejected',
        title:
          decision === 'approve'
            ? 'Claim Approved by Administrator'
            : 'Claim Rejected by Administrator',
        message:
          decision === 'approve'
            ? 'Your ownership claim was approved. Proceed to Recovery Tracking to coordinate safe handover.'
            : reviewNote || 'Your ownership claim was rejected following admin review.',
        relatedId: updated.claim.id,
        metadata: { claimId: updated.claim.id, recoveryId: recovery?.id || null },
      },
    ];

    if (decision === 'approve' && updated.claim.finderId) {
      notifications.push({
        userId: updated.claim.finderId,
        type: 'recovery_arranged',
        title: 'Verified Owner Approved for Handover',
        message: 'An administrator verified the item owner. Check Recovery Tracking for safe handover steps.',
        relatedId: recovery?.id || updated.claim.id,
        metadata: { recoveryId: recovery?.id || null },
      });
    }

    await sendBulkNotifications(notifications);

    return res.status(200).json({
      success: true,
      claim: updated.claim,
      recoveryId: recovery?.id || null,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/admin/users
 */
export async function getAdminUsers(_req, res, next) {
  try {
    assertDatabaseConfigured();
    const users = await listAdminUsers();
    return res.status(200).json({
      success: true,
      users,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/admin/users/:id/status
 */
export async function updateAdminUserStatus(req, res, next) {
  try {
    assertDatabaseConfigured();
    const { status, reason = '' } = req.body || {};
    if (![USER_STATUS.ACTIVE, USER_STATUS.SUSPENDED].includes(status)) {
      throw new AppError('Status must be "active" or "suspended".', 400, 'VALIDATION_ERROR');
    }

    if (req.params.id === req.user.uid && status === USER_STATUS.SUSPENDED) {
      throw new AppError('You cannot suspend your own admin account.', 400, 'SELF_SUSPEND_BLOCKED');
    }

    const updated = await updateAdminUserAccountStatus(req.params.id, status);
    if (!updated) {
      throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
    }

    await recordAuditLog({
      actorId: req.user.uid,
      actorRole: req.user.role,
      action: status === USER_STATUS.SUSPENDED ? 'admin_suspend_user' : 'admin_reactivate_user',
      targetCollection: COLLECTIONS.USERS,
      targetId: req.params.id,
      details: { status, reason },
    });

    return res.status(200).json({
      success: true,
      user: updated,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/admin/audit-logs
 */
export async function getAdminAuditLogs(req, res, next) {
  try {
    assertDatabaseConfigured();
    const logs = await listAuditLogs({ limit: req.query.limit || 100 });
    return res.status(200).json({
      success: true,
      auditLogs: logs,
    });
  } catch (error) {
    return next(error);
  }
}
