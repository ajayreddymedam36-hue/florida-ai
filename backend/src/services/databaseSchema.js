import { USER_ROLES, USER_STATUS } from '../config/collections.js';

/**
 * Schema builders for Findora AI's 10 Cloud Firestore collections.
 * Ensures every document uses consistent IDs, timestamps, user references, and status fields.
 */

export function buildUserDocument({
  uid,
  fullName,
  email,
  phone = '',
  country,
  city,
  role = USER_ROLES.USER,
}) {
  const now = new Date().toISOString();
  return {
    id: uid,
    uid,
    fullName: fullName.trim(),
    email: email.trim().toLowerCase(),
    phone: phone ? phone.trim() : '',
    country: country.trim(),
    city: city.trim(),
    role: role === USER_ROLES.ADMIN ? USER_ROLES.ADMIN : USER_ROLES.USER,
    status: USER_STATUS.ACTIVE,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };
}

/**
 * Strips private user fields before returning data to other users.
 * Never exposes email, phone, or internal flags publicly.
 */
export function toPublicUserSummary(userDoc) {
  if (!userDoc) return null;
  const firstName = (userDoc.fullName || 'Findora User').split(' ')[0];
  return {
    id: userDoc.uid || userDoc.id,
    displayName: firstName,
    country: userDoc.country || 'Unknown',
    city: userDoc.city || 'Unknown',
  };
}

/**
 * Returns the full profile for the authenticated user themselves (or an admin).
 */
export function toSelfUserProfile(userDoc) {
  if (!userDoc) return null;
  return {
    uid: userDoc.uid || userDoc.id,
    fullName: userDoc.fullName,
    email: userDoc.email,
    phone: userDoc.phone || '',
    country: userDoc.country,
    city: userDoc.city,
    role: userDoc.role || USER_ROLES.USER,
    status: userDoc.status || USER_STATUS.ACTIVE,
    createdAt: userDoc.createdAt,
    updatedAt: userDoc.updatedAt,
  };
}

/**
 * Document structure blueprints for all 10 Firestore collections (used across Phases 2–10).
 */
export const COLLECTION_SCHEMAS = {
  users: ['id', 'uid', 'fullName', 'email', 'phone', 'country', 'city', 'role', 'status', 'createdAt', 'updatedAt'],
  lost_items: ['id', 'userId', 'itemName', 'category', 'description', 'imageUrl', 'brand', 'color', 'distinctiveFeatures', 'lostAt', 'country', 'city', 'approximateLocation', 'blurredCoordinates', 'visionAnalysis', 'status', 'createdAt', 'updatedAt'],
  found_items: ['id', 'userId', 'itemName', 'category', 'description', 'imageUrl', 'brand', 'color', 'distinctiveFeatures', 'foundAt', 'country', 'city', 'approximateLocation', 'blurredCoordinates', 'custodyStatus', 'visionAnalysis', 'status', 'createdAt', 'updatedAt'],
  matches: ['id', 'lostItemId', 'foundItemId', 'lostUserId', 'foundUserId', 'matchScore', 'scoreBreakdown', 'reasons', 'status', 'createdAt', 'updatedAt'],
  claims: ['id', 'matchId', 'lostItemId', 'foundItemId', 'claimantId', 'finderId', 'status', 'verificationId', 'createdAt', 'updatedAt'],
  verifications: ['id', 'claimId', 'matchId', 'claimantId', 'questions', 'privateAnswersRef', 'claimantAnswers', 'assessment', 'status', 'reviewedByAdminId', 'createdAt', 'updatedAt'],
  notifications: ['id', 'userId', 'type', 'title', 'message', 'relatedId', 'read', 'createdAt', 'updatedAt'],
  recoveries: ['id', 'claimId', 'matchId', 'ownerId', 'finderId', 'custodyRecordId', 'handoverLocation', 'status', 'ownerConfirmed', 'finderConfirmed', 'history', 'createdAt', 'updatedAt'],
  custody_records: ['id', 'foundItemId', 'holderUserId', 'custodyType', 'institutionName', 'notes', 'status', 'createdAt', 'updatedAt'],
  audit_logs: ['id', 'actorId', 'actorRole', 'action', 'targetCollection', 'targetId', 'details', 'createdAt'],
};
