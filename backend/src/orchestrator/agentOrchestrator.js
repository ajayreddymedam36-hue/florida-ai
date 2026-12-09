import { analyzeItemImage } from '../agents/visionAgent.js';
import { findPotentialMatches } from '../agents/matchingAgent.js';
import { generateVerificationQuestions, evaluateVerificationAnswers } from '../agents/verificationAgent.js';
import { sendBulkNotifications, sendNotification } from '../agents/notificationAgent.js';
import { coordinateRecovery } from '../agents/recoveryAgent.js';
import { COLLECTIONS } from '../config/collections.js';
import { getSupabaseStatus } from '../config/supabase.js';
import { fetchOppositeReportCandidates, saveMatchesBatch } from '../services/matchService.js';
import { updateReportById } from '../services/reportService.js';

const recentEvents = new Map();
const DEDUP_WINDOW_MS = 10_000;

function isDuplicateEvent(eventKey) {
  if (!eventKey) return false;
  const now = Date.now();
  for (const [key, timestamp] of recentEvents.entries()) {
    if (now - timestamp > DEDUP_WINDOW_MS) {
      recentEvents.delete(key);
    }
  }
  if (recentEvents.has(eventKey)) {
    return true;
  }
  recentEvents.set(eventKey, now);
  return false;
}

async function withRetry(fn, retries = 1) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

/**
 * CENTRAL AI AGENT ORCHESTRATOR
 * Coordinates all 5 specialized agents so sensitive DB writes are always backend-validated.
 */
export const agentOrchestrator = {
  getRegisteredAgents() {
    return [
      { id: 'vision', name: 'Vision Agent', file: 'visionAgent.js', phase: 4 },
      { id: 'matching', name: 'Matching Agent', file: 'matchingAgent.js', phase: 5 },
      { id: 'verification', name: 'Verification Agent', file: 'verificationAgent.js', phase: 6 },
      { id: 'notification', name: 'Notification Agent', file: 'notificationAgent.js', phase: 7 },
      { id: 'recovery', name: 'Recovery Coordinator Agent', file: 'recoveryAgent.js', phase: 8 },
    ];
  },

  async runMatchingForReport(
    report,
    { candidates = null, weights, minScore } = {},
    {
      fetchCandidates = fetchOppositeReportCandidates,
      persistMatches = saveMatchesBatch,
      checkDatabase = getSupabaseStatus,
    } = {}
  ) {
    const dbConfigured = checkDatabase().configured;
    const candidatePool =
      candidates !== null
        ? candidates
        : dbConfigured
          ? await fetchCandidates(report)
          : [];

    const matchingResult = await findPotentialMatches({
      targetItem: report,
      candidates: candidatePool,
      weights,
      minScore,
    });

    if (dbConfigured && matchingResult.matches.length > 0) {
      await persistMatches(matchingResult.matches);
    }

    return matchingResult;
  },

  async processReportSubmission(
    reportContext = {},
    {
      persistReportUpdate = updateReportById,
      fetchCandidates = fetchOppositeReportCandidates,
      persistMatches = saveMatchesBatch,
      checkDatabase = getSupabaseStatus,
    } = {}
  ) {
    const report = reportContext.report || null;
    const eventKey = report?.id ? `report:${report.id}` : null;

    if (isDuplicateEvent(eventKey)) {
      return {
        orchestrator: 'agentOrchestrator',
        workflow: 'report_submission',
        deduplicated: true,
        steps: {},
      };
    }

    const visionResult = await withRetry(
      () =>
        analyzeItemImage({
          ...(reportContext.image || {}),
          itemHint: report?.category,
        }),
      1
    );

    const enrichedReport = report
      ? {
          ...report,
          visionAnalysis: visionResult.data || report.visionAnalysis || null,
        }
      : null;

    if (visionResult.status === 'completed' && visionResult.data && report?.id && report?.reportType) {
      const collection =
        report.reportType === 'found' ? COLLECTIONS.FOUND_ITEMS : COLLECTIONS.LOST_ITEMS;
      try {
        await persistReportUpdate(collection, report.id, {
          visionAnalysis: visionResult.data,
        });
      } catch (err) {
        console.error('[Orchestrator] Failed to save visionAnalysis:', err.message);
      }
    }

    const matchingResult = await this.runMatchingForReport(
      enrichedReport,
      { candidates: reportContext.candidates ?? null },
      { fetchCandidates, persistMatches, checkDatabase }
    );

    const notificationsToSend = [];
    if (reportContext.userId) {
      notificationsToSend.push({
        userId: reportContext.userId,
        type: matchingResult.matches.length > 0 ? 'potential_match_found' : 'report_received',
        title:
          matchingResult.matches.length > 0
            ? `${matchingResult.matches.length} Potential AI Match(es) Found`
            : 'Report Submitted',
        message:
          matchingResult.matches.length > 0
            ? 'Findora AI identified potential matches. Ownership verification is required before recovery.'
            : 'Your report has been saved and will be matched against incoming reports.',
        relatedId: report?.id || null,
        metadata: {
          reportId: report?.id || null,
          matchCount: matchingResult.matches.length,
        },
      });
    }

    // Notify opposite report owners when a new potential match is identified
    for (const match of matchingResult.matches.slice(0, 5)) {
      const otherUserId =
        match.lostUserId === reportContext.userId ? match.foundUserId : match.lostUserId;
      if (otherUserId && otherUserId !== reportContext.userId) {
        notificationsToSend.push({
          userId: otherUserId,
          type: 'potential_match_found',
          title: 'New Potential AI Match Identified',
          message: `A newly reported item may match your report (${match.matchScore}% candidate score). Verification is required.`,
          relatedId: match.id,
          metadata: { matchId: match.id, matchScore: match.matchScore },
        });
      }
    }

    const notificationResult = await sendBulkNotifications(notificationsToSend);

    return {
      orchestrator: 'agentOrchestrator',
      workflow: 'report_submission',
      deduplicated: false,
      steps: {
        vision: visionResult,
        matching: matchingResult,
        notification: notificationResult,
      },
    };
  },

  async notifyReportStatusChange({ userId, reportId, itemName, newStatus }) {
    return sendNotification({
      userId,
      type: 'report_status_changed',
      title: 'Report Status Updated',
      message: `Your report "${itemName}" status changed to "${newStatus}".`,
      relatedId: reportId,
      metadata: { reportId, status: newStatus },
    });
  },

  async initiateClaimVerification({ foundItem, lostItem, matchId, claimantId, finderId } = {}) {
    const questionsResult = await generateVerificationQuestions({
      foundItem,
      lostItem,
      matchId,
    });

    const claimantNotification = await sendNotification({
      userId: claimantId,
      type: 'verification_requested',
      title: 'Ownership Verification Ready',
      message: 'Please answer the private verification questions to verify ownership.',
      metadata: { matchId, foundItemId: foundItem?.id || null },
    });

    const finderNotification = await sendNotification({
      userId: finderId,
      type: 'claim_submitted',
      title: 'A Claim Was Submitted',
      message: `A user submitted a claim on your found item "${foundItem?.itemName || 'report'}".`,
      metadata: { matchId, foundItemId: foundItem?.id || null },
    });

    return {
      questionsResult,
      notifications: [claimantNotification, finderNotification],
    };
  },

  async processClaimWorkflow(claimContext = {}) {
    const questions = claimContext.verification?.questions
      ? {
          agent: 'VerificationAgent',
          status: 'existing',
          questions: claimContext.verification.questions,
        }
      : await generateVerificationQuestions(claimContext);

    const evaluation = await evaluateVerificationAnswers({
      claimId: claimContext.claim?.id || claimContext.claimId,
      foundItem: claimContext.foundItem,
      questions: questions.questions || [],
      answers: claimContext.answers || [],
      hasCompetingClaims: Boolean(claimContext.hasCompetingClaims),
    });

    let recovery = null;
    if (evaluation.decision === 'approved') {
      recovery = await coordinateRecovery({
        claimId: claimContext.claim?.id || claimContext.claimId,
        recoveryId: claimContext.recoveryId || null,
        foundItem: claimContext.foundItem || null,
      });
    }

    const notification = await sendNotification({
      userId: claimContext.claim?.claimantId || claimContext.claimantId,
      type:
        evaluation.decision === 'approved'
          ? 'verification_approved'
          : evaluation.decision === 'requires_admin_review'
            ? 'verification_requires_review'
            : 'verification_rejected',
      title:
        evaluation.decision === 'approved'
          ? 'Ownership Verified'
          : evaluation.decision === 'requires_admin_review'
            ? 'Claim Escalated for Admin Review'
            : 'Verification Not Approved',
      message: evaluation.summary,
      metadata: { claimId: claimContext.claim?.id || claimContext.claimId || null },
    });

    return {
      orchestrator: 'agentOrchestrator',
      workflow: 'claim_verification',
      steps: { questions, evaluation, recovery, notification },
    };
  },

  async notifyRecoveryMilestone({ ownerId, finderId, recoveryId, status, handoverLocation } = {}) {
    const isRecovered = status === 'Recovered';
    const type = isRecovered ? 'item_recovered' : 'recovery_arranged';
    const title = isRecovered ? 'Item Successfully Recovered' : `Recovery Status: ${status}`;
    const message = isRecovered
      ? 'Both parties confirmed item handover. Thank you for using Findora AI safely!'
      : handoverLocation
        ? `Recovery status updated to "${status}" at "${handoverLocation}".`
        : `Recovery status updated to "${status}".`;

    const targets = [ownerId, finderId].filter(Boolean);
    return sendBulkNotifications(
      targets.map((uid) => ({
        userId: uid,
        type,
        title,
        message,
        relatedId: recoveryId,
        metadata: { recoveryId, status },
      }))
    );
  },
};
