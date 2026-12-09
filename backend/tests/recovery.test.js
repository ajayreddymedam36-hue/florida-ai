import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import {
  coordinateRecovery,
  RECOVERY_STATUSES,
  suggestSafeHandoverLocations,
  validateHandoverLocation,
} from '../src/agents/recoveryAgent.js';

test('validateHandoverLocation blocks private residential locations and allows public venues', () => {
  assert.equal(validateHandoverLocation('Come to my home at evening').valid, false);
  assert.equal(validateHandoverLocation('Apartment 4B').valid, false);
  assert.equal(validateHandoverLocation('Central Metro Lost & Found Desk').valid, true);
});

test('suggestSafeHandoverLocations prioritizes recorded custody desk and safe public points', () => {
  const suggestions = suggestSafeHandoverLocations({
    city: 'Bengaluru',
    country: 'India',
    custodyInstitution: 'Kempegowda Metro Lost & Found Office',
  });

  assert.ok(suggestions.length >= 3);
  assert.equal(suggestions[0].type, 'authorized_desk');
  assert.ok(suggestions[0].label.includes('Kempegowda Metro Lost & Found Office'));
});

test('coordinateRecovery validates unsafe locations and returns all 10 supported statuses', async () => {
  const rejected = await coordinateRecovery({
    claimId: 'c1',
    handoverLocation: 'Meet at my house doorstep',
  });
  assert.equal(rejected.status, 'validation_error');

  const ok = await coordinateRecovery({
    claimId: 'c1',
    handoverLocation: 'City Library Security Desk',
    foundItem: { city: 'Toronto', country: 'Canada', custodyStatus: 'Item is safely with me temporarily.' },
  });
  assert.equal(ok.status, 'completed');
  assert.equal(ok.supportedStatuses.length, 10);
  assert.deepEqual(ok.supportedStatuses, RECOVERY_STATUSES);
});

test('Recovery REST endpoints enforce authentication', async () => {
  assert.equal((await request(app).post('/api/recoveries').send({})).statusCode, 401);
  assert.equal((await request(app).get('/api/recoveries')).statusCode, 401);
  assert.equal((await request(app).patch('/api/recoveries/r1/status').send({})).statusCode, 401);
  assert.equal((await request(app).post('/api/recoveries/r1/confirm').send({})).statusCode, 401);
  assert.equal((await request(app).post('/api/agents/recovery/coordinate').send({})).statusCode, 401);
});
