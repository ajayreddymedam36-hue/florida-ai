import { USER_ROLES } from '../config/collections.js';
import { getSupabaseStatus } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  findNotificationById,
  listUserNotifications,
  markAllUserNotificationsRead,
  markNotificationAsRead,
} from '../services/notificationService.js';

/**
 * GET /api/notifications
 */
export async function getNotifications(req, res, next) {
  try {
    const unreadOnly = req.query.unreadOnly === 'true';
    const limit = req.query.limit || 30;
    const result = await listUserNotifications(req.user.uid, { unreadOnly, limit });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/notifications/:id/read
 */
export async function readNotification(req, res, next) {
  try {
    if (!getSupabaseStatus().configured) {
      throw new AppError('Supabase is not configured.', 503, 'SUPABASE_NOT_CONFIGURED');
    }

    const existing = await findNotificationById(req.params.id);
    if (!existing) {
      throw new AppError('Notification not found.', 404, 'NOTIFICATION_NOT_FOUND');
    }

    if (existing.userId !== req.user.uid && req.user.role !== USER_ROLES.ADMIN) {
      throw new AppError('You cannot modify another user’s notification.', 403, 'FORBIDDEN');
    }

    const updated = await markNotificationAsRead(existing.id);
    return res.status(200).json({
      success: true,
      notification: updated,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/notifications/read-all
 */
export async function readAllNotifications(req, res, next) {
  try {
    if (!getSupabaseStatus().configured) {
      throw new AppError('Supabase is not configured.', 503, 'SUPABASE_NOT_CONFIGURED');
    }

    const result = await markAllUserNotificationsRead(req.user.uid);
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}
