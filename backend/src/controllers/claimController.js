import { sendBulkNotifications } from '../agents/notificationAgent.js';
import { USER_ROLES } from '../config/collections.js';
import { getSupabaseStatus } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { agentOrchestrator } from '../orchestrator/agentOrchestrator.js';
import {
  applyClaimDecision,
  createClaimAndVerification,
  findClaimById,
  listClaimsForFoundItem,
  listClaimsForUser,
  sanitizeClaimResponse,
  saveVerificationEvaluation,
} from '../services/claimService.js';
import { findMatchById } from '../services/matchService.js';
import { createRecoveryRecord } from '../services/recoveryService.js';
import { findReportById } from '../services/reportService.js';

function assertDatabaseConfigured() {
  if (!getSupabaseStatus().configured) {
    throw new AppError(
      'Supabase is not configured on the backend.',
      503,
      'SUPABASE_NOT_CONFIGURED'
    );
  }
}

/**
 * POST /api/claims
 * Starts a claim on a potential match or found item and generates private verification questions.
 */
export async function createClaim(req, res, next) {
  try {
    assertDatabaseConfigured();
    const { matchId = null, foundItemId: bodyFoundId = null, lostItemId = null, statement = '' } =
      req.body || {};

    let resolvedFoundId = bodyFoundId;
    let resolvedLostId = lostItemId;
    let matchDoc = null;

    if (matchId) {
      matchDoc = await findMatchById(matchId);
      if (!matchDoc) {
        throw new AppError('Match not found.', 404, 'MATCH_NOT_FOUND');
      }
      resolvedFoundId = matchDoc.foundItemId;
      resolvedLostId = matchDoc.lostItemId;
    }

    if (!resolvedFoundId) {
      throw new AppError('matchId or foundItemId is required to submit a claim.', 400, 'VALIDATION_ERROR');
    }

    const foundEntry = await findReportById(resolvedFoundId);
    if (!foundEntry || foundEntry.doc.reportType !== 'found') {
      throw new AppError('Found item report not found.', 404, 'REPORT_NOT_FOUND');
    }

    const foundItem = foundEntry.doc;
    if (foundItem.userId === req.user.uid) {
      throw new AppError('You cannot submit a claim on your own found item report.', 400, 'SELF_CLAIM_NOT_ALLOWED');
    }

    if (['closed', 'recovered', 'cancelled'].includes(foundItem.status)) {
      throw new AppError('This found item is no longer open for claims.', 400, 'ITEM_NOT_CLAIMABLE');
    }

    const existingClaims = await listClaimsForFoundItem(foundItem.id);
    const alreadyClaimedByUser = existingClaims.find(
      (c) => c.claimantId === req.user.uid && c.status !== 'rejected' && c.status !== 'cancelled'
    );

    if (alreadyClaimedByUser) {
      const existingData = await findClaimById(alreadyClaimedByUser.id);
      return res.status(200).json({
        success: true,
        alreadyExists: true,
        ...sanitizeClaimResponse({
          claim: existingData.claim,
          verification: existingData.verification,
          foundItem: existingData.foundItem,
          requester: req.user,
        }),
      });
    }

    const hasCompetingClaims = existingClaims.some(
      (c) => c.claimantId !== req.user.uid && c.status !== 'rejected' && c.status !== 'cancelled'
    );

    let lostItem = null;
    if (resolvedLostId) {
      const lostEntry = await findReportById(resolvedLostId);
      if (lostEntry) lostItem = lostEntry.doc;
    }

    const { questionsResult } = await agentOrchestrator.initiateClaimVerification({
      foundItem,
      lostItem,
      matchId,
      claimantId: req.user.uid,
      finderId: foundItem.userId,
    });

    const { claimDoc, verificationDoc } = await createClaimAndVerification({
      claimantId: req.user.uid,
      finderId: foundItem.userId,
      matchId,
      lostItemId: resolvedLostId,
      foundItemId: foundItem.id,
      statement,
      questions: questionsResult.questions,
      hasCompetingClaims,
    });

    return res.status(201).json({
      success: true,
      ...sanitizeClaimResponse({
        claim: claimDoc,
        verification: verificationDoc,
        foundItem,
        requester: req.user,
      }),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/claims
 */
export async function getClaims(req, res, next) {
  try {
    if (!getSupabaseStatus().configured) {
      return res.status(200).json({
        success: true,
        configured: false,
        claims: [],
      });
    }

    const claims = await listClaimsForUser({
      userId: req.user.uid,
      isAdmin: req.user.role === USER_ROLES.ADMIN,
    });

    return res.status(200).json({
      success: true,
      configured: true,
      claims,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/claims/:id
 */
export async function getClaimById(req, res, next) {
  try {
    assertDatabaseConfigured();
    const data = await findClaimById(req.params.id);
    if (!data) {
      throw new AppError('Claim not found.', 404, 'CLAIM_NOT_FOUND');
    }

    const isAllowed =
      data.claim.claimantId === req.user.uid ||
      data.claim.finderId === req.user.uid ||
      req.user.role === USER_ROLES.ADMIN;

    if (!isAllowed) {
      throw new AppError('You do not have permission to view this claim.', 403, 'FORBIDDEN');
    }

    return res.status(200).json({
      success: true,
      ...sanitizeClaimResponse({
        claim: data.claim,
        verification: data.verification,
        foundItem: data.foundItem,
        requester: req.user,
      }),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/claims/:id/verify
 * Evaluates claimant answers privately via orchestrator + Verification Agent.
 */
export async function verifyClaim(req, res, next) {
  try {
    assertDatabaseConfigured();
    const data = await findClaimById(req.params.id);
    if (!data) {
      throw new AppError('Claim not found.', 404, 'CLAIM_NOT_FOUND');
    }

    if (data.claim.claimantId !== req.user.uid && req.user.role !== USER_ROLES.ADMIN) {
      throw new AppError('Only the claimant can submit verification answers.', 403, 'FORBIDDEN');
    }

    const { answers } = req.body || {};
    if (!Array.isArray(answers) || answers.length === 0) {
      throw new AppError('Please submit answers to the verification questions.', 400, 'VALIDATION_ERROR');
    }

    const sanitizedAnswers = answers.map((a) => ({
      questionId: String(a.questionId || '').trim(),
      answer: String(a.answer || '').trim(),
    }));

    const allClaims = await listClaimsForFoundItem(data.claim.foundItemId);
    const hasCompetingClaims = allClaims.some(
      (c) => c.id !== data.claim.id && c.status !== 'rejected' && c.status !== 'cancelled'
    );

    const workflow = await agentOrchestrator.processClaimWorkflow({
      claim: data.claim,
      verification: data.verification,
      foundItem: data.foundItem,
      answers: sanitizedAnswers,
      hasCompetingClaims,
    });

    const assessment = workflow.steps.evaluation;
    const { nextClaimStatus } = await saveVerificationEvaluation({
      claimId: data.claim.id,
      verificationId: data.verification.id,
      matchId: data.claim.matchId,
      answers: sanitizedAnswers,
      assessment,
      hasCompetingClaims,
    });

    const refreshed = await findClaimById(data.claim.id);

    let recoveryRecord = null;
    if (nextClaimStatus === 'verified') {
      recoveryRecord = await createRecoveryRecord({
        claim: refreshed.claim,
        foundItem: refreshed.foundItem,
        actorId: req.user.uid,
        actorRole: req.user.role,
      });
    }

    return res.status(200).json({
      success: true,
      claimStatus: nextClaimStatus,
      recoveryId: recoveryRecord?.id || null,
      ...sanitizeClaimResponse({
        claim: refreshed.claim,
        verification: refreshed.verification,
        foundItem: refreshed.foundItem,
        requester: req.user,
      }),
      workflow,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/claims/:id/review
 * Allows the Finder of that specific found item (or a Platform Admin)
 * to approve or reject a claim on their own found item.
 */
export async function reviewClaimByFinder(req, res, next) {
  try {
    assertDatabaseConfigured();
    const { decision, reviewNote = '' } = req.body || {};
    if (!['approve', 'reject'].includes(decision)) {
      throw new AppError('Decision must be either "approve" or "reject".', 400, 'VALIDATION_ERROR');
    }

    const existing = await findClaimById(req.params.id);
    if (!existing) {
      throw new AppError('Claim not found.', 404, 'CLAIM_NOT_FOUND');
    }

    const isFinder = existing.claim.finderId === req.user.uid;
    const isAdmin = req.user.role === USER_ROLES.ADMIN;

    if (!isFinder && !isAdmin) {
      throw new AppError(
        'Only the user who reported this found item (or an admin) can review claims for it.',
        403,
        'FORBIDDEN'
      );
    }

    const updated = await applyClaimDecision({
      claimId: existing.claim.id,
      decision,
      reviewerId: req.user.uid,
      reviewerRole: req.user.role,
      reviewNote,
    });

    let recovery = null;
    if (decision === 'approve') {
      recovery = await createRecoveryRecord({
        claim: updated.claim,
        foundItem: updated.foundItem,
        actorId: req.user.uid,
        actorRole: req.user.role,
      });
    }

    const notifications = [
      {
        userId: updated.claim.claimantId,
        type: decision === 'approve' ? 'verification_approved' : 'verification_rejected',
        title:
          decision === 'approve'
            ? 'Claim Approved by Finder'
            : 'Claim Not Approved by Finder',
        message:
          decision === 'approve'
            ? 'The finder verified your ownership! Open Recovery Tracking to arrange a safe public handover.'
            : reviewNote || 'The finder reviewed your verification answers and did not approve the claim.',
        relatedId: updated.claim.id,
        metadata: { claimId: updated.claim.id, recoveryId: recovery?.id || null },
      },
    ];

    if (decision === 'approve' && updated.claim.finderId) {
      notifications.push({
        userId: updated.claim.finderId,
        type: 'recovery_arranged',
        title: 'Recovery Ready for Your Found Item',
        message: 'You approved the claimant. Open Recovery Tracking to arrange a safe public handover.',
        relatedId: recovery?.id || updated.claim.id,
        metadata: { recoveryId: recovery?.id || null },
      });
    }

    await sendBulkNotifications(notifications);

    return res.status(200).json({
      success: true,
      recoveryId: recovery?.id || null,
      ...sanitizeClaimResponse({
        claim: updated.claim,
        verification: updated.verification,
        foundItem: updated.foundItem,
        requester: req.user,
      }),
    });
  } catch (error) {
    return next(error);
  }
}
