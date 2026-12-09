import { USER_ROLES } from '../config/collections.js';
import { getSupabaseStatus } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { findMatchById, listMatches } from '../services/matchService.js';

/**
 * GET /api/matches
 */
export async function getMatches(req, res, next) {
  try {
    if (!getSupabaseStatus().configured) {
      return res.status(200).json({
        success: true,
        configured: false,
        total: 0,
        page: 1,
        limit: 12,
        matches: [],
      });
    }

    const { category = '', sortBy = 'score', minScore = 0, page = 1, limit = 12 } = req.query;
    const result = await listMatches({
      userId: req.user.uid,
      isAdmin: req.user.role === USER_ROLES.ADMIN,
      category,
      sortBy,
      minScore,
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      configured: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/matches/:id
 */
export async function getMatchById(req, res, next) {
  try {
    if (!getSupabaseStatus().configured) {
      throw new AppError('Supabase is not configured.', 503, 'SUPABASE_NOT_CONFIGURED');
    }

    const match = await findMatchById(req.params.id);
    if (!match) {
      throw new AppError('Match not found.', 404, 'MATCH_NOT_FOUND');
    }

    const isInvolvedOrAdmin =
      match.lostUserId === req.user.uid ||
      match.foundUserId === req.user.uid ||
      req.user.role === USER_ROLES.ADMIN;

    if (!isInvolvedOrAdmin) {
      throw new AppError('You do not have permission to view this match.', 403, 'FORBIDDEN');
    }

    return res.status(200).json({
      success: true,
      match,
    });
  } catch (error) {
    return next(error);
  }
}
