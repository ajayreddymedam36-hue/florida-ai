import { COLLECTIONS, USER_ROLES, USER_STATUS } from '../config/collections.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { applyClaimDecision, findClaimById } from './claimService.js';
import { toSelfUserProfile } from './databaseSchema.js';
import { listRecoveriesForUser } from './recoveryService.js';
import { findReportById, listReports } from './reportService.js';

export async function getAdminDashboardOverview() {
  const supabase = getSupabaseAdmin();

  const [usersRes, lostRes, foundRes, matchesRes, claimsRes, recoveriesList] = await Promise.all([
    supabase.from(COLLECTIONS.USERS).select('*', { count: 'exact', head: true }),
    supabase.from(COLLECTIONS.LOST_ITEMS).select('*', { count: 'exact', head: true }),
    supabase.from(COLLECTIONS.FOUND_ITEMS).select('*', { count: 'exact', head: true }),
    supabase.from(COLLECTIONS.MATCHES).select('*', { count: 'exact', head: true }),
    supabase.from(COLLECTIONS.CLAIMS).select('*').limit(200),
    listRecoveriesForUser({ isAdmin: true }),
  ]);

  const claims = claimsRes.data || [];
  const reviewClaims = claims.filter((c) => c.status === 'verification_requires_review').length;
  const disputedClaims = claims.filter((c) => c.hasCompetingClaims).length;
  const recoveredItems = recoveriesList.filter((r) => r.status === 'Recovered').length;

  return {
    stats: {
      totalUsers: usersRes.count || 0,
      totalLostItems: lostRes.count || 0,
      totalFoundItems: foundRes.count || 0,
      totalMatches: matchesRes.count || 0,
      totalClaims: claims.length,
      claimsRequiringReview: reviewClaims,
      disputedClaims,
      totalRecoveries: recoveriesList.length,
      recoveredItems,
    },
    recentRecoveries: recoveriesList.slice(0, 15),
  };
}

export async function listAdminReports({ type = 'all', status = '', category = '', limit = 50 } = {}) {
  return listReports({
    type,
    status,
    category,
    limit,
  });
}

export async function updateAdminReportStatus(reportId, status) {
  const found = await findReportById(reportId);
  if (!found) return null;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(found.collection)
    .update({ status, updatedAt: new Date().toISOString() })
    .eq('id', found.doc.id)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return { collection: found.collection, doc: data };
}

export async function listAdminClaims({ status = '' } = {}) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(COLLECTIONS.CLAIMS)
    .select('*')
    .order('createdAt', { ascending: false })
    .limit(200);

  if (error) throw new Error(error.message);

  let claims = data || [];
  if (status) {
    claims = claims.filter((c) => c.status === status);
  }

  return Promise.all(
    claims.map(async (claim) => {
      const full = await findClaimById(claim.id);
      return {
        claim,
        verification: full?.verification || null,
        foundItem: full?.foundItem
          ? {
              id: full.foundItem.id,
              itemName: full.foundItem.itemName,
              category: full.foundItem.category,
              city: full.foundItem.city,
              country: full.foundItem.country,
              hasPrivateVerificationNote: Boolean(full.foundItem.privateVerificationNote),
            }
          : null,
      };
    })
  );
}

export async function applyAdminClaimDecision({ claimId, decision, adminId, reviewNote = '' }) {
  return applyClaimDecision({
    claimId,
    decision,
    reviewerId: adminId,
    reviewerRole: USER_ROLES.ADMIN,
    reviewNote,
  });
}

export async function listAdminUsers({ limit = 100 } = {}) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(COLLECTIONS.USERS)
    .select('*')
    .order('createdAt', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data || []).map(toSelfUserProfile);
}

export async function updateAdminUserAccountStatus(targetUserId, status) {
  if (![USER_STATUS.ACTIVE, USER_STATUS.SUSPENDED].includes(status)) {
    throw new Error('Invalid user account status.');
  }
  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase
    .from(COLLECTIONS.USERS)
    .select('*')
    .eq('uid', targetUserId)
    .maybeSingle();

  if (!existing) return null;

  const { data, error } = await supabase
    .from(COLLECTIONS.USERS)
    .update({ status, updatedAt: new Date().toISOString() })
    .eq('uid', targetUserId)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return toSelfUserProfile(data);
}
