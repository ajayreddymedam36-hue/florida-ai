import { COLLECTIONS } from '../config/collections.js';
import { getSupabaseAdmin, getSupabaseStatus } from '../config/supabase.js';
import { buildUserDocument } from './databaseSchema.js';

export async function getUserById(uid) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(COLLECTIONS.USERS)
    .select('*')
    .eq('uid', uid)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data || null;
}

export async function createUserRecord(userInput) {
  const supabase = getSupabaseAdmin();
  const userDoc = buildUserDocument(userInput);
  const { data, error } = await supabase
    .from(COLLECTIONS.USERS)
    .insert(userDoc)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function updateUserProfile(uid, updates) {
  const supabase = getSupabaseAdmin();
  const payload = {
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from(COLLECTIONS.USERS)
    .update(payload)
    .eq('uid', uid)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function updateLastLogin(uid) {
  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();
  const { error } = await supabase
    .from(COLLECTIONS.USERS)
    .update({ lastLoginAt: now, updatedAt: now })
    .eq('uid', uid);

  if (error) throw new Error(error.message);
}

/**
 * Reads genuine platform-wide table counts from Supabase PostgreSQL.
 */
export async function getPlatformStats() {
  const sbStatus = getSupabaseStatus();
  if (!sbStatus.configured) {
    return {
      configured: false,
      stats: null,
    };
  }

  const supabase = getSupabaseAdmin();
  const [lostRes, foundRes, matchesRes, recoveredRes] = await Promise.all([
    supabase.from(COLLECTIONS.LOST_ITEMS).select('*', { count: 'exact', head: true }),
    supabase.from(COLLECTIONS.FOUND_ITEMS).select('*', { count: 'exact', head: true }),
    supabase.from(COLLECTIONS.MATCHES).select('*', { count: 'exact', head: true }),
    supabase
      .from(COLLECTIONS.RECOVERIES)
      .select('*', { count: 'exact', head: true })
      .eq('status', 'Recovered'),
  ]);

  return {
    configured: true,
    stats: {
      totalLostItems: lostRes.count || 0,
      totalFoundItems: foundRes.count || 0,
      totalMatches: matchesRes.count || 0,
      totalRecoveredItems: recoveredRes.count || 0,
    },
  };
}
