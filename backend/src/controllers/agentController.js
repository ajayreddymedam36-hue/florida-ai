import { analyzeItemImage } from '../agents/visionAgent.js';
import {
  evaluateVerificationAnswers,
  generateVerificationQuestions,
} from '../agents/verificationAgent.js';
import { sendNotification } from '../agents/notificationAgent.js';
import { coordinateRecovery } from '../agents/recoveryAgent.js';
import { USER_ROLES } from '../config/collections.js';
import { env } from '../config/env.js';
import { getSupabaseStatus } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { agentOrchestrator } from '../orchestrator/agentOrchestrator.js';
import { findReportById, toAuthorizedReport, updateReportById } from '../services/reportService.js';
import { MAX_IMAGE_SIZE_BYTES } from '../validators/reportValidators.js';

/**
 * POST /api/agents/vision/analyze
 * Analyzes either an uploaded image file or an existing report's stored image (for owner/admin).
 */
export async function analyzeWithVisionAgent(req, res, next) {
  try {
    let imageBuffer = req.file?.buffer || null;
    let mimeType = req.file?.mimetype || '';
    let fileName = req.file?.originalname || '';
    let existingReport = null;

    if (!imageBuffer && req.body?.reportId) {
      if (!getSupabaseStatus().configured) {
        throw new AppError(
          'Supabase is not configured on the backend to look up reportId.',
          503,
          'SUPABASE_NOT_CONFIGURED'
        );
      }

      existingReport = await findReportById(req.body.reportId);
      if (!existingReport) {
        throw new AppError('Report not found.', 404, 'REPORT_NOT_FOUND');
      }

      const isOwnerOrAdmin =
        existingReport.doc.userId === req.user.uid || req.user.role === USER_ROLES.ADMIN;
      if (!isOwnerOrAdmin) {
        throw new AppError('You do not have permission to analyze this report.', 403, 'FORBIDDEN');
      }

      const imageUrl = existingReport.doc.imageUrl;
      if (!imageUrl) {
        throw new AppError('This report does not have an uploaded image to analyze.', 400, 'NO_IMAGE');
      }

      // Only fetch HTTPS URLs from configured Supabase Storage to prevent SSRF
      const allowedPrefix = env.supabase.url ? `${env.supabase.url}/storage/v1/object/` : '';
      if (!allowedPrefix || !imageUrl.startsWith(allowedPrefix)) {
        throw new AppError('Unsupported image storage URL.', 400, 'INVALID_IMAGE_URL');
      }

      const imgRes = await fetch(imageUrl);
      if (!imgRes.ok) {
        throw new AppError('Unable to fetch report image from storage.', 502, 'IMAGE_FETCH_FAILED');
      }

      const arrayBuf = await imgRes.arrayBuffer();
      if (arrayBuf.byteLength > MAX_IMAGE_SIZE_BYTES) {
        throw new AppError('Stored image exceeds 5 MB limit.', 400, 'FILE_TOO_LARGE');
      }

      imageBuffer = Buffer.from(arrayBuf);
      mimeType = (imgRes.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
      fileName = `${existingReport.doc.id}.jpg`;
    }

    if (!imageBuffer) {
      throw new AppError(
        'Please upload an image file or provide a valid reportId with an image.',
        400,
        'IMAGE_REQUIRED'
      );
    }

    const visionResult = await analyzeItemImage({
      imageBuffer,
      mimeType,
      fileName,
      itemHint: req.body?.itemHint || existingReport?.doc?.category,
    });

    let updatedReport = null;
    if (existingReport && visionResult.status === 'completed' && visionResult.data) {
      const saved = await updateReportById(existingReport.collection, existingReport.doc.id, {
        visionAnalysis: visionResult.data,
      });
      updatedReport = toAuthorizedReport(saved);
    }

    return res.status(200).json({
      success: true,
      vision: visionResult,
      ...(updatedReport ? { report: updatedReport } : {}),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/agents/matching/find
 * Triggers Matching Agent through the central orchestrator for an existing report.
 */
export async function findMatchesWithAgent(req, res, next) {
  try {
    if (!getSupabaseStatus().configured) {
      throw new AppError(
        'Supabase is not configured on the backend to query reports.',
        503,
        'SUPABASE_NOT_CONFIGURED'
      );
    }

    const { reportId, weights, minScore } = req.body || {};
    if (!reportId) {
      throw new AppError('reportId is required to run matching.', 400, 'VALIDATION_ERROR');
    }

    const found = await findReportById(reportId);
    if (!found) {
      throw new AppError('Report not found.', 404, 'REPORT_NOT_FOUND');
    }

    const isOwnerOrAdmin = found.doc.userId === req.user.uid || req.user.role === USER_ROLES.ADMIN;
    if (!isOwnerOrAdmin) {
      throw new AppError('You do not have permission to run matching for this report.', 403, 'FORBIDDEN');
    }

    const matchingResult = await agentOrchestrator.runMatchingForReport(found.doc, {
      weights,
      minScore,
    });

    return res.status(200).json({
      success: true,
      matching: matchingResult,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/agents/verification/questions
 * Generates private verification questions without exposing hidden item characteristics.
 */
export async function generateQuestionsWithAgent(req, res, next) {
  try {
    const { foundItemId, matchId } = req.body || {};
    let foundItem = null;

    if (foundItemId && getSupabaseStatus().configured) {
      const found = await findReportById(foundItemId);
      if (!found) {
        throw new AppError('Found item not found.', 404, 'REPORT_NOT_FOUND');
      }
      foundItem = found.doc;
    }

    const result = await generateVerificationQuestions({ foundItem, matchId });
    return res.status(200).json({
      success: true,
      verification: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/agents/verification/evaluate
 * Evaluates verification answers through the backend Verification Agent (admin/internal check).
 */
export async function evaluateWithAgent(req, res, next) {
  try {
    if (req.user.role !== USER_ROLES.ADMIN) {
      throw new AppError(
        'Direct evaluation endpoint is restricted to admins; claimants must use POST /api/claims/:id/verify.',
        403,
        'FORBIDDEN'
      );
    }

    const { claimId, foundItem, questions, answers, hasCompetingClaims } = req.body || {};
    const result = await evaluateVerificationAnswers({
      claimId,
      foundItem,
      questions,
      answers,
      hasCompetingClaims,
    });

    return res.status(200).json({
      success: true,
      evaluation: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/agents/notifications/send
 * Allows admins (or users sending to themselves) to trigger NotificationAgent.
 */
export async function sendNotificationWithAgent(req, res, next) {
  try {
    const { userId, type, title, message, relatedId, metadata } = req.body || {};
    const targetUserId = userId || req.user.uid;

    if (targetUserId !== req.user.uid && req.user.role !== USER_ROLES.ADMIN) {
      throw new AppError(
        'Only admins can send notifications to other users.',
        403,
        'FORBIDDEN'
      );
    }

    const result = await sendNotification({
      userId: targetUserId,
      type,
      title,
      message,
      relatedId,
      metadata,
    });

    return res.status(200).json({
      success: true,
      notificationResult: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/agents/recovery/coordinate
 * Returns safe public handover guidance & suggestions from RecoveryCoordinatorAgent.
 */
export async function coordinateRecoveryWithAgent(req, res, next) {
  try {
    const { claimId, recoveryId, foundItemId, currentStatus, handoverLocation } = req.body || {};
    let foundItem = null;

    if (foundItemId && getSupabaseStatus().configured) {
      const found = await findReportById(foundItemId);
      if (found) foundItem = found.doc;
    }

    const result = await coordinateRecovery({
      claimId,
      recoveryId,
      foundItem,
      currentStatus,
      handoverLocation,
    });

    return res.status(200).json({
      success: true,
      recoveryGuidance: result,
    });
  } catch (error) {
    return next(error);
  }
}
