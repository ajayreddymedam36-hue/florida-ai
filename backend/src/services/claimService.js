import crypto from 'crypto';
import { COLLECTIONS, USER_ROLES } from '../config/collections.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { toPublicReport } from './reportService.js';

export async function listClaimsForFoundItem(foundItemId) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(COLLECTIONS.CLAIMS)
    .select('*')
    .eq('foundItemId', foundItemId);

  if (error) throw new Error(error.message);
  return data || [];
}

export async function createClaimAndVerification({
  claimantId,
  finderId,
  matchId = null,
  lostItemId = null,
  foundItemId,
  statement = '',
  questions = [],
  hasCompetingClaims = false,
}) {
  const supabase = getSupabaseAdmin();
  const claimId = crypto.randomUUID();
  const verificationId = crypto.randomUUID();
  const now = new Date().toISOString();

  const claimDoc = {
    id: claimId,
    matchId,
    lostItemId,
    foundItemId,
    claimantId,
    finderId,
    claimantStatement: statement.trim(),
    verificationId,
    hasCompetingClaims,
    status: 'verification_pending',
    createdAt: now,
    updatedAt: now,
  };

  const { data: insertedClaim, error: claimErr } = await supabase
    .from(COLLECTIONS.CLAIMS)
    .insert(claimDoc)
    .select('*')
    .single();
  if (claimErr) throw new Error(claimErr.message);

  const verificationDoc = {
    id: verificationId,
    claimId,
    matchId,
    foundItemId,
    claimantId,
    questions,
    claimantAnswers: [],
    assessment: null,
    status: 'questions_generated',
    reviewedByAdminId: null,
    createdAt: now,
    updatedAt: now,
  };

  const { data: insertedVer, error: verErr } = await supabase
    .from(COLLECTIONS.VERIFICATIONS)
    .insert(verificationDoc)
    .select('*')
    .single();
  if (verErr) throw new Error(verErr.message);

  if (matchId) {
    await supabase
      .from(COLLECTIONS.MATCHES)
      .update({ status: 'claim_submitted', updatedAt: now })
      .eq('id', matchId);
  }

  return { claimDoc: insertedClaim, verificationDoc: insertedVer };
}

export async function findClaimById(claimId) {
  const supabase = getSupabaseAdmin();
  const { data: claim, error } = await supabase
    .from(COLLECTIONS.CLAIMS)
    .select('*')
    .eq('id', claimId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!claim) return null;

  const [{ data: verification }, { data: foundItem }] = await Promise.all([
    claim.verificationId
      ? supabase.from(COLLECTIONS.VERIFICATIONS).select('*').eq('id', claim.verificationId).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from(COLLECTIONS.FOUND_ITEMS).select('*').eq('id', claim.foundItemId).maybeSingle(),
  ]);

  return {
    claim,
    verification: verification || null,
    foundItem: foundItem || null,
  };
}

export async function listClaimsForUser({ userId, isAdmin = false }) {
  const supabase = getSupabaseAdmin();
  let query = supabase.from(COLLECTIONS.CLAIMS).select('*').limit(150);

  if (!isAdmin) {
    query = query.or(`claimantId.eq.${userId},finderId.eq.${userId}`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const claims = (data || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  return Promise.all(
    claims.map(async (claim) => {
      const [{ data: foundRow }, { data: verRow }] = await Promise.all([
        supabase.from(COLLECTIONS.FOUND_ITEMS).select('*').eq('id', claim.foundItemId).maybeSingle(),
        claim.verificationId && (claim.finderId === userId || claim.claimantId === userId || isAdmin)
          ? supabase.from(COLLECTIONS.VERIFICATIONS).select('*').eq('id', claim.verificationId).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      return {
        ...claim,
        foundItem: foundRow ? toPublicReport(foundRow) : null,
        verification: verRow
          ? {
              id: verRow.id,
              status: verRow.status,
              questions: verRow.questions || [],
              claimantAnswers: verRow.claimantAnswers || [],
              assessment: verRow.assessment
                ? {
                    decision: verRow.assessment.decision,
                    summary: verRow.assessment.summary,
                    evaluatedAt: verRow.assessment.evaluatedAt,
                  }
                : null,
            }
          : null,
      };
    })
  );
}

/**
 * Shared decision updater used by both Finder review (for their own found items)
 * and Admin review.
 */
export async function applyClaimDecision({
  claimId,
  decision,
  reviewerId,
  reviewerRole = USER_ROLES.USER,
  reviewNote = '',
}) {
  const data = await findClaimById(claimId);
  if (!data) return null;

  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();
  const nextStatus = decision === 'approve' ? 'verified' : 'rejected';
  const byAdmin = reviewerRole === USER_ROLES.ADMIN;

  const updates = [
    supabase
      .from(COLLECTIONS.CLAIMS)
      .update({
        status: nextStatus,
        reviewedByAdminId: byAdmin ? reviewerId : data.claim.reviewedByAdminId || null,
        adminReviewNote: reviewNote.trim(),
        updatedAt: now,
      })
      .eq('id', claimId),
  ];

  if (data.verification?.id) {
    updates.push(
      supabase
        .from(COLLECTIONS.VERIFICATIONS)
        .update({
          status:
            decision === 'approve'
              ? byAdmin
                ? 'approved_by_admin'
                : 'approved_by_finder'
              : byAdmin
                ? 'rejected_by_admin'
                : 'rejected_by_finder',
          reviewedByAdminId: byAdmin ? reviewerId : data.verification.reviewedByAdminId || null,
          adminReviewNote: reviewNote.trim(),
          updatedAt: now,
        })
        .eq('id', data.verification.id)
    );
  }

  if (data.claim.matchId) {
    updates.push(
      supabase
        .from(COLLECTIONS.MATCHES)
        .update({ status: nextStatus, updatedAt: now })
        .eq('id', data.claim.matchId)
    );
  }

  await Promise.all(updates);
  return findClaimById(claimId);
}

export async function saveVerificationEvaluation({
  claimId,
  verificationId,
  matchId,
  answers,
  assessment,
  hasCompetingClaims,
}) {
  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();

  const statusMap = {
    approved: 'verified',
    requires_admin_review: 'verification_requires_review',
    rejected: 'rejected',
  };
  const nextClaimStatus = statusMap[assessment.decision] || 'verification_requires_review';

  const [{ error: verErr }, { error: claimErr }] = await Promise.all([
    supabase
      .from(COLLECTIONS.VERIFICATIONS)
      .update({
        claimantAnswers: answers,
        assessment,
        status: assessment.decision,
        updatedAt: now,
      })
      .eq('id', verificationId),
    supabase
      .from(COLLECTIONS.CLAIMS)
      .update({
        status: nextClaimStatus,
        hasCompetingClaims,
        updatedAt: now,
      })
      .eq('id', claimId),
  ]);

  if (verErr) throw new Error(verErr.message);
  if (claimErr) throw new Error(claimErr.message);

  if (matchId) {
    await supabase
      .from(COLLECTIONS.MATCHES)
      .update({ status: nextClaimStatus, updatedAt: now })
      .eq('id', matchId);
  }

  return { nextClaimStatus };
}

export function sanitizeClaimResponse({ claim, verification, foundItem, requester }) {
  const isAdmin = requester?.role === USER_ROLES.ADMIN;
  const isClaimant = requester?.uid === claim.claimantId;
  const isFinder = requester?.uid === claim.finderId;

  const safeVerification = verification
    ? {
        id: verification.id,
        status: verification.status,
        questions: isClaimant || isFinder || isAdmin ? verification.questions : [],
        claimantAnswers: isClaimant || isFinder || isAdmin ? verification.claimantAnswers : [],
        assessment: verification.assessment
          ? {
              decision: verification.assessment.decision,
              needsAdminReview: verification.assessment.needsAdminReview,
              summary: verification.assessment.summary,
              evaluatedAt: verification.assessment.evaluatedAt,
              ...(isAdmin
                ? {
                    finalScore: verification.assessment.finalScore,
                    deterministicScore: verification.assessment.deterministicScore,
                    aiScore: verification.assessment.aiScore,
                    aiOnlyApprovalBlocked: verification.assessment.aiOnlyApprovalBlocked,
                  }
                : {}),
            }
          : null,
      }
    : null;

  return {
    claim,
    verification: safeVerification,
    foundItem: foundItem ? toPublicReport(foundItem) : null,
  };
}
