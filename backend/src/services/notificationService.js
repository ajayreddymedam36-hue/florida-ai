import crypto from 'crypto';
import { COLLECTIONS } from '../config/collections.js';
import { getSupabaseAdmin, getSupabaseStatus } from '../config/supabase.js';

export async function createNotificationRecord({
  userId,
  type = 'info',
  title,
  message,
  relatedId = null,
  metadata = {},
}) {
  if (!userId) {
    throw new Error('userId is required to create a notification.');
  }

  const supabase = getSupabaseAdmin();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const doc = {
    id,
    userId,
    type,
    title: String(title || '').trim(),
    message: String(message || '').trim(),
    relatedId,
    metadata,
    read: false,
    createdAt: now,
    updatedAt: now,
  };

  const { data, error } = await supabase
    .from(COLLECTIONS.NOTIFICATIONS)
    .insert(doc)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function listUserNotifications(userId, { unreadOnly = false, limit = 30 } = {}) {
  if (!getSupabaseStatus().configured) {
    return {
      configured: false,
      unreadCount: 0,
      notifications: [],
    };
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(COLLECTIONS.NOTIFICATIONS)
    .select('*')
    .eq('userId', userId)
    .order('createdAt', { ascending: false })
    .limit(100);

  if (error) throw new Error(error.message);

  let notifications = data || [];
  const unreadCount = notifications.filter((n) => !n.read).length;

  if (unreadOnly) {
    notifications = notifications.filter((n) => !n.read);
  }

  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 30));

  return {
    configured: true,
    unreadCount,
    notifications: notifications.slice(0, safeLimit),
  };
}

export async function findNotificationById(id) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(COLLECTIONS.NOTIFICATIONS)
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data || null;
}

export async function markNotificationAsRead(id) {
  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from(COLLECTIONS.NOTIFICATIONS)
    .update({ read: true, updatedAt: now })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function markAllUserNotificationsRead(userId) {
  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from(COLLECTIONS.NOTIFICATIONS)
    .update({ read: true, updatedAt: now })
    .eq('userId', userId)
    .eq('read', false)
    .select('id');

  if (error) throw new Error(error.message);
  return { updatedCount: data?.length || 0 };
}
