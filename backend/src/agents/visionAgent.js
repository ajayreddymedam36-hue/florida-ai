import { ITEM_CATEGORIES } from '../config/collections.js';
import { generateGeminiJson, getGeminiStatus, Type } from '../config/gemini.js';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_SIZE_BYTES } from '../validators/reportValidators.js';

const VISION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    category: { type: Type.STRING },
    itemType: { type: Type.STRING },
    color: { type: Type.STRING },
    brand: { type: Type.STRING },
    visibleText: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    visibleFeatures: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    matchingKeywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    description: { type: Type.STRING },
    confidence: { type: Type.NUMBER },
  },
  required: [
    'category',
    'itemType',
    'color',
    'brand',
    'visibleText',
    'visibleFeatures',
    'matchingKeywords',
    'description',
    'confidence',
  ],
};

const VISION_SYSTEM_INSTRUCTION = `You are Findora AI's Vision Agent for a Lost and Found platform.
Inspect ONLY what is clearly visible in the uploaded item photograph.
Rules:
1. Classify "category" into one of: ${ITEM_CATEGORIES.join(', ')}. Use "Other" if unsure.
2. Never invent or guess unseen brands, text, or features. Use "Unknown" when uncertain.
3. Keep "description" concise, neutral, and strictly factual based on visible evidence.
4. Never claim or imply that an image proves ownership.
5. Set "confidence" between 0.0 and 1.0 reflecting visual clarity.`;

/**
 * Validates raw image buffer, MIME type, and byte length prior to Gemini processing.
 */
export function validateVisionInput({ imageBuffer, mimeType }) {
  if (!imageBuffer || !Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
    return { valid: false, reason: 'No valid image buffer provided.' };
  }
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    return {
      valid: false,
      reason: `Unsupported image type "${mimeType}". Allowed: JPEG, PNG, WebP.`,
    };
  }
  if (imageBuffer.length > MAX_IMAGE_SIZE_BYTES) {
    return {
      valid: false,
      reason: `Image exceeds maximum size of ${MAX_IMAGE_SIZE_BYTES / (1024 * 1024)} MB.`,
    };
  }
  return { valid: true };
}

/**
 * Normalizes Gemini Vision output so downstream matching & UI always receive a safe shape.
 */
export function normalizeVisionOutput(raw = {}) {
  const category = ITEM_CATEGORIES.includes(raw.category) ? raw.category : 'Other';
  const cleanString = (val, fallback = 'Unknown') =>
    typeof val === 'string' && val.trim() ? val.trim() : fallback;
  const cleanArray = (arr) =>
    Array.isArray(arr)
      ? arr.map((v) => String(v || '').trim()).filter(Boolean).slice(0, 12)
      : [];

  const rawConfidence = Number(raw.confidence);
  const confidence = Number.isNaN(rawConfidence)
    ? 0
    : Number(Math.max(0, Math.min(1, rawConfidence)).toFixed(2));

  return {
    category,
    itemType: cleanString(raw.itemType, 'Unknown'),
    color: cleanString(raw.color, 'Unknown'),
    brand: cleanString(raw.brand, 'Unknown'),
    visibleText: cleanArray(raw.visibleText),
    visibleFeatures: cleanArray(raw.visibleFeatures),
    matchingKeywords: cleanArray(raw.matchingKeywords),
    description: cleanString(raw.description, 'No clear visual description available.'),
    confidence,
    ownershipProofClaimed: false,
    disclaimer: 'AI visual analysis describes visible traits only and never proves ownership.',
    analyzedAt: new Date().toISOString(),
  };
}

/**
 * AGENT 1: VISION AGENT
 * Analyses an uploaded lost/found item image using Google Gemini multimodal API.
 */
export async function analyzeItemImage(
  { imageBuffer, mimeType, fileName, itemHint } = {},
  { generateJson = generateGeminiJson, checkGemini = getGeminiStatus } = {}
) {
  if (!imageBuffer) {
    return {
      agent: 'VisionAgent',
      status: 'skipped_no_image',
      message: 'No image was provided with this report.',
      data: null,
    };
  }

  const validation = validateVisionInput({ imageBuffer, mimeType });
  if (!validation.valid) {
    return {
      agent: 'VisionAgent',
      status: 'validation_error',
      message: validation.reason,
      data: null,
    };
  }

  const geminiStatus = checkGemini();
  if (!geminiStatus.configured && generateJson === generateGeminiJson) {
    return {
      agent: 'VisionAgent',
      status: 'setup_required',
      message: 'GEMINI_API_KEY is not configured. Add it to backend/.env to enable Vision Agent.',
      data: null,
    };
  }

  try {
    const promptText = [
      'Analyze this lost/found item photograph and extract structured visual characteristics.',
      fileName ? `Original file name: ${fileName}` : '',
      itemHint ? `Reporter category hint: ${itemHint}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const result = await generateJson({
      systemInstruction: VISION_SYSTEM_INSTRUCTION,
      responseSchema: VISION_RESPONSE_SCHEMA,
      contents: [
        {
          inlineData: {
            mimeType,
            data: imageBuffer.toString('base64'),
          },
        },
        promptText,
      ],
      temperature: 0.15,
    });

    if (!result.configured || !result.data) {
      return {
        agent: 'VisionAgent',
        status: 'setup_required',
        message: 'GEMINI_API_KEY is not configured.',
        data: null,
      };
    }

    return {
      agent: 'VisionAgent',
      status: 'completed',
      message: 'Visual analysis completed.',
      data: normalizeVisionOutput(result.data),
    };
  } catch (error) {
    return {
      agent: 'VisionAgent',
      status: 'error',
      message: `Vision analysis failed: ${error.message}`,
      data: null,
    };
  }
}
