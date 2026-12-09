import { GoogleGenAI, Type } from '@google/genai';
import { env } from './env.js';

let genAIClient = null;

/**
 * Returns a configured Google GenAI client, or null if GEMINI_API_KEY is missing.
 * Keeps all AI calls strictly on the backend so API keys are never exposed.
 */
export function getGeminiClient() {
  if (!env.gemini.apiKey) {
    return null;
  }
  if (!genAIClient) {
    genAIClient = new GoogleGenAI({ apiKey: env.gemini.apiKey });
  }
  return genAIClient;
}

export function getGeminiStatus() {
  return {
    configured: Boolean(env.gemini.apiKey),
    model: env.gemini.model,
  };
}

/**
 * Shared helper for structured JSON generation with Google Gemini.
 * Reused across Vision, Matching, and Verification agents.
 */
export async function generateGeminiJson({
  contents,
  responseSchema,
  systemInstruction,
  temperature = 0.2,
}) {
  const client = getGeminiClient();
  if (!client) {
    return {
      configured: false,
      data: null,
    };
  }

  const response = await client.models.generateContent({
    model: env.gemini.model,
    contents,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema,
      temperature,
    },
  });

  const rawText = typeof response?.text === 'string' ? response.text.trim() : '';
  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }

  // Strip optional markdown code fences if ever returned
  const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return {
    configured: true,
    data: JSON.parse(cleanJson),
  };
}

export { Type };
