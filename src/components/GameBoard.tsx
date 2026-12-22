"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CornerDownLeft, Loader2, SkipForward, Timer } from "lucide-react";
import type { TriviaPrompt } from "@/data/prompts";
import { QUESTION_TIME_SECONDS, type RoundRecord } from "@/lib/daily";
import { normalizeAnswer, type ValidationResult } from "@/lib/validator";

interface GameBoardProps {
  prompt: TriviaPrompt;
  roundIndex: number;
  totalRounds: number;
  totalScore: number;
  onRoundComplete: (record: RoundRecord) => void;
}

export function GameBoard({
  prompt,
  roundIndex,
  totalRounds,
  totalScore,
  onRoundComplete,
}: GameBoardProps) {
  const [input, setInput] = useState("");
  const [timeLeftMs, setTimeLeftMs] = useState(QUESTION_TIME_SECONDS * 1000);
  const [isValidating, setIsValidating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [attemptsCount, setAttemptsCount] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const hasCompletedRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastTickRef = useRef<number>(Date.now());
  const mountedAtRef = useRef<number>(Date.now());
  const attemptedGuessesRef = useRef<Set<string>>(new Set());

  // Reset state whenever prompt / roundIndex changes
  useEffect(() => {
    hasCompletedRef.current = false;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    mountedAtRef.current = Date.now();
    attemptedGuessesRef.current = new Set();
    setInput("");
    setTimeLeftMs(QUESTION_TIME_SECONDS * 1000);
    setIsValidating(false);
    setFeedback(null);
    setAttemptsCount(0);
    lastTickRef.current = Date.now();
    // Auto-focus input immediately after transition settles
    const focusId = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => {
      window.clearTimeout(focusId);
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, [prompt.id, roundIndex]);

  const finishAsMiss = useCallback(
    (reason: "skipped" | "timeout") => {
      if (hasCompletedRef.current) return;
      hasCompletedRef.current = true;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      onRoundComplete({
        promptId: prompt.id,
        topic: prompt.topic,
        question: prompt.question,
        track: prompt.track,
        rawInput: "",
        canonical: null,
        tier: "miss",
        points: 0,
        explanation:
          reason === "skipped"
            ? "Skipped via Escape — recorded as Syntax Error (0 pts)."
            : "25-second timer expired before a valid answer was locked.",
        skipped: reason === "skipped",
        timedOut: reason === "timeout",
        layer: "none",
      });
    },
    [onRoundComplete, prompt]
  );

  // Smooth countdown timer (paused only while an async API call is in flight)
  useEffect(() => {
    lastTickRef.current = Date.now();
    const interval = window.setInterval(() => {
      if (hasCompletedRef.current) return;
      const now = Date.now();
      const delta = now - lastTickRef.current;
      lastTickRef.current = now;

      if (isValidating) return;

      setTimeLeftMs((prev) => {
        const next = Math.max(0, prev - delta);
        if (next === 0 && !hasCompletedRef.current) {
          window.setTimeout(() => finishAsMiss("timeout"), 0);
        }
        return next;
      });
    }, 50);

    return () => window.clearInterval(interval);
  }, [finishAsMiss, isValidating, roundIndex]);

  // Global Escape key listener to skip round
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !hasCompletedRef.current && !isValidating) {
        e.preventDefault();
        finishAsMiss("skipped");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [finishAsMiss, isValidating]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasCompletedRef.current || isValidating) return;

    const trimmed = input.trim();
    if (!trimmed) {
      if (Date.now() - mountedAtRef.current < 180) {
        return;
      }
      setShakeKey((k) => k + 1);
      setFeedback("Type an answer or press Esc to skip.");
      inputRef.current?.focus();
      return;
    }

    const normalizedGuess = normalizeAnswer(trimmed);
    if (normalizedGuess && attemptedGuessesRef.current.has(normalizedGuess)) {
      setShakeKey((k) => k + 1);
      setFeedback(`You already tried "${trimmed}" — try a different answer.`);
      setInput("");
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 10);
      return;
    }

    setIsValidating(true);
    setFeedback(null);
    setAttemptsCount((c) => c + 1);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const res = await fetch("/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          promptId: prompt.id,
          rawInput: trimmed,
        }),
      });

      const data = (await res.json()) as ValidationResult;

      if (hasCompletedRef.current || controller.signal.aborted) return;

      if (data.isValid && data.tier && data.canonical) {
        hasCompletedRef.current = true;
        onRoundComplete({
          promptId: prompt.id,
          topic: prompt.topic,
          question: prompt.question,
          track: prompt.track,
          rawInput: trimmed,
          canonical: data.canonical,
          tier: data.tier,
          points: data.points,
          explanation: data.explanation,
          layer: data.layer,
        });
      } else {
        if (normalizedGuess) {
          attemptedGuessesRef.current.add(normalizedGuess);
        }
        setShakeKey((k) => k + 1);
        setFeedback(
          data.rejectionReason ||
            `"${trimmed}" isn't recognized for this prompt — try a different term.`
        );
        setInput("");
        window.setTimeout(() => {
          inputRef.current?.focus();
        }, 10);
      }
    } catch (err) {
      if (
        hasCompletedRef.current ||
        (err instanceof DOMException && err.name === "AbortError")
      ) {
        return;
      }
      setShakeKey((k) => k + 1);
      setFeedback("Could not verify that guess right now — try submitting again.");
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsValidating(false);
    }
  };

  const secondsFloat = timeLeftMs / 1000;
  const percent = (timeLeftMs / (QUESTION_TIME_SECONDS * 1000)) * 100;
  const barColor =
    secondsFloat < 5
      ? "#F85149"
      : secondsFloat < 10
      ? "#D29922"
      : "#3FB950";

  return (
    <div className="rounded-xl border border-[#30363D] bg-[#161B22] p-5 shadow-xl sm:p-6">
      {/* Top Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="rounded-md border border-[#30363D] bg-[#0D1117] px-2.5 py-1 font-mono text-xs font-semibold text-[#E6EDF3]">
            Frame {roundIndex + 1}/{totalRounds}
          </span>
          <span
            className="rounded-md px-2 py-1 font-mono text-[11px] font-medium uppercase"
            style={{
              color:
                prompt.track === "web"
                  ? "#58A6FF"
                  : prompt.track === "systems"
                  ? "#A371F7"
                  : "#3FB950",
              backgroundColor:
                prompt.track === "web"
                  ? "rgba(88, 166, 255, 0.1)"
                  : prompt.track === "systems"
                  ? "rgba(163, 113, 247, 0.1)"
                  : "rgba(63, 185, 80, 0.1)",
            }}
          >
            {prompt.track}
          </span>
        </div>

        <div className="flex items-center gap-4 font-mono text-xs">
          <span className="text-[#8B949E]">
            SCORE:{" "}
            <strong className="text-[#E6EDF3]">{totalScore}</strong>
          </span>
          <span
            className="inline-flex items-center gap-1.5 font-bold tabular-nums"
            style={{ color: barColor }}
          >
            <Timer className="h-3.5 w-3.5" />
            {secondsFloat.toFixed(1)}s
          </span>
        </div>
      </div>

      {/* Smooth Progress Bar */}
      <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[#0D1117]">
        <div
          className="h-full transition-[background-color] duration-200"
          style={{
            width: `${percent}%`,
            backgroundColor: barColor,
          }}
        />
      </div>

      {/* Prompt Card */}
      <div className="mt-6">
        <p className="font-mono text-xs uppercase tracking-wider text-[#8B949E]">
          {/* Topic hint label */}
          &gt;_ prompt.eval({prompt.id})
        </p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#E6EDF3] sm:text-3xl">
          {prompt.question}
        </h2>
        {prompt.hint && (
          <p className="mt-2 font-mono text-xs text-[#8B949E]">
            Constraint: {prompt.hint}
          </p>
        )}
      </div>

      {/* Answer Input Form */}
      <form onSubmit={handleSubmit} className="mt-6">
        <div
          key={shakeKey}
          className={`flex items-center gap-2 rounded-lg border bg-[#0D1117] px-3.5 py-2.5 transition-colors focus-within:border-[#58A6FF] ${
            shakeKey > 0 ? "animate-shake border-[#F85149]" : "border-[#30363D]"
          }`}
        >
          <span className="select-none font-mono text-sm font-bold text-[#F0883E]">
            $
          </span>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (feedback) setFeedback(null);
            }}
            placeholder="Type the rarest valid answer you know..."
            disabled={isValidating}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label="Your answer"
            className="w-full bg-transparent font-mono text-base text-[#E6EDF3] placeholder-[#8B949E]/60 focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isValidating}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md bg-[#E6EDF3] px-3 py-1.5 font-mono text-xs font-semibold text-[#0D1117] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isValidating ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Checking...</span>
              </>
            ) : (
              <>
                <span>Submit</span>
                <CornerDownLeft className="h-3 w-3" />
              </>
            )}
          </button>
        </div>

        {/* Inline feedback toast (does NOT end turn) */}
        <div className="mt-3 min-h-[36px]">
          {feedback ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-[#F85149]/35 bg-[#F85149]/10 px-3 py-1.5 font-mono text-xs text-[#FF7B72]"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#F85149]" />
              <span>{feedback}</span>
            </div>
          ) : (
            <div className="flex items-center justify-between font-mono text-xs text-[#8B949E]">
              <span>
                {attemptsCount > 0
                  ? `Attempts this frame: ${attemptsCount} — keep guessing!`
                  : "Unlimited attempts until timer hits 0.0s."}
              </span>
              <button
                type="button"
                onClick={() => finishAsMiss("skipped")}
                disabled={isValidating}
                className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[#8B949E] transition-colors hover:bg-[#21262D] hover:text-[#E6EDF3]"
              >
                <SkipForward className="h-3 w-3" />
                <span>Skip (Esc)</span>
              </button>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
