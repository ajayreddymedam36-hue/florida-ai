import { getSupabaseStatus } from '../config/supabase.js';
import { createNotificationRecord } from '../services/notificationService.js';

/**
 * AGENT 4: NOTIFICATION AGENT
 * Persists structured in-app notifications in Supabase PostgreSQL and honestly reports
 * optional email/SMS integration state (never pretends unconfigured emails were sent).
 */
export const NOTIFICATION_TYPES = Object.freeze([
  'report_received',
  'potential_match_found',
  'verification_requested',
  'claim_submitted',
  'verification_approved',
  'verification_requires_review',
  'verification_rejected',
  'recovery_arranged',
  'item_recovered',
  'report_status_changed',
  'info',
]);

export async function sendNotification(
  { userId, type = 'info', title = '', message = '', relatedId = null, metadata = {} } = {},
  {
    persistNotification = createNotificationRecord,
    checkDatabase = getSupabaseStatus,
  } = {}
) {
  const safeType = NOTIFICATION_TYPES.includes(type) ? type : 'info';
  const emailIntegration = {
    configured: false,
    sent: false,
    note: 'Email/SMS integration is not configured; delivered in-app only.',
  };

  if (!userId || !title || !message) {
    return {
      agent: 'NotificationAgent',
      status: 'validation_error',
      message: 'userId, title, and message are required to send a notification.',
      emailIntegration,
      notification: null,
    };
  }

  const dbConfigured = checkDatabase().configured || persistNotification !== createNotificationRecord;
  if (!dbConfigured) {
    return {
      agent: 'NotificationAgent',
      status: 'setup_required',
      message: 'Supabase is not configured; in-app notification was not persisted.',
      emailIntegration,
      notification: {
        userId,
        type: safeType,
        title,
        message,
        relatedId,
        metadata,
        read: false,
        persisted: false,
      },
    };
  }

  try {
    const saved = await persistNotification({
      userId,
      type: safeType,
      title,
      message,
      relatedId,
      metadata,
    });

    return {
      agent: 'NotificationAgent',
      status: 'sent',
      message: 'In-app notification stored in Supabase.',
      emailIntegration,
      notification: saved,
    };
  } catch (error) {
    return {
      agent: 'NotificationAgent',
      status: 'error',
      message: `Failed to store notification: ${error.message}`,
      emailIntegration,
      notification: null,
    };
  }
}

export async function sendBulkNotifications(items = [], deps = {}) {
  const results = [];
  for (const item of items) {
    results.push(await sendNotification(item, deps));
  }
  return results;
}
