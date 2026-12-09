import { COLLECTIONS } from '../config/collections.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { toPublicReport } from './reportService.js';

const EXCLUDED_STATUSES = new Set(['closed', 'recovered', 'cancelled']);

export async function fetchOppositeReportCandidates(targetReport, limit = 100) {
  if (!targetReport?.reportType) return [];
  const supabase = getSupabaseAdmin();
  const targetTable =
    targetReport.reportType === 'lost' ? COLLECTIONS.FOUND_ITEMS : COLLECTIONS.LOST_ITEMS;

  const { data, error } = await supabase.from(targetTable).select('*').limit(limit);
  if (error) throw new Error(error.message);

  return (data || []).filter((doc) => !EXCLUDED_STATUSES.has(doc.status));
}

/**
 * Persists a candidate match using deterministic ID `${lostItemId}__${foundItemId}`
 * so duplicate matches between the same pair are prevented automatically.
 */
export async function upsertMatchRecord(match) {
  const supabase = getSupabaseAdmin();
  const docId = `${match.lostItemId}__${match.foundItemId}`;
  const now = new Date().toISOString();

  const { data: existingData } = await supabase
    .from(COLLECTIONS.MATCHES)
    .select('*')
    .eq('id', docId)
    .maybeSingle();

  const payload = {
    id: docId,
    lostItemId: match.lostItemId,
    foundItemId: match.foundItemId,
    lostUserId: match.lostUserId,
    foundUserId: match.foundUserId,
    category: match.category || 'Other',
    matchScore: match.matchScore,
    scoreBreakdown: match.scoreBreakdown,
    reasons: match.reasons || [],
    aiEnhanced: Boolean(match.aiEnhanced),
    disclaimer: match.disclaimer,
    status:
      existingData && existingData.status !== 'potential_match'
        ? existingData.status
        : 'potential_match',
    createdAt: existingData?.createdAt || now,
    updatedAt: now,
  };

  const { data, error } = await supabase
    .from(COLLECTIONS.MATCHES)
    .upsert(payload, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function saveMatchesBatch(matches = []) {
  if (!matches.length) return [];
  const saved = [];
  for (const match of matches) {
    saved.push(await upsertMatchRecord(match));
  }
  return saved;
}

async function hydrateMatchWithPublicReports(matchDoc) {
  const supabase = getSupabaseAdmin();
  const [{ data: lostRow }, { data: foundRow }] = await Promise.all([
    supabase.from(COLLECTIONS.LOST_ITEMS).select('*').eq('id', matchDoc.lostItemId).maybeSingle(),
    supabase.from(COLLECTIONS.FOUND_ITEMS).select('*').eq('id', matchDoc.foundItemId).maybeSingle(),
  ]);

  return {
    ...matchDoc,
    lostItem: lostRow ? toPublicReport(lostRow) : null,
    foundItem: foundRow ? toPublicReport(foundRow) : null,
  };
}

export async function listMatches({
  userId,
  isAdmin = false,
  category = '',
  sortBy = 'score',
  minScore = 0,
  page = 1,
  limit = 12,
} = {}) {
  const supabase = getSupabaseAdmin();
  let query = supabase.from(COLLECTIONS.MATCHES).select('*').limit(200);

  if (!isAdmin) {
    query = query.or(`lostUserId.eq.${userId},foundUserId.eq.${userId}`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  let docs = data || [];

  if (category) {
    docs = docs.filter((m) => m.category === category);
  }
  if (Number(minScore) > 0) {
    docs = docs.filter((m) => m.matchScore >= Number(minScore));
  }

  if (sortBy === 'nearest') {
    docs.sort(
      (a, b) =>
        (b.scoreBreakdown?.locationProximity || 0) - (a.scoreBreakdown?.locationProximity || 0) ||
        b.matchScore - a.matchScore
    );
  } else if (sortBy === 'recent') {
    docs.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  } else {
    docs.sort((a, b) => b.matchScore - a.matchScore);
  }

  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 12));
  const safePage = Math.max(1, Number(page) || 1);
  const start = (safePage - 1) * safeLimit;
  const paged = docs.slice(start, start + safeLimit);

  const hydrated = await Promise.all(paged.map(hydrateMatchWithPublicReports));

  return {
    total: docs.length,
    page: safePage,
    limit: safeLimit,
    matches: hydrated,
  };
}

export async function findMatchById(id) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(COLLECTIONS.MATCHES)
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  return hydrateMatchWithPublicReports(data);
}
