import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import { geocodeLocation } from '../src/config/maps.js';
import { filterAndPaginateReports } from '../src/services/reportService.js';
import { calculateDistanceKm } from '../src/utils/locationPrivacy.js';

const sampleReports = [
  {
    id: 'r-blr-1',
    reportType: 'lost',
    itemName: 'Silver MacBook',
    category: 'Laptops',
    description: 'Lost near Indiranagar Metro',
    color: 'Silver',
    country: 'India',
    city: 'Bengaluru',
    approximateLocation: 'Indiranagar 100ft Road',
    blurredCoordinates: { lat: 12.9784, lng: 77.6408, blurred: true },
    exactCoordinatesPrivate: { lat: 12.978, lng: 77.64 },
    privateVerificationNote: 'Hidden serial 123',
    lostAt: '2026-12-08T10:00:00.000Z',
    status: 'active',
    createdAt: '2026-12-08T10:30:00.000Z',
  },
  {
    id: 'r-blr-2',
    reportType: 'found',
    itemName: 'Black Wallet',
    category: 'Wallets',
    description: 'Found near Koramangala',
    color: 'Black',
    country: 'India',
    city: 'Bengaluru',
    approximateLocation: 'Koramangala 4th Block',
    blurredCoordinates: { lat: 12.9352, lng: 77.6245, blurred: true },
    foundAt: '2026-12-01T08:00:00.000Z',
    status: 'active',
    createdAt: '2026-12-01T08:15:00.000Z',
  },
  {
    id: 'r-ldn-1',
    reportType: 'found',
    itemName: 'Blue Backpack',
    category: 'Bags',
    description: 'Found at Heathrow',
    color: 'Blue',
    country: 'UK',
    city: 'London',
    approximateLocation: 'Heathrow Terminal 5',
    blurredCoordinates: { lat: 51.47, lng: -0.4543, blurred: true },
    foundAt: '2026-12-08T14:00:00.000Z',
    status: 'cancelled',
    createdAt: '2026-12-08T14:15:00.000Z',
  },
];

test('calculateDistanceKm computes accurate Haversine distance', () => {
  const dist = calculateDistanceKm({ lat: 12.9784, lng: 77.6408 }, { lat: 12.9352, lng: 77.6245 });
  assert.ok(dist > 4 && dist < 7);
  assert.equal(calculateDistanceKm(null, { lat: 12, lng: 77 }), null);
});

test('filterAndPaginateReports filters by search, category, date, distance radius, and excludes cancelled', () => {
  const activeOnly = filterAndPaginateReports(sampleReports, { excludeCancelled: true });
  assert.equal(activeOnly.total, 2);

  // Never leaks private fields on public map results
  assert.equal(activeOnly.items[0].privateVerificationNote, undefined);
  assert.equal(activeOnly.items[0].exactCoordinatesPrivate, undefined);

  const bySearch = filterAndPaginateReports(sampleReports, { search: 'Indiranagar', excludeCancelled: true });
  assert.equal(bySearch.total, 1);
  assert.equal(bySearch.items[0].id, 'r-blr-1');

  const byDate = filterAndPaginateReports(sampleReports, {
    dateFrom: '2026-12-05T00:00:00.000Z',
    excludeCancelled: true,
  });
  assert.equal(byDate.total, 1);
  assert.equal(byDate.items[0].id, 'r-blr-1');

  const within3km = filterAndPaginateReports(sampleReports, {
    lat: 12.978,
    lng: 77.64,
    radiusKm: 3,
    excludeCancelled: true,
  });
  assert.equal(within3km.total, 1);
  assert.equal(within3km.items[0].id, 'r-blr-1');
  assert.ok(typeof within3km.items[0].distanceKm === 'number');
});

test('geocodeLocation uses free OpenStreetMap Nominatim when Google Maps key is absent', async () => {
  const mockFetch = async () => ({
    ok: true,
    json: async () => [
      {
        display_name: 'Bengaluru, Karnataka, India',
        lat: '12.9716',
        lon: '77.5946',
      },
    ],
  });

  const direct = await geocodeLocation('Bengaluru', { fetchImpl: mockFetch });
  assert.equal(direct.configured, true);
  assert.equal(direct.provider, 'openstreetmap_nominatim');
  assert.equal(direct.results.length, 1);
  assert.equal(direct.results[0].coordinates.lat, 12.9716);

  const emptyQuery = await request(app).get('/api/platform/geocode');
  assert.equal(emptyQuery.statusCode, 200);
  assert.equal(emptyQuery.body.success, true);
  assert.equal(emptyQuery.body.configured, true);
});
