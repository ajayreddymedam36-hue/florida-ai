import crypto from 'crypto';
import {
  RECOVERY_STATUSES,
  suggestSafeHandoverLocations,
  validateHandoverLocation,
} from '../agents/recoveryAgent.js';
import { COLLECTIONS, USER_ROLES } from '../config/collections.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { toPublicReport } from './reportService.js';

export async function findRecoveryByClaimId(claimId) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(COLLECTIONS.RECOVERIES)
    .select('*')
    .eq('claimId', claimId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data || null;
}

export async function findRecoveryById(id) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(COLLECTIONS.RECOVERIES)
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data || null;
}

export async function hydrateRecovery(recoveryDoc) {
  if (!recoveryDoc) return null;
  const supabase = getSupabaseAdmin();

  const [{ data: foundRow }, { data: lostRow }] = await Promise.all([
    recoveryDoc.foundItemId
      ? supabase.from(COLLECTIONS.FOUND_ITEMS).select('*').eq('id', recoveryDoc.foundItemId).maybeSingle()
      : Promise.resolve({ data: null }),
    recoveryDoc.lostItemId
      ? supabase.from(COLLECTIONS.LOST_ITEMS).select('*').eq('id', recoveryDoc.lostItemId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return {
    ...recoveryDoc,
    foundItem: foundRow ? toPublicReport(foundRow) : null,
    lostItem: lostRow ? toPublicReport(lostRow) : null,
  };
}

export async function createRecoveryRecord({
  claim,
  foundItem,
  handoverLocation = '',
  handoverType = 'authorized_desk',
  actorId,
  actorRole,
}) {
  const existing = await findRecoveryByClaimId(claim.id);
  if (existing) {
    return existing;
  }

  const supabase = getSupabaseAdmin();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const initialStatus = handoverLocation ? 'Recovery Arranged' : 'Verified';

  const doc = {
    id,
    claimId: claim.id,
    matchId: claim.matchId || null,
    lostItemId: claim.lostItemId || null,
    foundItemId: claim.foundItemId,
    ownerId: claim.claimantId,
    finderId: claim.finderId,
    custodyRecordId: foundItem?.custodyRecordId || null,
    custodyStatus: foundItem?.custodyStatus || 'Pending custody confirmation',
    handoverType,
    handoverLocation: handoverLocation || '',
    suggestedLocations: suggestSafeHandoverLocations(foundItem || {}),
    status: initialStatus,
    ownerConfirmed: false,
    finderConfirmed: false,
    adminConfirmed: false,
    history: [
      {
        status: initialStatus,
        actorId,
        actorRole,
        note: handoverLocation
          ? `Recovery arranged at public location: ${handoverLocation}`
          : 'Ownership verified; recovery workflow initiated.',
        timestamp: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  const { data, error } = await supabase
    .from(COLLECTIONS.RECOVERIES)
    .insert(doc)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function listRecoveriesForUser({ userId, isAdmin = false }) {
  const supabase = getSupabaseAdmin();
  let query = supabase.from(COLLECTIONS.RECOVERIES).select('*').limit(150);

  if (!isAdmin) {
    query = query.or(`ownerId.eq.${userId},finderId.eq.${userId}`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const docs = (data || []).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  return Promise.all(docs.map(hydrateRecovery));
}

export async function updateRecoveryStatusRecord({
  recovery,
  nextStatus,
  handoverLocation,
  handoverType,
  actorId,
  actorRole,
  note = '',
}) {
  if (!RECOVERY_STATUSES.includes(nextStatus)) {
    throw new Error(`Invalid recovery status "${nextStatus}".`);
  }

  if (nextStatus === 'Recovered' && actorRole !== USER_ROLES.ADMIN) {
    throw new Error(
      'Cannot mark an item Recovered directly; both parties must confirm via the confirmation endpoint.'
    );
  }

  let cleanLocation = recovery.handoverLocation;
  if (handoverLocation !== undefined && handoverLocation !== '') {
    const check = validateHandoverLocation(handoverLocation);
    if (!check.valid) {
      throw new Error(check.reason);
    }
    cleanLocation = check.location;
  }

  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();
  const nextHistory = [
    ...(recovery.history || []),
    {
      status: nextStatus,
      actorId,
      actorRole,
      note: note.trim() || `Status updated to ${nextStatus}`,
      timestamp: now,
    },
  ];

  const updates = {
    status: nextStatus,
    handoverLocation: cleanLocation,
    ...(handoverType ? { handoverType } : {}),
    history: nextHistory,
    updatedAt: now,
  };

  const { data, error } = await supabase
    .from(COLLECTIONS.RECOVERIES)
    .update(updates)
    .eq('id', recovery.id)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function confirmRecoveryRecord({ recovery, actorId, actorRole, note = '' }) {
  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();

  const isOwner = actorId === recovery.ownerId;
  const isFinder = actorId === recovery.finderId;
  const isAdmin = actorRole === USER_ROLES.ADMIN;

  if (!isOwner && !isFinder && !isAdmin) {
    throw new Error('Only the verified owner, finder, or an admin can confirm recovery.');
  }

  const ownerConfirmed = recovery.ownerConfirmed || isOwner;
  const finderConfirmed = recovery.finderConfirmed || isFinder;
  const adminConfirmed = recovery.adminConfirmed || isAdmin;

  const fullyRecovered = (ownerConfirmed && finderConfirmed) || adminConfirmed;
  const nextStatus = fullyRecovered ? 'Recovered' : 'Handed Over';

  const actorLabel = isAdmin ? 'Admin' : isOwner ? 'Verified Owner' : 'Finder';
  const nextHistory = [
    ...(recovery.history || []),
    {
      status: nextStatus,
      actorId,
      actorRole,
      note:
        note.trim() ||
        (fullyRecovered
          ? `${actorLabel} confirmed recovery completion.`
          : `${actorLabel} confirmed handover; awaiting counterpart confirmation.`),
      timestamp: now,
    },
  ];

  const { data: updated, error } = await supabase
    .from(COLLECTIONS.RECOVERIES)
    .update({
      ownerConfirmed,
      finderConfirmed,
      adminConfirmed,
      status: nextStatus,
      history: nextHistory,
      updatedAt: now,
    })
    .eq('id', recovery.id)
    .select('*')
    .single();

  if (error) throw new Error(error.message);

  if (fullyRecovered) {
    const sideEffects = [];
    if (recovery.foundItemId) {
      sideEffects.push(
        supabase
          .from(COLLECTIONS.FOUND_ITEMS)
          .update({ status: 'recovered', updatedAt: now })
          .eq('id', recovery.foundItemId)
      );
    }
    if (recovery.lostItemId) {
      sideEffects.push(
        supabase
          .from(COLLECTIONS.LOST_ITEMS)
          .update({ status: 'recovered', updatedAt: now })
          .eq('id', recovery.lostItemId)
      );
    }
    if (recovery.claimId) {
      sideEffects.push(
        supabase
          .from(COLLECTIONS.CLAIMS)
          .update({ status: 'recovered', updatedAt: now })
          .eq('id', recovery.claimId)
      );
    }
    if (recovery.matchId) {
      sideEffects.push(
        supabase
          .from(COLLECTIONS.MATCHES)
          .update({ status: 'recovered', updatedAt: now })
          .eq('id', recovery.matchId)
      );
    }
    await Promise.all(sideEffects);
  }

  return updated;
}
