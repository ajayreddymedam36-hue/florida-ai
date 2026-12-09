import { getSupabaseAdmin, getSupabaseStatus } from '../config/supabase.js';
import { USER_ROLES, USER_STATUS } from '../config/collections.js';
import { extractBearerToken } from '../middleware/authMiddleware.js';
import { AppError } from '../middleware/errorHandler.js';
import { toSelfUserProfile } from '../services/databaseSchema.js';
import {
  createUserRecord,
  getUserById,
  updateLastLogin,
  updateUserProfile,
} from '../services/userService.js';
import { validateProfileUpdateInput, validateRegisterInput } from '../validators/authValidators.js';

function assertSupabaseConfigured() {
  const status = getSupabaseStatus();
  if (!status.configured) {
    throw new AppError(
      'Supabase is not configured on the backend. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to enable authentication.',
      503,
      'SUPABASE_NOT_CONFIGURED'
    );
  }
}

/**
 * POST /api/auth/register
 * Supports two secure flows:
 * 1) Frontend registers via Supabase Auth, sends Bearer access token + profile info -> backend verifies token & stores profile.
 * 2) Direct API call with email + password + profile info -> backend creates Supabase Auth user & stores profile.
 * Role is ALWAYS forced to 'user' on the backend.
 */
export async function register(req, res, next) {
  try {
    assertSupabaseConfigured();
    const bearerToken = extractBearerToken(req);
    const supabase = getSupabaseAdmin();

    if (bearerToken) {
      const { data: authData, error: authErr } = await supabase.auth.getUser(bearerToken);
      if (authErr || !authData?.user) {
        throw new AppError('Invalid or expired Supabase session token.', 401, 'INVALID_TOKEN');
      }

      const authUser = authData.user;
      const validation = validateRegisterInput(
        { ...req.body, email: authUser.email || req.body.email },
        { requirePassword: false }
      );

      if (!validation.valid) {
        throw new AppError(validation.errors.join(' '), 400, 'VALIDATION_ERROR');
      }

      const existing = await getUserById(authUser.id);
      if (existing) {
        return res.status(200).json({
          success: true,
          user: toSelfUserProfile(existing),
        });
      }

      const created = await createUserRecord({
        uid: authUser.id,
        fullName: validation.data.fullName,
        email: authUser.email || validation.data.email,
        phone: validation.data.phone,
        country: validation.data.country,
        city: validation.data.city,
        role: USER_ROLES.USER,
      });

      return res.status(201).json({
        success: true,
        user: toSelfUserProfile(created),
      });
    }

    // Flow 2: Create Supabase Auth user via Admin API
    const validation = validateRegisterInput(req.body, { requirePassword: true });
    if (!validation.valid) {
      throw new AppError(validation.errors.join(' '), 400, 'VALIDATION_ERROR');
    }

    const { data: createdAuth, error: createErr } = await supabase.auth.admin.createUser({
      email: validation.data.email,
      password: validation.data.password,
      email_confirm: true,
      user_metadata: {
        fullName: validation.data.fullName,
      },
    });

    if (createErr) {
      if (createErr.message?.toLowerCase().includes('already')) {
        throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
      }
      throw new AppError(createErr.message || 'Unable to create account.', 400, 'AUTH_CREATE_FAILED');
    }

    const created = await createUserRecord({
      uid: createdAuth.user.id,
      fullName: validation.data.fullName,
      email: validation.data.email,
      phone: validation.data.phone,
      country: validation.data.country,
      city: validation.data.city,
      role: USER_ROLES.USER,
    });

    return res.status(201).json({
      success: true,
      user: toSelfUserProfile(created),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/login
 * Verifies a Supabase JWT access token (sent via Bearer header or body.accessToken),
 * records lastLoginAt, and returns the user's authoritative profile and role.
 */
export async function login(req, res, next) {
  try {
    assertSupabaseConfigured();
    const token = extractBearerToken(req) || req.body?.accessToken || req.body?.idToken;
    const supabase = getSupabaseAdmin();

    let authUser = null;
    if (token) {
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data?.user) {
        throw new AppError('Invalid or expired authentication token.', 401, 'INVALID_TOKEN');
      }
      authUser = data.user;
    } else if (req.body?.email && req.body?.password) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: String(req.body.email).trim().toLowerCase(),
        password: String(req.body.password),
      });
      if (error || !data?.user) {
        throw new AppError(error?.message || 'Invalid email or password.', 401, 'INVALID_CREDENTIALS');
      }
      authUser = data.user;
    } else {
      throw new AppError(
        'Supabase access token or credentials are required.',
        400,
        'TOKEN_REQUIRED'
      );
    }

    const userProfile = await getUserById(authUser.id);
    if (!userProfile) {
      throw new AppError(
        'User profile not found. Please complete registration.',
        404,
        'USER_PROFILE_NOT_FOUND'
      );
    }

    if (userProfile.status === USER_STATUS.SUSPENDED) {
      throw new AppError('Your account has been suspended.', 403, 'ACCOUNT_SUSPENDED');
    }

    await updateLastLogin(authUser.id);
    const refreshed = await getUserById(authUser.id);

    return res.status(200).json({
      success: true,
      user: toSelfUserProfile(refreshed),
    });
  } catch (error) {
    if (error instanceof AppError) {
      return next(error);
    }
    return next(new AppError('Invalid or expired authentication token.', 401, 'INVALID_TOKEN'));
  }
}

/**
 * GET /api/auth/me
 */
export async function getMe(req, res) {
  return res.status(200).json({
    success: true,
    user: toSelfUserProfile(req.user.profile),
  });
}

/**
 * PATCH /api/auth/me
 */
export async function updateMe(req, res, next) {
  try {
    const validation = validateProfileUpdateInput(req.body);
    if (!validation.valid) {
      throw new AppError(validation.errors.join(' '), 400, 'VALIDATION_ERROR');
    }

    const updated = await updateUserProfile(req.user.uid, validation.data);
    return res.status(200).json({
      success: true,
      user: toSelfUserProfile(updated),
    });
  } catch (error) {
    return next(error);
  }
}
