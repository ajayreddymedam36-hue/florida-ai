import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import { USER_ROLES } from '../src/config/collections.js';
import {
  evaluateVerificationAnswers,
  generateVerificationQuestions,
} from '../src/agents/verificationAgent.js';
import { sanitizeClaimResponse } from '../src/services/claimService.js';

const foundWalletWithSecret = {
  id: 'found-wallet-1',
  userId: 'finder-1',
  itemName: 'Brown Leather Wallet',
  category: 'Wallets',
  description: 'Found a brown leather wallet near station exit.',
  brand: 'Fossil',
  color: 'Brown',
  distinctiveFeatures: 'Worn corner with brass clasp',
  approximateLocation: 'Central Metro Gate B',
  privateVerificationNote: 'Blue metro card under name Rohan Mehta inside pocket',
};

test('generateVerificationQuestions strips leaked private secrets from Gemini output', async () => {
  const result = await generateVerificationQuestions(
    { foundItem: foundWalletWithSecret, matchId: 'm1' },
    {
      checkGemini: () => ({ configured: true }),
      generateJson: async () => ({
        configured: true,
        data: {
          questions: [
            { id: 'q1', prompt: 'Is there a Rohan Mehta metro card inside?' },
            { id: 'q2', prompt: 'Describe the clasp or wear marks on the exterior.' },
          ],
        },
      }),
    }
  );

  assert.equal(result.status, 'completed');
  assert.equal(result.questions[0].prompt.toLowerCase().includes('rohan'), false);
  assert.equal(result.questions[1].prompt.includes('clasp'), true);
});

test('Verification Agent blocks AI-only approval when secret is missing or deterministic check fails', async () => {
  const noSecretFound = { ...foundWalletWithSecret, privateVerificationNote: '' };
  const blockedNoSecret = await evaluateVerificationAnswers(
    {
      claimId: 'c1',
      foundItem: noSecretFound,
      questions: [{ id: 'q1', prompt: 'Describe the item' }],
      answers: [{ questionId: 'q1', answer: 'It is a brown leather Fossil wallet with brass clasp' }],
      hasCompetingClaims: false,
    },
    {
      checkGemini: () => ({ configured: true }),
      generateJson: async () => ({
        configured: true,
        data: { semanticScore: 98, conflictingDetails: false, summary: 'High AI confidence' },
      }),
    }
  );

  assert.equal(blockedNoSecret.decision, 'requires_admin_review');
  assert.equal(blockedNoSecret.aiOnlyApprovalBlocked, true);

  // Even when a secret exists, high AI score with wrong secret must NOT auto-approve
  const blockedMismatch = await evaluateVerificationAnswers(
    {
      claimId: 'c2',
      foundItem: foundWalletWithSecret,
      questions: [{ id: 'q1', prompt: 'What card is inside?' }],
      answers: [{ questionId: 'q1', answer: 'Brown leather Fossil wallet with gym pass' }],
      hasCompetingClaims: false,
    },
    {
      checkGemini: () => ({ configured: true }),
      generateJson: async () => ({
        configured: true,
        data: { semanticScore: 92, conflictingDetails: false, summary: 'Looks plausible' },
      }),
    }
  );

  assert.equal(blockedMismatch.decision, 'requires_admin_review');
  assert.equal(blockedMismatch.aiOnlyApprovalBlocked, true);
});

test('Verification Agent escalates competing claims and approves true owner with matching secret', async () => {
  const matchingAnswers = [
    {
      questionId: 'q1',
      answer: 'Brown Fossil wallet with worn corner and brass clasp near Central Metro Gate B',
    },
    {
      questionId: 'q2',
      answer: 'There is a blue metro card with the name Rohan Mehta inside the pocket',
    },
  ];

  const competing = await evaluateVerificationAnswers(
    {
      claimId: 'c3',
      foundItem: foundWalletWithSecret,
      questions: [
        { id: 'q1', prompt: 'Describe marks' },
        { id: 'q2', prompt: 'Describe hidden contents' },
      ],
      answers: matchingAnswers,
      hasCompetingClaims: true,
    },
    { checkGemini: () => ({ configured: false }) }
  );
  assert.equal(competing.decision, 'requires_admin_review');
  assert.equal(competing.hasCompetingClaims, true);

  const singleVerified = await evaluateVerificationAnswers(
    {
      claimId: 'c4',
      foundItem: foundWalletWithSecret,
      questions: [
        { id: 'q1', prompt: 'Describe marks' },
        { id: 'q2', prompt: 'Describe hidden contents' },
      ],
      answers: matchingAnswers,
      hasCompetingClaims: false,
    },
    { checkGemini: () => ({ configured: false }) }
  );
  assert.equal(singleVerified.decision, 'approved');
});

test('sanitizeClaimResponse protects private notes and internal scores from claimants', () => {
  const sanitized = sanitizeClaimResponse({
    claim: { id: 'c1', claimantId: 'u1', finderId: 'f1' },
    verification: {
      id: 'v1',
      status: 'approved',
      questions: [{ id: 'q1', prompt: 'Describe inside' }],
      claimantAnswers: [{ questionId: 'q1', answer: 'Blue card' }],
      assessment: {
        decision: 'approved',
        needsAdminReview: false,
        summary: 'Verified',
        finalScore: 90,
        deterministicScore: 88,
      },
    },
    foundItem: foundWalletWithSecret,
    requester: { uid: 'u1', role: USER_ROLES.USER },
  });

  assert.equal(sanitized.foundItem.privateVerificationNote, undefined);
  assert.equal(sanitized.verification.assessment.finalScore, undefined);
  assert.equal(sanitized.verification.assessment.decision, 'approved');

  const finderSanitized = sanitizeClaimResponse({
    claim: { id: 'c1', claimantId: 'u1', finderId: 'f1' },
    verification: {
      id: 'v1',
      status: 'requires_admin_review',
      questions: [{ id: 'q1', prompt: 'Describe inside' }],
      claimantAnswers: [{ questionId: 'q1', answer: 'Blue card' }],
      assessment: { decision: 'requires_admin_review', needsAdminReview: true, summary: 'Needs review', finalScore: 70 },
    },
    foundItem: foundWalletWithSecret,
    requester: { uid: 'f1', role: USER_ROLES.USER },
  });
  assert.equal(finderSanitized.verification.questions.length, 1);
  assert.equal(finderSanitized.verification.claimantAnswers.length, 1);
  assert.equal(finderSanitized.verification.assessment.finalScore, undefined);
});

test('Claim and Verification endpoints enforce authentication', async () => {
  assert.equal((await request(app).post('/api/claims').send({})).statusCode, 401);
  assert.equal((await request(app).get('/api/claims')).statusCode, 401);
  assert.equal((await request(app).get('/api/claims/c1')).statusCode, 401);
  assert.equal((await request(app).post('/api/claims/c1/verify').send({})).statusCode, 401);
  assert.equal((await request(app).patch('/api/claims/c1/review').send({ decision: 'approve' })).statusCode, 401);
  assert.equal((await request(app).post('/api/agents/verification/questions').send({})).statusCode, 401);
  assert.equal((await request(app).post('/api/agents/verification/evaluate').send({})).statusCode, 401);
});
