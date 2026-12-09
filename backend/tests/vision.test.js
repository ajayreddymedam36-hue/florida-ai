import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import {
  analyzeItemImage,
  normalizeVisionOutput,
  validateVisionInput,
} from '../src/agents/visionAgent.js';
import { agentOrchestrator } from '../src/orchestrator/agentOrchestrator.js';
import { MAX_IMAGE_SIZE_BYTES } from '../src/validators/reportValidators.js';

test('validateVisionInput enforces valid buffer, MIME type, and 5MB limit', () => {
  assert.equal(validateVisionInput({ imageBuffer: null, mimeType: 'image/jpeg' }).valid, false);
  assert.equal(
    validateVisionInput({ imageBuffer: Buffer.from('abc'), mimeType: 'application/pdf' }).valid,
    false
  );
  assert.equal(
    validateVisionInput({
      imageBuffer: Buffer.alloc(MAX_IMAGE_SIZE_BYTES + 1),
      mimeType: 'image/png',
    }).valid,
    false
  );
  assert.equal(
    validateVisionInput({ imageBuffer: Buffer.from('valid-img'), mimeType: 'image/webp' }).valid,
    true
  );
});

test('normalizeVisionOutput safely clamps confidence, defaults invalid categories, and never claims ownership', () => {
  const normalized = normalizeVisionOutput({
    category: 'NotARealCategory',
    itemType: 'Smartphone',
    color: 'Black',
    brand: '',
    visibleText: ['Samsung', ''],
    visibleFeatures: ['Scratch near corner'],
    matchingKeywords: ['phone', 'black'],
    description: 'A black smartphone in a case.',
    confidence: 1.8,
  });

  assert.equal(normalized.category, 'Other');
  assert.equal(normalized.brand, 'Unknown');
  assert.equal(normalized.confidence, 1);
  assert.equal(normalized.ownershipProofClaimed, false);
  assert.deepEqual(normalized.visibleText, ['Samsung']);
});

test('analyzeItemImage handles missing image, unconfigured Gemini, valid analysis, and errors', async () => {
  const noImg = await analyzeItemImage({});
  assert.equal(noImg.status, 'skipped_no_image');

  const unconfigured = await analyzeItemImage(
    { imageBuffer: Buffer.from('img'), mimeType: 'image/jpeg' },
    { checkGemini: () => ({ configured: false }) }
  );
  assert.equal(unconfigured.status, 'setup_required');

  const completed = await analyzeItemImage(
    { imageBuffer: Buffer.from('img'), mimeType: 'image/jpeg', fileName: 'phone.jpg' },
    {
      checkGemini: () => ({ configured: true }),
      generateJson: async () => ({
        configured: true,
        data: {
          category: 'Mobile Phones',
          itemType: 'Smartphone',
          color: 'Black',
          brand: 'Samsung',
          visibleText: [],
          visibleFeatures: ['Black protective case', 'Visible scratch near corner'],
          matchingKeywords: ['samsung', 'smartphone', 'black case'],
          description: 'A black smartphone with a protective case.',
          confidence: 0.91,
        },
      }),
    }
  );
  assert.equal(completed.status, 'completed');
  assert.equal(completed.data.category, 'Mobile Phones');
  assert.equal(completed.data.brand, 'Samsung');
  assert.equal(completed.data.confidence, 0.91);
  assert.equal(completed.data.ownershipProofClaimed, false);

  const failed = await analyzeItemImage(
    { imageBuffer: Buffer.from('img'), mimeType: 'image/png' },
    {
      checkGemini: () => ({ configured: true }),
      generateJson: async () => {
        throw new Error('Quota exceeded');
      },
    }
  );
  assert.equal(failed.status, 'error');
  assert.match(failed.message, /Quota exceeded/);
});

test('Orchestrator deduplicates immediate duplicate report events', async () => {
  const first = await agentOrchestrator.processReportSubmission(
    { userId: 'u1', report: { id: 'dup-test-1', reportType: 'lost' } },
    { persistReportUpdate: async () => {} }
  );
  assert.equal(first.deduplicated, false);

  const second = await agentOrchestrator.processReportSubmission(
    { userId: 'u1', report: { id: 'dup-test-1', reportType: 'lost' } },
    { persistReportUpdate: async () => {} }
  );
  assert.equal(second.deduplicated, true);
});

test('POST /api/agents/vision/analyze requires authentication', async () => {
  const res = await request(app).post('/api/agents/vision/analyze').send({});
  assert.equal(res.statusCode, 401);
});
