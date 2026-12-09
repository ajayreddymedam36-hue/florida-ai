import { validateHandoverLocation } from '../agents/recoveryAgent.js';
import { USER_ROLES } from '../config/collections.js';
import { getSupabaseStatus } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { agentOrchestrator } from '../orchestrator/agentOrchestrator.js';
import { findClaimById } from '../services/claimService.js';
import {
  confirmRecoveryRecord,
  createRecoveryRecord,
  findRecoveryById,
  hydrateRecovery,
  listRecoveriesForUser,
  updateRecoveryStatusRecord,
} from '../services/recoveryService.js';

function assertDatabaseConfigured() {
  if (!getSupabaseStatus().configured) {
    throw new AppError('Supabase is not configured on the backend.', 503, 'SUPABASE_NOT_CONFIGURED');
  }
}

/**
 * POST /api/recoveries
 * Creates a recovery coordination record for a verified claim.
 */
export async function initiateRecovery(req, res, next) {
  try {
    assertDatabaseConfigured();
    const { claimId, handoverLocation = '', handoverType = 'authorized_desk' } = req.body || {};
    if (!claimId) {
      throw new AppError('claimId is required to initiate recovery.', 400, 'VALIDATION_ERROR');
    }

    if (handoverLocation) {
      const check = validateHandoverLocation(handoverLocation);
      if (!check.valid) {
        throw new AppError(check.reason, 400, 'UNSAFE_HANDOVER_LOCATION');
      }
    }

    const claimData = await findClaimById(claimId);
    if (!claimData) {
      throw new AppError('Claim not found.', 404, 'CLAIM_NOT_FOUND');
    }

    const { claim, foundItem } = claimData;
    const isPartyOrAdmin =
      claim.claimantId === req.user.uid ||
      claim.finderId === req.user.uid ||
      req.user.role === USER_ROLES.ADMIN;

    if (!isPartyOrAdmin) {
      throw new AppError('You do not have permission to initiate recovery for this claim.', 403, 'FORBIDDEN');
    }

    if (claim.status !== 'verified' && claim.status !== 'recovered') {
      throw new AppError(
        'Ownership verification must be approved before recovery coordination can start.',
        400,
        'CLAIM_NOT_VERIFIED'
      );
    }

    const recovery = await createRecoveryRecord({
      claim,
      foundItem,
      handoverLocation,
      handoverType,
      actorId: req.user.uid,
      actorRole: req.user.role,
    });

    await agentOrchestrator.notifyRecoveryMilestone({
      ownerId: recovery.ownerId,
      finderId: recovery.finderId,
      recoveryId: recovery.id,
      status: recovery.status,
      handoverLocation: recovery.handoverLocation,
    });

    return res.status(201).json({
      success: true,
      recovery: await hydrateRecovery(recovery),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/recoveries
 */
export async function getRecoveries(req, res, next) {
  try {
    if (!getSupabaseStatus().configured) {
      return res.status(200).json({
        success: true,
        configured: false,
        recoveries: [],
      });
    }

    const recoveries = await listRecoveriesForUser({
      userId: req.user.uid,
      isAdmin: req.user.role === USER_ROLES.ADMIN,
    });

    return res.status(200).json({
      success: true,
      configured: true,
      recoveries,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/recoveries/:id/status
 */
export async function updateRecoveryStatus(req, res, next) {
  try {
    assertDatabaseConfigured();
    const recovery = await findRecoveryById(req.params.id);
    if (!recovery) {
      throw new AppError('Recovery record not found.', 404, 'RECOVERY_NOT_FOUND');
    }

    const isPartyOrAdmin =
      recovery.ownerId === req.user.uid ||
      recovery.finderId === req.user.uid ||
      req.user.role === USER_ROLES.ADMIN;

    if (!isPartyOrAdmin) {
      throw new AppError('You do not have permission to update this recovery.', 403, 'FORBIDDEN');
    }

    const { status, handoverLocation, handoverType, note } = req.body || {};
    let updated;
    try {
      updated = await updateRecoveryStatusRecord({
        recovery,
        nextStatus: status,
        handoverLocation,
        handoverType,
        actorId: req.user.uid,
        actorRole: req.user.role,
        note,
      });
    } catch (err) {
      throw new AppError(err.message, 400, 'VALIDATION_ERROR');
    }

    await agentOrchestrator.notifyRecoveryMilestone({
      ownerId: updated.ownerId,
      finderId: updated.finderId,
      recoveryId: updated.id,
      status: updated.status,
      handoverLocation: updated.handoverLocation,
    });

    return res.status(200).json({
      success: true,
      recovery: await hydrateRecovery(updated),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/recoveries/:id/confirm
 */
export async function confirmRecovery(req, res, next) {
  try {
    assertDatabaseConfigured();
    const recovery = await findRecoveryById(req.params.id);
    if (!recovery) {
      throw new AppError('Recovery record not found.', 404, 'RECOVERY_NOT_FOUND');
    }

    const isPartyOrAdmin =
      recovery.ownerId === req.user.uid ||
      recovery.finderId === req.user.uid ||
      req.user.role === USER_ROLES.ADMIN;

    if (!isPartyOrAdmin) {
      throw new AppError('You do not have permission to confirm this recovery.', 403, 'FORBIDDEN');
    }

    const confirmed = await confirmRecoveryRecord({
      recovery,
      actorId: req.user.uid,
      actorRole: req.user.role,
      note: req.body?.note || '',
    });

    await agentOrchestrator.notifyRecoveryMilestone({
      ownerId: confirmed.ownerId,
      finderId: confirmed.finderId,
      recoveryId: confirmed.id,
      status: confirmed.status,
      handoverLocation: confirmed.handoverLocation,
    });

    return res.status(200).json({
      success: true,
      recovery: await hydrateRecovery(confirmed),
    });
  } catch (error) {
    return next(error);
  }
}
