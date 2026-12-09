import { getSupabaseAdmin, getSupabaseStatus } from '../config/supabase.js';
import { USER_ROLES, USER_STATUS } from '../config/collections.js';
import { getUserById } from '../services/userService.js';
import { AppError } from './errorHandler.js';

/**
 * Extracts Bearer token from Authorization header.
 */
export function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7).trim() || null;
}

async function verifySupabaseJwt(token) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    throw new Error(error?.message || 'Invalid Supabase access token');
  }
  return {
    uid: data.user.id,
    email: data.user.email,
  };
}

/**
 * Middleware factory for verifying Supabase JWTs and loading the authoritative
 * PostgreSQL user role. Never trusts user IDs or roles supplied in the request body.
 */
export function createRequireAuth({
  verifyIdToken,
  findUserById = getUserById,
  checkSupabase = getSupabaseStatus,
} = {}) {
  return async function requireAuth(req, _res, next) {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        return next(new AppError('Authentication required. Missing Bearer token.', 401, 'UNAUTHORIZED'));
      }

      if (!verifyIdToken) {
        const sbStatus = checkSupabase();
        if (!sbStatus.configured) {
          return next(
            new AppError(
              'Supabase is not configured on the backend. Add Supabase credentials to enable authentication.',
              503,
              'SUPABASE_NOT_CONFIGURED'
            )
          );
        }
      }

      const verifier = verifyIdToken || verifySupabaseJwt;
      const decoded = await verifier(token);

      const userProfile = await findUserById(decoded.uid);
      if (!userProfile) {
        return next(
          new AppError(
            'Authenticated user profile was not found. Please complete registration.',
            404,
            'USER_PROFILE_NOT_FOUND'
          )
        );
      }

      if (userProfile.status === USER_STATUS.SUSPENDED) {
        return next(
          new AppError('Your account has been suspended. Please contact support.', 403, 'ACCOUNT_SUSPENDED')
        );
      }

      req.user = {
        uid: decoded.uid,
        email: decoded.email || userProfile.email,
        role: userProfile.role || USER_ROLES.USER,
        profile: userProfile,
      };

      return next();
    } catch (error) {
      if (error instanceof AppError) {
        return next(error);
      }
      return next(new AppError('Invalid or expired authentication token.', 401, 'INVALID_TOKEN'));
    }
  };
}

export const requireAuth = createRequireAuth();

/**
 * Optional auth middleware for public endpoints that enrich responses
 * when a valid Bearer token is present (e.g., GET /api/reports/:id).
 */
export async function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token || !getSupabaseStatus().configured) {
    return next();
  }
  try {
    const decoded = await verifySupabaseJwt(token);
    const userProfile = await getUserById(decoded.uid);
    if (userProfile && userProfile.status !== USER_STATUS.SUSPENDED) {
      req.user = {
        uid: decoded.uid,
        email: decoded.email || userProfile.email,
        role: userProfile.role || USER_ROLES.USER,
        profile: userProfile,
      };
    }
  } catch {
    // Ignore invalid optional tokens on public read routes
  }
  return next();
}

/**
 * Role-based access control middleware restricting routes to admins only.
 */
export function requireAdmin(req, _res, next) {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
  }

  if (req.user.role !== USER_ROLES.ADMIN) {
    return next(new AppError('Admin access required for this resource.', 403, 'FORBIDDEN'));
  }

  return next();
}
