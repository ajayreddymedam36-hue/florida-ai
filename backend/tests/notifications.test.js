import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import { sendBulkNotifications, sendNotification } from '../src/agents/notificationAgent.js';

test('sendNotification validates inputs and never fakes email delivery when unconfigured', async () => {
  const invalid = await sendNotification({ userId: '', title: '', message: '' });
  assert.equal(invalid.status, 'validation_error');
  assert.equal(invalid.emailIntegration.sent, false);

  const unconfigured = await sendNotification(
    {
      userId: 'u1',
      type: 'potential_match_found',
      title: 'Match Found',
      message: 'A potential match was found.',
    },
    { checkDatabase: () => ({ configured: false }) }
  );
  assert.equal(unconfigured.status, 'setup_required');
  assert.equal(unconfigured.emailIntegration.configured, false);
  assert.equal(unconfigured.emailIntegration.sent, false);
});

test('sendNotification and sendBulkNotifications persist structured notifications', async () => {
  const stored = [];
  const mockPersist = async (payload) => {
    const doc = { id: `n-${stored.length + 1}`, ...payload, read: false, createdAt: '2026-12-09T00:00:00.000Z' };
    stored.push(doc);
    return doc;
  };

  const results = await sendBulkNotifications(
    [
      {
        userId: 'owner-1',
        type: 'potential_match_found',
        title: 'Match Found',
        message: 'Check your AI Matches.',
      },
      {
        userId: 'finder-1',
        type: 'claim_submitted',
        title: 'Claim Submitted',
        message: 'Someone submitted a claim.',
      },
    ],
    { persistNotification: mockPersist, checkDatabase: () => ({ configured: true }) }
  );

  assert.equal(results.length, 2);
  assert.equal(results[0].status, 'sent');
  assert.equal(results[1].status, 'sent');
  assert.equal(stored.length, 2);
  assert.equal(stored[0].read, false);
});

test('Notification REST routes require authentication', async () => {
  assert.equal((await request(app).get('/api/notifications')).statusCode, 401);
  assert.equal((await request(app).patch('/api/notifications/n1/read')).statusCode, 401);
  assert.equal((await request(app).patch('/api/notifications/read-all')).statusCode, 401);
  assert.equal((await request(app).post('/api/agents/notifications/send').send({})).statusCode, 401);
});
