import app from './app.js';
import { env } from './config/env.js';
import { getGeminiStatus } from './config/gemini.js';
import { getMapsStatus } from './config/maps.js';
import { getSupabaseStatus } from './config/supabase.js';

const server = app.listen(env.port, () => {
  console.log(`\n[Findora AI] Backend running on http://localhost:${env.port}`);
  console.log(`[Findora AI] Environment: ${env.nodeEnv}`);
  console.log(`[Findora AI] Supabase configured: ${getSupabaseStatus().configured}`);
  console.log(`[Findora AI] Gemini configured: ${getGeminiStatus().configured}`);
  console.log(`[Findora AI] Maps server key configured: ${getMapsStatus().configured}\n`);
});

export default server;
