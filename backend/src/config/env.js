import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load backend/.env if present (safe no-op when running with injected cloud env vars)
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Centralized backend environment configuration.
 * Never hardcode secrets here; always read from process.env.
 */
export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigins: Array.from(
    new Set(
      [
        ...(process.env.CORS_ORIGIN || 'http://localhost:5173')
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
        process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
        process.env.VERCEL_PROJECT_PRODUCTION_URL
          ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
          : '',
      ].filter(Boolean)
    )
  ),
  supabase: {
    url: process.env.SUPABASE_URL || '',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    anonKey: process.env.SUPABASE_ANON_KEY || '',
    storageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'item-images',
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  },
  maps: {
    serverApiKey: process.env.GOOGLE_MAPS_SERVER_API_KEY || '',
  },
};
