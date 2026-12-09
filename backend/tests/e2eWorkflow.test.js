import test from 'node:test';
import assert from 'node:assert/strict';
import { agentOrchestrator } from '../src/orchestrator/agentOrchestrator.js';
import { coordinateRecovery } from '../src/agents/recoveryAgent.js';

test('End-to-end 5-agent workflow: Report -> Vision -> Matching -> Verification -> Notification -> Recovery', async () => {
  const lostReport = {
    id: 'e2e-lost-1',
    reportType: 'lost',
    userId: 'user-owner',
    itemName: 'Navy Blue Sony Headphones',
    category: 'Electronics',
    description: 'Lost wireless noise-cancelling Sony headphones in a hard grey travel case.',
    color: 'Navy Blue',
    brand: 'Sony',
    distinctiveFeatures: 'Small white sticker inside headband',
    lostAt: '2026-12-08T11:00:00.000Z',
    country: 'India',
    city: 'Bengaluru',
    approximateLocation: 'MG Road Metro Station',
    blurredCoordinates: { lat: 12.9756, lng: 77.6066, blurred: true },
    status: 'active',
  };

  const foundReport = {
    id: 'e2e-found-1',
    reportType: 'found',
    userId: 'user-finder',
    itemName: 'Sony Wireless Headphones in Grey Case',
    category: 'Electronics',
    description: 'Found navy blue Sony headphones in a grey zip case near MG Road Metro ticket counter.',
    color: 'Navy Blue',
    brand: 'Sony',
    distinctiveFeatures: 'White sticker inside headband',
    privateVerificationNote: 'Small white smiley sticker inside right earcup hinge',
    foundAt: '2026-12-08T13:30:00.000Z',
    country: 'India',
    city: 'Bengaluru',
    approximateLocation: 'MG Road Metro Ticket Counter',
    blurredCoordinates: { lat: 12.976, lng: 77.607, blurred: true },
    custodyStatus: 'Item has been submitted to an authorised lost-and-found desk.',
    custodyInstitution: 'MG Road Metro Station Lost & Found Desk',
    status: 'active',
  };

  // Step 1 & 2: Found item submitted -> Orchestrator runs Vision + Matching + Notifications
  const submissionWorkflow = await agentOrchestrator.processReportSubmission(
    {
      userId: foundReport.userId,
      report: foundReport,
      candidates: [lostReport],
    },
    {
      persistReportUpdate: async () => {},
      persistMatches: async () => {},
      checkDatabase: () => ({ configured: false }),
    }
  );

  assert.equal(submissionWorkflow.steps.vision.status, 'skipped_no_image');
  assert.equal(submissionWorkflow.steps.matching.status, 'completed');
  assert.equal(submissionWorkflow.steps.matching.matches.length, 1);
  assert.equal(submissionWorkflow.steps.matching.matches[0].lostItemId, 'e2e-lost-1');
  assert.equal(submissionWorkflow.steps.matching.matches[0].foundItemId, 'e2e-found-1');
  assert.ok(submissionWorkflow.steps.matching.matches[0].matchScore >= 70);
  // Notifications prepared for both finder and lost owner
  assert.equal(submissionWorkflow.steps.notification.length, 2);

  // Step 3: Initiate private verification questions
  const claimInit = await agentOrchestrator.initiateClaimVerification({
    foundItem: foundReport,
    lostItem: lostReport,
    matchId: submissionWorkflow.steps.matching.matches[0].id,
    claimantId: lostReport.userId,
    finderId: foundReport.userId,
  });
  assert.ok(claimInit.questionsResult.questions.length >= 3);
  assert.equal(
    claimInit.questionsResult.questions.some((q) => q.prompt.toLowerCase().includes('smiley')),
    false
  );

  // Step 4: Genuine owner submits matching private verification answer
  const claimEval = await agentOrchestrator.processClaimWorkflow({
    claim: { id: 'e2e-claim-1', claimantId: lostReport.userId },
    verification: { questions: claimInit.questionsResult.questions },
    foundItem: foundReport,
    answers: [
      { questionId: 'q1', answer: 'Sony navy blue headphones with white sticker inside headband' },
      { questionId: 'q2', answer: 'There is a small white smiley sticker inside the right earcup hinge' },
      { questionId: 'q3', answer: 'Lost near MG Road Metro Station around 11am' },
    ],
    hasCompetingClaims: false,
  });

  assert.equal(claimEval.steps.evaluation.decision, 'approved');
  assert.ok(claimEval.steps.recovery);
  assert.equal(claimEval.steps.recovery.status, 'completed');
  assert.ok(
    claimEval.steps.recovery.suggestedLocations[0].label.includes('MG Road Metro Station Lost & Found Desk')
  );

  // Step 5: Recovery Coordinator enforces safe public handover
  const unsafeHandover = await coordinateRecovery({
    claimId: 'e2e-claim-1',
    foundItem: foundReport,
    handoverLocation: 'Come to my apartment 12B',
  });
  assert.equal(unsafeHandover.status, 'validation_error');

  const safeHandover = await coordinateRecovery({
    claimId: 'e2e-claim-1',
    foundItem: foundReport,
    handoverLocation: 'MG Road Metro Station Lost & Found Desk',
  });
  assert.equal(safeHandover.status, 'completed');
});
