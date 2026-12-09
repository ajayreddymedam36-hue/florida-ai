import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

let supabaseAdminClient = null;
let supabaseInitialized = false;
let initializationError = null;

/**
 * Initializes the Supabase Admin client only when valid credentials are present.
 * Never fakes authentication or database connections when unconfigured.
 */
export function initSupabase() {
  if (supabaseInitialized && supabaseAdminClient) {
    return getSupabaseStatus();
  }

  const { url, serviceRoleKey } = env.supabase;
  if (!url || !serviceRoleKey) {
    supabaseInitialized = false;
    initializationError = 'Supabase credentials (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) are not configured yet.';
    return getSupabaseStatus();
  }

  try {
    supabaseAdminClient = createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    supabaseInitialized = true;
    initializationError = null;
  } catch (error) {
    supabaseInitialized = false;
    initializationError = error.message;
  }

  return getSupabaseStatus();
}

export function getSupabaseStatus() {
  return {
    configured: supabaseInitialized,
    error: initializationError,
  };
}

export function getSupabaseAdmin() {
  if (!supabaseInitialized || !supabaseAdminClient) {
    throw new Error('Supabase is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to backend/.env.');
  }
  return supabaseAdminClient;
}
