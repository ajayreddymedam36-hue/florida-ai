import { Router } from 'express';
import { getGeminiStatus } from '../config/gemini.js';
import { getMapsStatus } from '../config/maps.js';
import { getSupabaseStatus } from '../config/supabase.js';
import { agentOrchestrator } from '../orchestrator/agentOrchestrator.js';

const router = Router();

/**
 * GET /api/health
 * Returns server health and honest configuration status of external services.
 */
router.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    service: 'Findora AI Backend',
    status: 'ok',
    timestamp: new Date().toISOString(),
    integrations: {
      supabase: getSupabaseStatus(),
      gemini: getGeminiStatus(),
      maps: getMapsStatus(),
    },
    agents: agentOrchestrator.getRegisteredAgents(),
  });
});

export default router;
