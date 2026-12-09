import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import { blurCoordinates } from '../src/utils/locationPrivacy.js';
import { toAuthorizedReport, toPublicReport } from '../src/services/reportService.js';
import {
  CUSTODY_OPTIONS,
  MAX_IMAGE_SIZE_BYTES,
  validateFoundReportInput,
  validateLostReportInput,
  validateReportPatchInput,
} from '../src/validators/reportValidators.js';

test('blurCoordinates offsets exact coordinates cleanly for privacy', () => {
  const exact = { lat: 12.9716, lng: 77.5946 };
  const blurred = blurCoordinates(exact);

  assert.equal(blurred.blurred, true);
  assert.ok(Math.abs(blurred.lat - exact.lat) <= 0.005);
  assert.ok(Math.abs(blurred.lng - exact.lng) <= 0.005);
  assert.notEqual(`${blurred.lat},${blurred.lng}`, `${exact.lat},${exact.lng}`);
  assert.equal(blurCoordinates(null), null);
});

test('validateLostReportInput validates required fields and rejects bad image type or size', () => {
  const validFile = { mimetype: 'image/jpeg', size: 1024 * 500 };
  const badTypeFile = { mimetype: 'application/pdf', size: 1024 };
  const oversizedFile = { mimetype: 'image/png', size: MAX_IMAGE_SIZE_BYTES + 10 };

  const baseBody = {
    itemName: 'Silver MacBook Pro',
    category: 'Laptops',
    description: '14-inch silver laptop inside a grey sleeve.',
    brand: 'Apple',
    color: 'Silver',
    distinctiveFeatures: 'Small sticker on lid',
    privateVerificationNote: 'Serial ends with 99X',
    lostAt: '2026-12-08T14:30',
    country: 'India',
    city: 'Bengaluru',
    approximateLocation: 'Indiranagar Metro Station',
    coordinates: JSON.stringify({ lat: 12.9784, lng: 77.6408 }),
  };

  assert.equal(validateLostReportInput(baseBody, validFile).valid, true);
  assert.equal(validateLostReportInput(baseBody, badTypeFile).valid, false);
  assert.equal(validateLostReportInput(baseBody, oversizedFile).valid, false);
  assert.equal(validateLostReportInput({ ...baseBody, category: 'InvalidCategory' }, validFile).valid, false);
});

test('validateFoundReportInput enforces valid custody option', () => {
  const body = {
    itemName: 'Black Leather Wallet',
    category: 'Wallets',
    description: 'Found near park bench in the morning.',
    color: 'Black',
    foundAt: '2026-12-09T09:00',
    country: 'UK',
    city: 'London',
    approximateLocation: 'Hyde Park South Entrance',
    custodyStatus: CUSTODY_OPTIONS[1],
  };

  assert.equal(validateFoundReportInput(body).valid, true);
  assert.equal(validateFoundReportInput({ ...body, custodyStatus: 'Left on street' }).valid, false);
});

test('toPublicReport and toAuthorizedReport never leak privateVerificationNote or exact coordinates', () => {
  const rawDoc = {
    id: 'rep-1',
    reportType: 'found',
    userId: 'user-99',
    itemName: 'Samsung Galaxy S24',
    category: 'Mobile Phones',
    description: 'Black smartphone with protective case.',
    brand: 'Samsung',
    color: 'Black',
    distinctiveFeatures: 'Scratch near corner',
    privateVerificationNote: 'Wallpaper is a golden retriever',
    foundAt: '2026-12-09T08:00:00.000Z',
    country: 'India',
    city: 'Mumbai',
    approximateLocation: 'Andheri West',
    blurredCoordinates: { lat: 19.121, lng: 72.831, blurred: true },
    exactCoordinatesPrivate: { lat: 19.1197, lng: 72.8295 },
    custodyStatus: CUSTODY_OPTIONS[0],
    custodyRecordId: 'cust-1',
    status: 'active',
    createdAt: '2026-12-09T08:10:00.000Z',
    updatedAt: '2026-12-09T08:10:00.000Z',
  };

  const pub = toPublicReport(rawDoc);
  assert.equal(pub.privateVerificationNote, undefined);
  assert.equal(pub.exactCoordinatesPrivate, undefined);
  assert.equal(pub.userId, undefined);
  assert.equal(pub.custodyRecordId, undefined);

  const authView = toAuthorizedReport(rawDoc);
  assert.equal(authView.privateVerificationNote, undefined);
  assert.equal(authView.exactCoordinatesPrivate, undefined);
  assert.equal(authView.hasPrivateVerificationNote, true);
  assert.equal(authView.userId, 'user-99');
});

test('validateReportPatchInput blocks disallowed status values', () => {
  assert.equal(validateReportPatchInput({ status: 'recovered' }).valid, true);
  assert.equal(validateReportPatchInput({ status: 'hacked_status' }).valid, false);
});

test('Report mutation endpoints require authentication and GET /api/reports returns honest setup state', async () => {
  const lostRes = await request(app).post('/api/reports/lost').send({});
  assert.equal(lostRes.statusCode, 401);

  const foundRes = await request(app).post('/api/reports/found').send({});
  assert.equal(foundRes.statusCode, 401);

  const patchRes = await request(app).patch('/api/reports/test-id').send({ status: 'cancelled' });
  assert.equal(patchRes.statusCode, 401);

  const delRes = await request(app).delete('/api/reports/test-id');
  assert.equal(delRes.statusCode, 401);

  const listRes = await request(app).get('/api/reports');
  assert.equal(listRes.statusCode, 200);
  assert.equal(listRes.body.success, true);
  assert.equal(typeof listRes.body.configured, 'boolean');
  assert.equal(Array.isArray(listRes.body.items), true);
});
