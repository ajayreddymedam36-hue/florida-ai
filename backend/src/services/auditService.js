import crypto from 'crypto';
import { COLLECTIONS } from '../config/collections.js';
import { getSupabaseAdmin } from '../config/supabase.js';

export async function recordAuditLog({
  actorId,
  actorRole = 'admin',
  action,
  targetCollection,
  targetId,
  details = {},
}) {
  const supabase = getSupabaseAdmin();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const logEntry = {
    id,
    actorId,
    actorRole,
    action,
    targetCollection,
    targetId,
    details,
    createdAt: now,
  };

  const { data, error } = await supabase
    .from(COLLECTIONS.AUDIT_LOGS)
    .insert(logEntry)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function listAuditLogs({ limit = 100 } = {}) {
  const supabase = getSupabaseAdmin();
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 100));
  const { data, error } = await supabase
    .from(COLLECTIONS.AUDIT_LOGS)
    .select('*')
    .order('createdAt', { ascending: false })
    .limit(safeLimit);

  if (error) throw new Error(error.message);
  return data || [];
}
