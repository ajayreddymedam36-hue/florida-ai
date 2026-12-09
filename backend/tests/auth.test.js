import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import { COLLECTIONS, USER_ROLES, USER_STATUS } from '../src/config/collections.js';
import { createRequireAuth, requireAdmin } from '../src/middleware/authMiddleware.js';
import {
  buildUserDocument,
  COLLECTION_SCHEMAS,
  toPublicUserSummary,
} from '../src/services/databaseSchema.js';
import {
  validateProfileUpdateInput,
  validateRegisterInput,
} from '../src/validators/authValidators.js';

test('All 10 required Firestore collections are defined', () => {
  assert.deepEqual(Object.values(COLLECTIONS), [
    'users',
    'lost_items',
    'found_items',
    'matches',
    'claims',
    'verifications',
    'notifications',
    'recoveries',
    'custody_records',
    'audit_logs',
  ]);
  assert.equal(Object.keys(COLLECTION_SCHEMAS).length, 10);
});

test('Registration and profile validators reject invalid input and normalize valid input', () => {
  const invalid = validateRegisterInput({
    fullName: 'A',
    email: 'not-an-email',
    password: '123',
    country: '',
    city: '',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.length >= 4);

  const valid = validateRegisterInput({
    fullName: '  Priya Nair  ',
    email: 'PRIYA@Example.com',
    password: 'StrongPassword123',
    phone: '+91 98765 43210',
    country: 'India',
    city: 'Bengaluru',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.data.email, 'priya@example.com');
  assert.equal(valid.data.fullName, 'Priya Nair');

  const emptyUpdate = validateProfileUpdateInput({ role: 'admin', uid: 'hack' });
  assert.equal(emptyUpdate.valid, false);
});

test('Public user summary strips private contact details and role', () => {
  const userDoc = buildUserDocument({
    uid: 'user-123',
    fullName: 'Jordan Lee',
    email: 'jordan@example.com',
    phone: '+1 555 0100',
    country: 'Canada',
    city: 'Toronto',
    role: USER_ROLES.USER,
  });

  const publicSummary = toPublicUserSummary(userDoc);
  assert.equal(publicSummary.displayName, 'Jordan');
  assert.equal(publicSummary.city, 'Toronto');
  assert.equal(publicSummary.email, undefined);
  assert.equal(publicSummary.phone, undefined);
  assert.equal(publicSummary.role, undefined);
});

test('Auth middleware enforces token verification, suspension checks, and RBAC', async () => {
  const mockAuthMiddleware = createRequireAuth({
    verifyIdToken: async (token) => {
      if (token === 'valid-user-token') return { uid: 'u1', email: 'u1@example.com' };
      if (token === 'valid-admin-token') return { uid: 'a1', email: 'a1@example.com' };
      if (token === 'suspended-token') return { uid: 's1', email: 's1@example.com' };
      throw new Error('Bad token');
    },
    findUserById: async (uid) => {
      if (uid === 'u1') return { uid: 'u1', email: 'u1@example.com', role: USER_ROLES.USER, status: USER_STATUS.ACTIVE };
      if (uid === 'a1') return { uid: 'a1', email: 'a1@example.com', role: USER_ROLES.ADMIN, status: USER_STATUS.ACTIVE };
      if (uid === 's1') return { uid: 's1', email: 's1@example.com', role: USER_ROLES.USER, status: USER_STATUS.SUSPENDED };
      return null;
    },
  });

  // Missing token -> 401
  let nextErr = null;
  await mockAuthMiddleware({ headers: {} }, {}, (err) => {
    nextErr = err;
  });
  assert.equal(nextErr.statusCode, 401);

  // Suspended user -> 403
  nextErr = null;
  await mockAuthMiddleware({ headers: { authorization: 'Bearer suspended-token' } }, {}, (err) => {
    nextErr = err;
  });
  assert.equal(nextErr.statusCode, 403);
  assert.equal(nextErr.code, 'ACCOUNT_SUSPENDED');

  // Normal user passes requireAuth, blocked by requireAdmin
  const userReq = { headers: { authorization: 'Bearer valid-user-token' } };
  nextErr = null;
  await mockAuthMiddleware(userReq, {}, (err) => {
    nextErr = err || null;
  });
  assert.equal(nextErr, null);
  assert.equal(userReq.user.role, 'user');

  let adminErr = null;
  requireAdmin(userReq, {}, (err) => {
    adminErr = err || null;
  });
  assert.equal(adminErr.statusCode, 403);

  // Admin passes requireAdmin
  const adminReq = { headers: { authorization: 'Bearer valid-admin-token' } };
  await mockAuthMiddleware(adminReq, {}, () => {});
  adminErr = null;
  requireAdmin(adminReq, {}, (err) => {
    adminErr = err || null;
  });
  assert.equal(adminErr, null);
});

test('Protected /api/auth/me rejects unauthenticated requests and /api/platform/stats reports honest setup state', async () => {
  const meRes = await request(app).get('/api/auth/me');
  assert.equal(meRes.statusCode, 401);

  const statsRes = await request(app).get('/api/platform/stats');
  assert.equal(statsRes.statusCode, 200);
  assert.equal(statsRes.body.success, true);
  assert.equal(typeof statsRes.body.configured, 'boolean');
  if (statsRes.body.configured) {
    assert.ok(statsRes.body.stats && typeof statsRes.body.stats.totalLostItems === 'number');
  } else {
    assert.equal(statsRes.body.stats, null);
  }
});
