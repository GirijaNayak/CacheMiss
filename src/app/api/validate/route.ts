import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { getPromptById } from "@/lib/daily";
import { validateLocally, type ValidationResult } from "@/lib/validator";
import { getSupabaseServerClient } from "@/lib/supabase";
import { getTierMeta } from "@/lib/scoring";

interface ValidateRequestBody {
  promptId?: string;
  rawInput?: string;
}

interface GeminiJudgeResponse {
  is_valid: boolean;
  canonical_name: string;
  explanation: string;
  rejection_reason: string;
}

async function logSubmissionToSupabase(params: {
  promptId: string;
  rawInput: string;
  result: ValidationResult;
}) {
  const client = getSupabaseServerClient();
  if (!client) return;

  try {
    await client.from("submissions").insert({
      prompt_id: params.promptId,
      raw_input: params.rawInput,
      canonical: params.result.canonical,
      tier: params.result.tier ?? "miss",
      points: params.result.points,
      track: "all",
    });
  } catch {
    // Never fail validation response if logging fails
  }
}

async function savePendingAnswerToSupabase(params: {
  promptId: string;
  rawInput: string;
  canonicalName: string;
  explanation: string;
}) {
  const client = getSupabaseServerClient();
  if (!client) return;

  try {
    await client.from("pending_answers").insert({
      prompt_id: params.promptId,
      raw_input: params.rawInput,
      canonical_name: params.canonicalName,
      explanation: params.explanation,
      status: "pending",
    });
  } catch {
    // Non-blocking fallback
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ValidateRequestBody;
    const promptId = body.promptId?.trim();
    const rawInput = body.rawInput?.trim() ?? "";

    if (!promptId) {
      return NextResponse.json(
        { error: "promptId is required" },
        { status: 400 }
      );
    }

    const prompt = getPromptById(promptId);
    if (!prompt) {
      return NextResponse.json(
        { error: `Unknown promptId: ${promptId}` },
        { status: 404 }
      );
    }

    // Layer 1 & Layer 2 local validation
    const localResult = validateLocally(prompt, rawInput);
    if (localResult.isValid || !rawInput) {
      if (localResult.isValid) {
        void logSubmissionToSupabase({
          promptId,
          rawInput,
          result: localResult,
        });
      }
      return NextResponse.json(localResult);
    }

    // Layer 3: Gemini 2.5 Flash fallback judge
    const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiApiKey) {
      const skippedResult: ValidationResult = {
        ...localResult,
        llmSkipped: true,
        rejectionReason: `"${rawInput}" wasn't in our curated list (AI fallback skipped — GEMINI_API_KEY not set).`,
      };
      return NextResponse.json(skippedResult);
    }

    try {
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });
      const isGeneralTrack = prompt.track === "general";
      const judgePrompt = [
        isGeneralTrack
          ? "You are a strict beginner-friendly computer science and everyday tech trivia judge for the game CacheMiss."
          : "You are a strict software engineering trivia judge for the game CacheMiss.",
        `Prompt: "${prompt.question}"`,
        prompt.hint ? `Constraint/Hint: "${prompt.hint}"` : "",
        `Player's answer: "${rawInput}"`,
        "",
        isGeneralTrack
          ? "Determine if the player's answer is strictly, factually valid for this beginner-friendly computer science or everyday tech prompt and satisfies every constraint."
          : "Determine if the player's answer is strictly, factually valid for this software engineering prompt and satisfies all constraints.",
        isGeneralTrack
          ? "Reject jokes, non-tech answers, or vague super-categories (e.g. 'file', 'browser', 'virus', 'hardware')."
          : "Reject jokes, vague categories (e.g. 'algorithm' or 'database'), wrong eras/categories (e.g. Java for pre-1995, 200 OK for 4xx).",
        "Return strict JSON matching:",
        '{ "is_valid": boolean, "canonical_name": string, "explanation": string, "rejection_reason": string }',
        "- If valid, canonical_name should be the clean standard technical name, explanation should be 1 crisp technical sentence, and rejection_reason should be empty string.",
        "- If invalid, canonical_name and explanation should be empty strings, and rejection_reason should be 1 concise specific sentence explaining why.",
      ]
        .filter(Boolean)
        .join("\n");

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: judgePrompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.1,
        },
      });

      const text = response.text?.trim();
      if (!text) {
        return NextResponse.json({
          ...localResult,
          llmSkipped: true,
          rejectionReason: `"${rawInput}" could not be verified. Try another answer.`,
        } satisfies ValidationResult);
      }

      const parsed = JSON.parse(text) as GeminiJudgeResponse;
      if (parsed.is_valid) {
        const rootMeta = getTierMeta("root_cause");
        const canonicalName = parsed.canonical_name?.trim() || rawInput;
        const explanation =
          parsed.explanation?.trim() ||
          "Verified as a rare valid engineering answer by CacheMiss AI Judge.";

        await savePendingAnswerToSupabase({
          promptId,
          rawInput,
          canonicalName,
          explanation,
        });

        const result: ValidationResult = {
          isValid: true,
          layer: 3,
          canonical: canonicalName,
          tier: "root_cause",
          points: rootMeta.points,
          explanation,
          rejectionReason: null,
          llmSkipped: false,
        };

        void logSubmissionToSupabase({ promptId, rawInput, result });
        return NextResponse.json(result);
      }

      const rejected: ValidationResult = {
        isValid: false,
        layer: 3,
        canonical: null,
        tier: null,
        points: 0,
        explanation: null,
        rejectionReason:
          parsed.rejection_reason?.trim() ||
          `"${rawInput}" is not a valid answer for this prompt.`,
        llmSkipped: false,
      };
      return NextResponse.json(rejected);
    } catch {
      return NextResponse.json({
        ...localResult,
        llmSkipped: true,
        rejectionReason: `"${rawInput}" not recognized locally (AI judge temporarily unavailable).`,
      } satisfies ValidationResult);
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload" },
      { status: 400 }
    );
  }
}
