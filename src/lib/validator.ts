import { distance } from "fastest-levenshtein";
import type { PromptAnswer, TriviaPrompt } from "@/data/prompts";
import { getTierMeta, type ValidTierKey } from "@/lib/scoring";

export interface ValidationResult {
  isValid: boolean;
  layer: 1 | 2 | 3 | "none";
  canonical: string | null;
  tier: ValidTierKey | null;
  points: number;
  explanation: string | null;
  rejectionReason: string | null;
  llmSkipped?: boolean;
  matchedViaFuzzy?: boolean;
}

/**
 * Normalizes user input and stored answer strings:
 * lowercase, trim, collapse internal whitespace, strip leading/trailing
 * wrapper punctuation (including leading dots like ".pdf" -> "pdf")
 * while preserving meaningful symbols like +, #, /, --.
 */
export function normalizeAnswer(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^[\s.,;:'"?()[\]{}]+|[\s.,;:'"?()[\]{}!]+$/g, "")
    .trim();
}

function stripHyphens(value: string): string {
  return value.replace(/-/g, "");
}

function isPurelyNumeric(value: string): boolean {
  return /^\d+$/.test(value);
}

function buildSuccess(
  answer: PromptAnswer,
  layer: 1 | 2,
  matchedViaFuzzy = false
): ValidationResult {
  const tierMeta = getTierMeta(answer.tier);
  return {
    isValid: true,
    layer,
    canonical: answer.canonical,
    tier: answer.tier,
    points: tierMeta.points,
    explanation: answer.explanation,
    rejectionReason: null,
    matchedViaFuzzy,
  };
}

/**
 * Layer 1 (<10ms): Exact match against canonical answer and aliases.
 */
export function matchLayer1(
  prompt: TriviaPrompt,
  normalizedInput: string
): ValidationResult | null {
  if (!normalizedInput) return null;

  const normalizedNoHyphen = stripHyphens(normalizedInput);

  for (const answer of prompt.answers) {
    const canonicalNorm = normalizeAnswer(answer.canonical);
    if (
      canonicalNorm === normalizedInput ||
      stripHyphens(canonicalNorm) === normalizedNoHyphen
    ) {
      return buildSuccess(answer, 1, false);
    }
    for (const alias of answer.aliases) {
      const aliasNorm = normalizeAnswer(alias);
      if (
        aliasNorm === normalizedInput ||
        stripHyphens(aliasNorm) === normalizedNoHyphen
      ) {
        return buildSuccess(answer, 1, false);
      }
    }
  }
  return null;
}

/**
 * Layer 2 (<20ms): Fuzzy typo match using fastest-levenshtein.
 * Accepts distance <= 1 for inputs >= 4 chars, or <= 2 for inputs >= 8 chars.
 */
export function matchLayer2Fuzzy(
  prompt: TriviaPrompt,
  normalizedInput: string
): ValidationResult | null {
  if (normalizedInput.length < 4 || isPurelyNumeric(normalizedInput)) {
    return null;
  }

  const maxDist = normalizedInput.length >= 8 ? 2 : 1;
  let bestMatch: { answer: PromptAnswer; dist: number } | null = null;

  for (const answer of prompt.answers) {
    const candidates = [answer.canonical, ...answer.aliases];
    for (const rawCandidate of candidates) {
      const candidate = normalizeAnswer(rawCandidate);
      if (candidate.length < 4 || isPurelyNumeric(candidate)) {
        continue;
      }
      if (Math.abs(candidate.length - normalizedInput.length) > maxDist) {
        continue;
      }
      const d = distance(normalizedInput, candidate);
      if (d <= maxDist) {
        if (!bestMatch || d < bestMatch.dist) {
          bestMatch = { answer, dist: d };
        }
      }
    }
  }

  if (bestMatch) {
    return buildSuccess(bestMatch.answer, 2, true);
  }
  return null;
}

/**
 * Runs Layer 1 and Layer 2 local validation synchronously.
 */
export function validateLocally(
  prompt: TriviaPrompt,
  rawInput: string
): ValidationResult {
  const normalized = normalizeAnswer(rawInput);
  if (!normalized) {
    return {
      isValid: false,
      layer: "none",
      canonical: null,
      tier: null,
      points: 0,
      explanation: null,
      rejectionReason: "Enter an answer before submitting.",
    };
  }

  const layer1 = matchLayer1(prompt, normalized);
  if (layer1) return layer1;

  const layer2 = matchLayer2Fuzzy(prompt, normalized);
  if (layer2) return layer2;

  return {
    isValid: false,
    layer: "none",
    canonical: null,
    tier: null,
    points: 0,
    explanation: null,
    rejectionReason: `"${rawInput.trim()}" is not recognized for this trace.`,
  };
}
