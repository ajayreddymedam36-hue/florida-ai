import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import { findPotentialMatches, normalizeWeights } from '../src/agents/matchingAgent.js';

const lostPhone = {
  id: 'lost-1',
  reportType: 'lost',
  userId: 'owner-1',
  itemName: 'Samsung Galaxy S24 Smartphone',
  category: 'Mobile Phones',
  description: 'Black Samsung smartphone with protective case and small scratch near bottom corner.',
  color: 'Black',
  brand: 'Samsung',
  distinctiveFeatures: 'Black protective case, scratch near corner',
  lostAt: '2026-12-07T10:00:00.000Z',
  country: 'India',
  city: 'Bengaluru',
  approximateLocation: 'Indiranagar Metro Station',
  blurredCoordinates: { lat: 12.9784, lng: 77.6408, blurred: true },
  visionAnalysis: {
    category: 'Mobile Phones',
    itemType: 'Smartphone',
    color: 'Black',
    brand: 'Samsung',
    visibleFeatures: ['Black protective case', 'Visible scratch near corner'],
    matchingKeywords: ['samsung', 'smartphone', 'black case'],
    description: 'A black smartphone with a protective case.',
  },
  status: 'active',
};

const strongFoundPhone = {
  id: 'found-1',
  reportType: 'found',
  userId: 'finder-1',
  itemName: 'Black Samsung Smartphone',
  category: 'Mobile Phones',
  description: 'Found a black Samsung phone in a protective case near Indiranagar metro exit.',
  color: 'Black',
  brand: 'Samsung',
  distinctiveFeatures: 'Scratch near corner',
  foundAt: '2026-12-07T15:00:00.000Z',
  country: 'India',
  city: 'Bengaluru',
  approximateLocation: 'Indiranagar Metro Exit',
  blurredCoordinates: { lat: 12.9791, lng: 77.6412, blurred: true },
  visionAnalysis: {
    category: 'Mobile Phones',
    itemType: 'Smartphone',
    color: 'Black',
    brand: 'Samsung',
    visibleFeatures: ['Black protective case'],
    matchingKeywords: ['samsung', 'phone', 'black'],
    description: 'A black smartphone in a protective case.',
  },
  status: 'active',
};

const unrelatedFoundBag = {
  id: 'found-2',
  reportType: 'found',
  userId: 'finder-2',
  itemName: 'Red Canvas Backpack',
  category: 'Bags',
  description: 'Red hiking backpack found at airport terminal.',
  color: 'Red',
  brand: 'Wildcraft',
  foundAt: '2026-12-01T08:00:00.000Z',
  country: 'UK',
  city: 'London',
  approximateLocation: 'Heathrow Terminal 5',
  status: 'active',
};

test('normalizeWeights normalizes custom weights to sum to 1.0', () => {
  const weights = normalizeWeights({
    imageSimilarity: 60,
    descriptionSimilarity: 40,
    itemCharacteristics: 0,
    locationProximity: 0,
    timeCompatibility: 0,
  });
  assert.equal(Number((weights.imageSimilarity + weights.descriptionSimilarity).toFixed(4)), 1);
  assert.equal(weights.imageSimilarity, 0.6);
});

test('Matching Agent ranks strong match high, excludes unrelated/closed/duplicate/self items, and never marks recovered', async () => {
  const closedFound = { ...strongFoundPhone, id: 'found-closed', status: 'recovered' };
  const selfFound = { ...strongFoundPhone, id: 'found-self', userId: 'owner-1' };

  const result = await findPotentialMatches(
    {
      targetItem: lostPhone,
      candidates: [strongFoundPhone, strongFoundPhone, unrelatedFoundBag, closedFound, selfFound],
      minScore: 40,
    },
    { checkGemini: () => ({ configured: false }) }
  );

  assert.equal(result.status, 'completed');
  assert.equal(result.matches.length, 1);
  assert.equal(result.matches[0].lostItemId, 'lost-1');
  assert.equal(result.matches[0].foundItemId, 'found-1');
  assert.equal(result.matches[0].status, 'potential_match');
  assert.ok(result.matches[0].matchScore >= 75);
  assert.ok(result.matches[0].reasons.includes('Same item category'));
  assert.ok(result.matches[0].scoreBreakdown.locationProximity >= 80);
});

test('Matching Agent supports Gemini semantic refinement and falls back safely on error', async () => {
  const refined = await findPotentialMatches(
    { targetItem: lostPhone, candidates: [strongFoundPhone], minScore: 40 },
    {
      checkGemini: () => ({ configured: true }),
      generateJson: async () => ({
        configured: true,
        data: {
          semanticScore: 95,
          reasons: ['Same Samsung phone model and protective case'],
        },
      }),
    }
  );
  assert.equal(refined.matches[0].aiEnhanced, true);
  assert.ok(refined.matches[0].reasons.includes('Same Samsung phone model and protective case'));

  const fallback = await findPotentialMatches(
    { targetItem: lostPhone, candidates: [strongFoundPhone], minScore: 40 },
    {
      checkGemini: () => ({ configured: true }),
      generateJson: async () => {
        throw new Error('Temporary Gemini error');
      },
    }
  );
  assert.equal(fallback.matches.length, 1);
  assert.equal(fallback.matches[0].aiEnhanced, false);
});

test('Matching endpoints enforce authentication', async () => {
  assert.equal((await request(app).get('/api/matches')).statusCode, 401);
  assert.equal((await request(app).get('/api/matches/sample-id')).statusCode, 401);
  assert.equal((await request(app).post('/api/agents/matching/find').send({ reportId: 'r1' })).statusCode, 401);
});
