import { generateGeminiJson, getGeminiStatus, Type } from '../config/gemini.js';

/**
 * AGENT 2: MATCHING AGENT
 * Identifies candidate matches between lost and found items using configurable
 * deterministic scoring plus optional Gemini semantic refinement.
 *
 * IMPORTANT: Match scores are candidate-ranking suggestions only — never proof
 * of ownership or statistical probabilities.
 */
export const DEFAULT_MATCH_WEIGHTS = Object.freeze({
  imageSimilarity: 0.3,
  descriptionSimilarity: 0.25,
  itemCharacteristics: 0.2,
  locationProximity: 0.15,
  timeCompatibility: 0.1,
});

const EXCLUDED_STATUSES = new Set(['closed', 'recovered', 'cancelled']);

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'with',
  'is', 'was', 'it', 'near', 'by', 'from', 'my', 'found', 'lost', 'item',
]);

const GEMINI_MATCH_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    semanticScore: { type: Type.NUMBER },
    reasons: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ['semanticScore', 'reasons'],
};

export function normalizeWeights(customWeights = {}) {
  const merged = {
    imageSimilarity: Number(customWeights.imageSimilarity ?? DEFAULT_MATCH_WEIGHTS.imageSimilarity),
    descriptionSimilarity: Number(
      customWeights.descriptionSimilarity ?? DEFAULT_MATCH_WEIGHTS.descriptionSimilarity
    ),
    itemCharacteristics: Number(
      customWeights.itemCharacteristics ?? DEFAULT_MATCH_WEIGHTS.itemCharacteristics
    ),
    locationProximity: Number(
      customWeights.locationProximity ?? DEFAULT_MATCH_WEIGHTS.locationProximity
    ),
    timeCompatibility: Number(
      customWeights.timeCompatibility ?? DEFAULT_MATCH_WEIGHTS.timeCompatibility
    ),
  };

  const sum = Object.values(merged).reduce((acc, v) => acc + (Number.isFinite(v) && v > 0 ? v : 0), 0);
  if (sum <= 0) return { ...DEFAULT_MATCH_WEIGHTS };

  return Object.fromEntries(
    Object.entries(merged).map(([key, val]) => [key, (Number.isFinite(val) && val > 0 ? val : 0) / sum])
  );
}

export function tokenize(text = '') {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
}

export function jaccardSimilarity(tokensA, tokensB) {
  if (!tokensA.length || !tokensB.length) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

function haversineKm(coordA, coordB) {
  if (!coordA || !coordB) return null;
  const lat1 = Number(coordA.lat);
  const lng1 = Number(coordA.lng);
  const lat2 = Number(coordB.lat);
  const lng2 = Number(coordB.lng);
  if ([lat1, lng1, lat2, lng2].some((n) => Number.isNaN(n))) return null;

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function sameValue(a, b) {
  const left = String(a || '').trim().toLowerCase();
  const right = String(b || '').trim().toLowerCase();
  if (!left || !right || left === 'unknown' || right === 'unknown') return null;
  return left === right || left.includes(right) || right.includes(left);
}

function scoreImageCharacteristics(itemA, itemB) {
  const visA = itemA.visionAnalysis;
  const visB = itemB.visionAnalysis;

  if (visA && visB) {
    let score = 0;
    if (sameValue(visA.category, visB.category)) score += 0.3;
    if (sameValue(visA.itemType, visB.itemType)) score += 0.25;
    if (sameValue(visA.color, visB.color)) score += 0.15;
    if (sameValue(visA.brand, visB.brand)) score += 0.15;

    const kwA = tokenize([...(visA.visibleFeatures || []), ...(visA.matchingKeywords || []), visA.description].join(' '));
    const kwB = tokenize([...(visB.visibleFeatures || []), ...(visB.matchingKeywords || []), visB.description].join(' '));
    score += 0.15 * Math.min(1, jaccardSimilarity(kwA, kwB) * 2.2);
    return Math.min(1, score);
  }

  // When one side has visionAnalysis and the other has reporter text, cross-compare safely
  const activeVis = visA || visB;
  const other = visA ? itemB : itemA;
  if (activeVis) {
    let score = 0.2;
    if (sameValue(activeVis.category, other.category)) score += 0.3;
    if (sameValue(activeVis.color, other.color)) score += 0.2;
    if (sameValue(activeVis.brand, other.brand)) score += 0.15;
    const visTokens = tokenize([...(activeVis.visibleFeatures || []), activeVis.itemType, activeVis.description].join(' '));
    const otherTokens = tokenize(`${other.itemName} ${other.description} ${other.distinctiveFeatures}`);
    score += 0.15 * Math.min(1, jaccardSimilarity(visTokens, otherTokens) * 2.5);
    return Math.min(1, score);
  }

  // Fallback when neither report has an image
  let fallback = 0.25;
  if (sameValue(itemA.category, itemB.category)) fallback += 0.35;
  if (sameValue(itemA.color, itemB.color)) fallback += 0.25;
  if (sameValue(itemA.brand, itemB.brand)) fallback += 0.15;
  return Math.min(1, fallback);
}

function scoreDescriptionSimilarity(itemA, itemB) {
  const textA = tokenize(`${itemA.itemName} ${itemA.description} ${itemA.distinctiveFeatures || ''}`);
  const textB = tokenize(`${itemB.itemName} ${itemB.description} ${itemB.distinctiveFeatures || ''}`);
  const sim = jaccardSimilarity(textA, textB);
  return Math.min(1, sim * 2.2);
}

function scoreItemCharacteristics(itemA, itemB) {
  let score = 0;
  const catMatch = sameValue(itemA.category, itemB.category);
  if (catMatch) score += 0.45;
  else if (itemA.category === 'Other' || itemB.category === 'Other') score += 0.15;

  const colorMatch = sameValue(itemA.color, itemB.color);
  if (colorMatch) score += 0.25;

  const brandMatch = sameValue(itemA.brand, itemB.brand);
  if (brandMatch) score += 0.2;
  else if (brandMatch === null) score += 0.08;

  const featSim = jaccardSimilarity(
    tokenize(itemA.distinctiveFeatures || ''),
    tokenize(itemB.distinctiveFeatures || '')
  );
  score += 0.1 * Math.min(1, featSim * 2.5);

  return Math.min(1, score);
}

function scoreLocationProximity(itemA, itemB) {
  const countryMatch = sameValue(itemA.country, itemB.country);
  const cityMatch = sameValue(itemA.city, itemB.city);
  const distKm = haversineKm(
    itemA.blurredCoordinates || itemA.exactCoordinatesPrivate,
    itemB.blurredCoordinates || itemB.exactCoordinatesPrivate
  );

  let coordScore = null;
  if (distKm !== null) {
    if (distKm <= 2) coordScore = 1;
    else if (distKm <= 10) coordScore = 0.85;
    else if (distKm <= 25) coordScore = 0.65;
    else if (distKm <= 60) coordScore = 0.4;
    else if (distKm <= 150) coordScore = 0.2;
    else coordScore = 0.05;
  }

  let textScore = 0;
  if (countryMatch) textScore += 0.35;
  if (cityMatch) textScore += 0.45;
  const approxSim = jaccardSimilarity(
    tokenize(itemA.approximateLocation || ''),
    tokenize(itemB.approximateLocation || '')
  );
  textScore += 0.2 * Math.min(1, approxSim * 2);

  if (coordScore !== null) {
    return Number((0.6 * coordScore + 0.4 * Math.min(1, textScore)).toFixed(3));
  }
  return Math.min(1, textScore);
}

function scoreTimeCompatibility(lostItem, foundItem) {
  const lostTime = Date.parse(lostItem.lostAt || lostItem.eventDate || lostItem.createdAt);
  const foundTime = Date.parse(foundItem.foundAt || foundItem.eventDate || foundItem.createdAt);
  if (Number.isNaN(lostTime) || Number.isNaN(foundTime)) return 0.5;

  const diffHours = (foundTime - lostTime) / (1000 * 60 * 60);
  // Allow up to 24h earlier tolerance for approximate user-entered lost times
  if (diffHours < -72) return 0.1;
  if (diffHours < -24) return 0.35;
  if (diffHours <= 72) return 1.0;
  if (diffHours <= 24 * 14) return 0.85;
  if (diffHours <= 24 * 45) return 0.65;
  return 0.4;
}

function buildDeterministicReasons(lostItem, foundItem, breakdown) {
  const reasons = [];
  if (sameValue(lostItem.category, foundItem.category)) {
    reasons.push('Same item category');
  }
  if (sameValue(lostItem.color, foundItem.color)) {
    reasons.push('Similar colour and appearance');
  }
  if (sameValue(lostItem.brand, foundItem.brand)) {
    reasons.push('Matching brand');
  }
  if (breakdown.imageSimilarity >= 65) {
    reasons.push('Compatible visual characteristics');
  }
  if (breakdown.descriptionSimilarity >= 40) {
    reasons.push('Matching description keywords');
  }
  if (breakdown.locationProximity >= 65) {
    reasons.push('Reported in a nearby location');
  }
  if (breakdown.timeCompatibility >= 75) {
    reasons.push('Compatible reporting dates');
  }
  return reasons.length > 0 ? reasons : ['Partial category or keyword overlap'];
}

async function refineCandidateWithGemini(lostItem, foundItem, generateJson) {
  const payload = {
    lost: {
      itemName: lostItem.itemName,
      category: lostItem.category,
      description: lostItem.description,
      color: lostItem.color,
      brand: lostItem.brand,
      distinctiveFeatures: lostItem.distinctiveFeatures,
      visionSummary: lostItem.visionAnalysis?.description || null,
    },
    found: {
      itemName: foundItem.itemName,
      category: foundItem.category,
      description: foundItem.description,
      color: foundItem.color,
      brand: foundItem.brand,
      distinctiveFeatures: foundItem.distinctiveFeatures,
      visionSummary: foundItem.visionAnalysis?.description || null,
    },
  };

  const result = await generateJson({
    systemInstruction:
      'Compare a lost item and a found item for similarity only. Never claim proof of ownership. Return semanticScore (0-100) and up to 5 concise factual reasons.',
    responseSchema: GEMINI_MATCH_SCHEMA,
    contents: [JSON.stringify(payload)],
    temperature: 0.2,
  });

  if (!result.configured || !result.data) return null;
  const rawScore = Number(result.data.semanticScore);
  return {
    semanticScore: Number.isNaN(rawScore) ? null : Math.max(0, Math.min(100, rawScore)),
    reasons: Array.isArray(result.data.reasons)
      ? result.data.reasons.map((r) => String(r).trim()).filter(Boolean).slice(0, 5)
      : [],
  };
}

/**
 * Evaluates and ranks candidate matches for a target lost or found report.
 */
export async function findPotentialMatches(
  {
    targetItem,
    candidates = [],
    weights = DEFAULT_MATCH_WEIGHTS,
    minScore = 35,
    maxResults = 10,
    allowSelfMatch = false,
  } = {},
  { generateJson = generateGeminiJson, checkGemini = getGeminiStatus } = {}
) {
  if (!targetItem || !targetItem.id) {
    return {
      agent: 'MatchingAgent',
      status: 'skipped_no_target',
      message: 'No target report provided for matching.',
      weights: normalizeWeights(weights),
      matches: [],
    };
  }

  if (EXCLUDED_STATUSES.has(targetItem.status)) {
    return {
      agent: 'MatchingAgent',
      status: 'skipped_inactive_target',
      message: `Target report status "${targetItem.status}" is excluded from matching.`,
      weights: normalizeWeights(weights),
      matches: [],
    };
  }

  const normalizedWeights = normalizeWeights(weights);
  const seenPairs = new Set();
  const scoredCandidates = [];

  for (const candidate of candidates) {
    if (!candidate || !candidate.id || candidate.id === targetItem.id) continue;
    if (EXCLUDED_STATUSES.has(candidate.status)) continue;
    if (!allowSelfMatch && targetItem.userId && candidate.userId === targetItem.userId) continue;

    const lostItem = targetItem.reportType === 'lost' ? targetItem : candidate;
    const foundItem = targetItem.reportType === 'found' ? targetItem : candidate;
    if (lostItem.id === foundItem.id) continue;

    const pairKey = `${lostItem.id}__${foundItem.id}`;
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);

    const imgScore = scoreImageCharacteristics(lostItem, foundItem);
    const descScore = scoreDescriptionSimilarity(lostItem, foundItem);
    const charScore = scoreItemCharacteristics(lostItem, foundItem);
    const locScore = scoreLocationProximity(lostItem, foundItem);
    const timeScore = scoreTimeCompatibility(lostItem, foundItem);

    const weighted01 =
      imgScore * normalizedWeights.imageSimilarity +
      descScore * normalizedWeights.descriptionSimilarity +
      charScore * normalizedWeights.itemCharacteristics +
      locScore * normalizedWeights.locationProximity +
      timeScore * normalizedWeights.timeCompatibility;

    const matchScore = Math.round(weighted01 * 100);
    const scoreBreakdown = {
      imageSimilarity: Math.round(imgScore * 100),
      descriptionSimilarity: Math.round(descScore * 100),
      itemCharacteristics: Math.round(charScore * 100),
      locationProximity: Math.round(locScore * 100),
      timeCompatibility: Math.round(timeScore * 100),
    };

    if (matchScore >= minScore) {
      scoredCandidates.push({
        id: pairKey,
        lostItemId: lostItem.id,
        foundItemId: foundItem.id,
        lostUserId: lostItem.userId || null,
        foundUserId: foundItem.userId || null,
        category: lostItem.category || foundItem.category || 'Other',
        matchScore,
        scoreBreakdown,
        reasons: buildDeterministicReasons(lostItem, foundItem, scoreBreakdown),
        status: 'potential_match',
        aiEnhanced: false,
        disclaimer:
          'AI-generated matches are candidate-ranking suggestions only and never prove ownership.',
        _lostItem: lostItem,
        _foundItem: foundItem,
      });
    }
  }

  scoredCandidates.sort((a, b) => b.matchScore - a.matchScore);
  const topCandidates = scoredCandidates.slice(0, maxResults);

  // Optionally enrich top 3 candidates using Gemini semantic analysis when configured
  const geminiConfigured = checkGemini().configured || generateJson !== generateGeminiJson;
  if (geminiConfigured && topCandidates.length > 0) {
    for (const candidate of topCandidates.slice(0, 3)) {
      try {
        const refined = await refineCandidateWithGemini(
          candidate._lostItem,
          candidate._foundItem,
          generateJson
        );
        if (refined && refined.semanticScore !== null) {
          candidate.matchScore = Math.round(0.7 * candidate.matchScore + 0.3 * refined.semanticScore);
          if (refined.reasons.length > 0) {
            candidate.reasons = Array.from(new Set([...refined.reasons, ...candidate.reasons])).slice(0, 6);
          }
          candidate.aiEnhanced = true;
        }
      } catch {
        // Keep deterministic score if Gemini fails or hits quota
      }
    }
    topCandidates.sort((a, b) => b.matchScore - a.matchScore);
  }

  const sanitizedMatches = topCandidates.map(({ _lostItem, _foundItem, ...rest }) => rest);

  return {
    agent: 'MatchingAgent',
    status: 'completed',
    message: `Evaluated ${candidates.length} candidate(s); identified ${sanitizedMatches.length} potential match(es).`,
    weights: normalizedWeights,
    candidateCount: candidates.length,
    matches: sanitizedMatches,
  };
}
