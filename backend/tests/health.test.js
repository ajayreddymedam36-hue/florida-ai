import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import { agentOrchestrator } from '../src/orchestrator/agentOrchestrator.js';

test('GET /api/health returns service status and 5 registered agents', async () => {
  const response = await request(app).get('/api/health');

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.service, 'Findora AI Backend');
  assert.equal(response.body.status, 'ok');
  assert.equal(Array.isArray(response.body.agents), true);
  assert.equal(response.body.agents.length, 5);
  assert.ok('supabase' in response.body.integrations);
  assert.ok('gemini' in response.body.integrations);
  assert.ok('maps' in response.body.integrations);
});

test('GET /api/non-existent returns structured 404 error', async () => {
  const response = await request(app).get('/api/non-existent');

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.success, false);
  assert.equal(response.body.error.code, 'NOT_FOUND');
});

test('Central orchestrator coordinates all 5 agents cleanly', async () => {
  const agents = agentOrchestrator.getRegisteredAgents();
  assert.deepEqual(
    agents.map((a) => a.id),
    ['vision', 'matching', 'verification', 'notification', 'recovery']
  );

  const reportWorkflow = await agentOrchestrator.processReportSubmission({
    userId: 'test-user',
    report: { id: 'sample-1' },
  });
  assert.equal(reportWorkflow.workflow, 'report_submission');
  assert.ok(reportWorkflow.steps.vision);
  assert.ok(reportWorkflow.steps.matching);
  assert.ok(reportWorkflow.steps.notification);
});
