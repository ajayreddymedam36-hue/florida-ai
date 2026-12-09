import { generateGeminiJson, getGeminiStatus, Type } from '../config/gemini.js';
import { jaccardSimilarity, tokenize } from './matchingAgent.js';

/**
 * AGENT 3: VERIFICATION AGENT
 * Generates private ownership verification questions and evaluates claimant answers
 * using strict backend deterministic verification + optional Gemini assessment.
 *
 * Security invariants:
 * - Never reveals hidden verification answers or private secrets to claimants.
 * - Never approves ownership solely because Gemini returned a high score.
 * - Escalates uncertain, conflicting, or multi-claimant cases to admin review.
 */

const QUESTIONS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          prompt: { type: Type.STRING },
        },
        required: ['id', 'prompt'],
      },
    },
  },
  required: ['questions'],
};

const EVALUATION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    semanticScore: { type: Type.NUMBER },
    conflictingDetails: { type: Type.BOOLEAN },
    summary: { type: Type.STRING },
  },
  required: ['semanticScore', 'conflictingDetails', 'summary'],
};

function buildFallbackQuestions(foundItem = {}) {
  const category = (foundItem.category || '').toLowerCase();
  const questions = [
    {
      id: 'q1',
      prompt: 'Describe one distinctive mark, scratch, sticker, or personal detail on the item that is not obvious from a quick glance.',
    },
    {
      id: 'q2',
      prompt: 'What is a specific detail hidden inside or behind the item (for example, contents, engraving, card name, or lock-screen/wallpaper)?',
    },
    {
      id: 'q3',
      prompt: 'Approximately where and around what time do you believe you lost this item?',
    },
  ];

  if (category.includes('phone') || category.includes('laptop') || category.includes('electronics')) {
    questions[1].prompt =
      'Describe the case design, lock-screen wallpaper, or any sticker/engraving on the device.';
  } else if (category.includes('wallet') || category.includes('bag')) {
    questions[1].prompt =
      'Name two specific contents, cards, or inner pocket items kept inside.';
  }

  return questions;
}

/**
 * Prevents accidentally leaking the finder's hidden verification secret inside a generated question.
 */
function stripLeakedSecrets(questionPrompt, secretText) {
  if (!secretText || secretText.trim().length < 4) return questionPrompt;
  const secretTokens = tokenize(secretText).filter((t) => t.length >= 4);
  const promptLower = questionPrompt.toLowerCase();
  const leaked = secretTokens.some((token) => promptLower.includes(token));
  if (leaked) {
    return 'Please describe any unique, non-public identifying detail or hidden mark on the item.';
  }
  return questionPrompt;
}

export async function generateVerificationQuestions(
  { foundItem, lostItem, matchId } = {},
  { generateJson = generateGeminiJson, checkGemini = getGeminiStatus } = {}
) {
  const fallbackQuestions = buildFallbackQuestions(foundItem);
  const geminiConfigured = checkGemini().configured || generateJson !== generateGeminiJson;

  if (!geminiConfigured || !foundItem) {
    return {
      agent: 'VerificationAgent',
      status: 'completed',
      source: 'deterministic',
      matchId: matchId || null,
      questions: fallbackQuestions,
    };
  }

  try {
    const promptContext = {
      category: foundItem.category,
      itemName: foundItem.itemName,
      hasHiddenNote: Boolean(foundItem.privateVerificationNote),
      hiddenTopicHint: foundItem.privateVerificationNote
        ? 'The finder recorded a private detail. Ask an open-ended question that lets the real owner prove they know it WITHOUT hinting at or revealing the detail.'
        : 'Ask open-ended ownership questions about unique markings, contents, or context.',
      publicDescription: foundItem.description,
      lostItemHint: lostItem?.itemName || null,
    };

    const result = await generateJson({
      systemInstruction:
        'You are Findora AI Verification Agent. Generate 3 concise, private ownership verification questions (ids q1, q2, q3). NEVER reveal, hint at, or leak any hidden answer, brand secret, or private note.',
      responseSchema: QUESTIONS_SCHEMA,
      contents: [JSON.stringify(promptContext)],
      temperature: 0.25,
    });

    if (result.configured && Array.isArray(result.data?.questions) && result.data.questions.length > 0) {
      const sanitized = result.data.questions.slice(0, 4).map((q, index) => ({
        id: String(q.id || `q${index + 1}`),
        prompt: stripLeakedSecrets(
          String(q.prompt || fallbackQuestions[index]?.prompt || '').trim(),
          foundItem.privateVerificationNote
        ),
      }));

      return {
        agent: 'VerificationAgent',
        status: 'completed',
        source: 'gemini_protected',
        matchId: matchId || null,
        questions: sanitized,
      };
    }
  } catch {
    // Fall back safely to deterministic questions
  }

  return {
    agent: 'VerificationAgent',
    status: 'completed',
    source: 'deterministic_fallback',
    matchId: matchId || null,
    questions: fallbackQuestions,
  };
}

function computeDeterministicVerification(foundItem = {}, answers = []) {
  const combinedAnswers = answers.map((a) => String(a?.answer || '')).join(' ');
  const answerTokens = tokenize(combinedAnswers);

  const secretText = foundItem.privateVerificationNote || '';
  const hasRecordedSecret = secretText.trim().length > 0;
  let secretMatchScore = 0;

  if (hasRecordedSecret && answerTokens.length > 0) {
    const secretTokens = tokenize(secretText);
    const overlap = jaccardSimilarity(secretTokens, answerTokens);
    const exactPhraseHit = combinedAnswers.toLowerCase().includes(secretText.trim().toLowerCase());
    secretMatchScore = exactPhraseHit ? 100 : Math.round(Math.min(1, overlap * 2.8) * 100);
  }

  const traitText = [
    foundItem.distinctiveFeatures,
    foundItem.brand !== 'Unknown' ? foundItem.brand : '',
    foundItem.approximateLocation,
    ...(foundItem.visionAnalysis?.visibleText || []),
  ]
    .filter(Boolean)
    .join(' ');
  const traitTokens = tokenize(traitText);
  const traitMatchScore =
    traitTokens.length > 0 && answerTokens.length > 0
      ? Math.round(Math.min(1, jaccardSimilarity(traitTokens, answerTokens) * 2.5) * 100)
      : 0;

  const deterministicScore = hasRecordedSecret
    ? Math.round(0.7 * secretMatchScore + 0.3 * traitMatchScore)
    : traitMatchScore;

  return {
    hasRecordedSecret,
    secretMatchScore,
    traitMatchScore,
    deterministicScore,
    hasSubstantiveAnswers: answerTokens.length >= 3,
  };
}

/**
 * Evaluates claimant answers against the finder's hidden/recorded details.
 * Enforces strict backend guardrails so AI alone can never auto-approve ownership.
 */
export async function evaluateVerificationAnswers(
  { claimId, foundItem, questions = [], answers = [], hasCompetingClaims = false } = {},
  { generateJson = generateGeminiJson, checkGemini = getGeminiStatus } = {}
) {
  if (!Array.isArray(answers) || answers.length === 0) {
    return {
      agent: 'VerificationAgent',
      status: 'validation_error',
      claimId: claimId || null,
      decision: 'rejected',
      needsAdminReview: false,
      summary: 'No verification answers were submitted.',
    };
  }

  const det = computeDeterministicVerification(foundItem, answers);
  let aiScore = null;
  let conflictingDetails = false;
  let aiSummary = '';

  const geminiConfigured = checkGemini().configured || generateJson !== generateGeminiJson;
  if (geminiConfigured && foundItem) {
    try {
      const evalInput = {
        finderRecordedFacts: {
          itemName: foundItem.itemName,
          category: foundItem.category,
          brand: foundItem.brand,
          color: foundItem.color,
          distinctiveFeatures: foundItem.distinctiveFeatures,
          privateVerificationNote: foundItem.privateVerificationNote || null,
          approximateLocation: foundItem.approximateLocation,
        },
        questionsAndAnswers: questions.map((q) => ({
          question: q.prompt,
          claimantAnswer: answers.find((a) => a.questionId === q.id)?.answer || '',
        })),
      };

      const result = await generateJson({
        systemInstruction:
          'Compare the claimant answers strictly against the finder recorded facts. Return semanticScore (0-100), conflictingDetails (boolean), and a brief neutral summary. Do not invent facts.',
        responseSchema: EVALUATION_SCHEMA,
        contents: [JSON.stringify(evalInput)],
        temperature: 0.1,
      });

      if (result.configured && result.data) {
        const parsedScore = Number(result.data.semanticScore);
        if (!Number.isNaN(parsedScore)) {
          aiScore = Math.max(0, Math.min(100, Math.round(parsedScore)));
        }
        conflictingDetails = Boolean(result.data.conflictingDetails);
        aiSummary = String(result.data.summary || '').trim();
      }
    } catch {
      // Proceed with deterministic backend checks if Gemini fails
    }
  }

  const finalScore =
    aiScore !== null ? Math.round(0.55 * det.deterministicScore + 0.45 * aiScore) : det.deterministicScore;

  // Strict backend decision guardrails
  let decision = 'rejected';
  let aiOnlyApprovalBlocked = false;
  let reason = '';

  if (!det.hasSubstantiveAnswers) {
    decision = 'rejected';
    reason = 'Submitted verification answers did not provide enough specific details.';
  } else if (hasCompetingClaims) {
    decision = 'requires_admin_review';
    reason = 'Multiple claims exist for this found item; escalated for manual admin review.';
  } else if (conflictingDetails) {
    decision = 'requires_admin_review';
    reason = 'Verification answers contain details that conflict with the recorded report.';
  } else if (!det.hasRecordedSecret) {
    // Never auto-approve when no private verification secret exists (even if AI gives high score!)
    if (finalScore >= 40) {
      decision = 'requires_admin_review';
      if (aiScore !== null && aiScore >= 75) {
        aiOnlyApprovalBlocked = true;
      }
      reason =
        'No private verification secret was recorded by the finder; manual admin/finder review is required.';
    } else {
      decision = 'rejected';
      reason = 'Answers did not sufficiently match the item details.';
    }
  } else if (det.secretMatchScore >= 60 && finalScore >= 75) {
    decision = 'approved';
    reason = 'Claimant matched the finder’s private verification detail and item characteristics.';
  } else if (aiScore !== null && aiScore >= 75 && det.secretMatchScore < 60) {
    // Guardrail: block auto-approval if AI scored high without deterministic secret match!
    decision = 'requires_admin_review';
    aiOnlyApprovalBlocked = true;
    reason =
      'AI semantic score was high, but deterministic private-secret check was inconclusive; escalated for admin review.';
  } else if (finalScore >= 40) {
    decision = 'requires_admin_review';
    reason = 'Verification answers are partially consistent and require manual admin review.';
  } else {
    decision = 'rejected';
    reason = 'Verification answers did not match the recorded ownership details.';
  }

  return {
    agent: 'VerificationAgent',
    status: 'completed',
    claimId: claimId || null,
    decision,
    needsAdminReview: decision === 'requires_admin_review',
    aiOnlyApprovalBlocked,
    finalScore,
    deterministicScore: det.deterministicScore,
    secretMatchScore: det.secretMatchScore,
    aiScore,
    conflictingDetails,
    hasCompetingClaims,
    summary: aiSummary ? `${reason} (${aiSummary})` : reason,
    evaluatedAt: new Date().toISOString(),
  };
}
