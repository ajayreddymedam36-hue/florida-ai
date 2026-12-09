import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import app from '../src/app.js';
import { USER_ROLES, USER_STATUS } from '../src/config/collections.js';
import { createRequireAuth, requireAdmin } from '../src/middleware/authMiddleware.js';

test('All /api/admin/* endpoints reject unauthenticated requests with 401', async () => {
  const routes = [
    ['get', '/api/admin/dashboard'],
    ['get', '/api/admin/reports'],
    ['patch', '/api/admin/reports/rep-1'],
    ['get', '/api/admin/claims'],
    ['patch', '/api/admin/claims/claim-1'],
    ['get', '/api/admin/users'],
    ['patch', '/api/admin/users/u-1/status'],
    ['get', '/api/admin/audit-logs'],
  ];

  for (const [method, url] of routes) {
    const res = await request(app)[method](url).send({});
    assert.equal(res.statusCode, 401, `Expected 401 for ${method.toUpperCase()} ${url}`);
  }
});

test('Admin router blocks non-admin users with 403 and permits verified admins', async () => {
  const mockAuth = createRequireAuth({
    verifyIdToken: async (token) => {
      if (token === 'normal-user') return { uid: 'u1', email: 'u1@example.com' };
      if (token === 'admin-user') return { uid: 'a1', email: 'a1@example.com' };
      throw new Error('Invalid token');
    },
    findUserById: async (uid) => {
      if (uid === 'u1') return { uid: 'u1', role: USER_ROLES.USER, status: USER_STATUS.ACTIVE };
      if (uid === 'a1') return { uid: 'a1', role: USER_ROLES.ADMIN, status: USER_STATUS.ACTIVE };
      return null;
    },
  });

  const testApp = express();
  testApp.get('/admin-check', mockAuth, requireAdmin, (req, res) => {
    res.json({ ok: true, uid: req.user.uid });
  });
  testApp.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({ code: err.code });
  });

  const userAttempt = await request(testApp)
    .get('/admin-check')
    .set('Authorization', 'Bearer normal-user');
  assert.equal(userAttempt.statusCode, 403);
  assert.equal(userAttempt.body.code, 'FORBIDDEN');

  const adminAttempt = await request(testApp)
    .get('/admin-check')
    .set('Authorization', 'Bearer admin-user');
  assert.equal(adminAttempt.statusCode, 200);
  assert.equal(adminAttempt.body.ok, true);
});
