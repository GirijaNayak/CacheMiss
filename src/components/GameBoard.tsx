"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import type { TriviaPrompt } from "@/data/prompts";
import { QUESTION_TIME_SECONDS, type RoundRecord } from "@/lib/daily";
import { playErrorBuzz, playKeyTick } from "@/lib/sound";
import { normalizeAnswer, type ValidationResult } from "@/lib/validator";

interface GameBoardProps {
  prompt: TriviaPrompt;
  roundIndex: number;
  totalRounds: number;
  onRoundComplete: (record: RoundRecord) => void;
  onTimeUpdate?: (secondsLeft: number) => void;
  onTypingPulse?: () => void;
  onErrorPulse?: () => void;
}

const TRACK_BADGE_COLORS: Record<TriviaPrompt["track"], { text: string; bg: string }> = {
  web: { text: "#38BDF8", bg: "rgba(56, 189, 248, 0.14)" },
  systems: { text: "#A855F7", bg: "rgba(168, 85, 247, 0.14)" },
  general: { text: "#22C55E", bg: "rgba(34, 197, 94, 0.14)" },
};

export function GameBoard({
  prompt,
  roundIndex,
  totalRounds,
  onRoundComplete,
  onTimeUpdate,
  onTypingPulse,
  onErrorPulse,
}: GameBoardProps) {
  const [input, setInput] = useState("");
  const [timeLeftMs, setTimeLeftMs] = useState(QUESTION_TIME_SECONDS * 1000);
  const [isValidating, setIsValidating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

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
    lastTickRef.current = Date.now();

    const focusId = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);

    return () => {
      window.clearTimeout(focusId);
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, [prompt.id, roundIndex]);

  useEffect(() => {
    onTimeUpdate?.(timeLeftMs / 1000);
  }, [onTimeUpdate, timeLeftMs]);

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
  }, [finishAsMiss, isValidating, onTimeUpdate, roundIndex]);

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

  const triggerInvalidFeedback = useCallback(
    (message: string) => {
      setShakeKey((k) => k + 1);
      setFeedback(message);
      playErrorBuzz();
      onErrorPulse?.();
    },
    [onErrorPulse]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasCompletedRef.current || isValidating) return;

    const trimmed = input.trim();
    if (!trimmed) {
      if (Date.now() - mountedAtRef.current < 180) {
        return;
      }
      triggerInvalidFeedback("Type an answer or press Esc to pass.");
      inputRef.current?.focus();
      return;
    }

    const normalizedGuess = normalizeAnswer(trimmed);
    if (normalizedGuess && attemptedGuessesRef.current.has(normalizedGuess)) {
      triggerInvalidFeedback(
        `You already tried "${trimmed}" — try a different answer.`
      );
      setInput("");
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 10);
      return;
    }

    setIsValidating(true);
    setFeedback(null);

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
        triggerInvalidFeedback(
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
      triggerInvalidFeedback(
        "Could not verify that guess right now — try submitting again."
      );
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsValidating(false);
    }
  };

  const trackStyle = TRACK_BADGE_COLORS[prompt.track];
  const trackLabel =
    prompt.track === "general" ? "GENERAL CS" : prompt.track.toUpperCase();
  const percent = (timeLeftMs / (QUESTION_TIME_SECONDS * 1000)) * 100;
  const secondsFloat = timeLeftMs / 1000;
  const barColor =
    secondsFloat < 5
      ? "#EF4444"
      : secondsFloat < 10
      ? "#F59E0B"
      : "#22C55E";

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center">
      {/* Translucent Pixel-Bordered Prompt Card */}
      <div className="pixel-panel-lg w-full bg-[#0a101d]/88 p-5 backdrop-blur-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-pixel text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
              FRAME {roundIndex + 1} OF {totalRounds}
            </span>
            <span className="font-pixel text-[11px] text-[#475569]">•</span>
            <span
              className="rounded-[2px] border px-2 py-0.5 font-pixel text-[10px] font-bold"
              style={{
                color: trackStyle.text,
                backgroundColor: trackStyle.bg,
                borderColor: `${trackStyle.text}66`,
              }}
            >
              {trackLabel}
            </span>
          </div>

          <span className="font-pixel text-[10px] text-[#38BDF8]">
            ▼ rarer answers trace deeper ▼
          </span>
        </div>

        {/* Countdown Thin Pixel Bar */}
        <div className="mt-3 h-1.5 w-full overflow-hidden bg-[#060a12]">
          <div
            className="h-full transition-[background-color] duration-200"
            style={{
              width: `${percent}%`,
              backgroundColor: barColor,
            }}
          />
        </div>

        <h2 className="font-display mt-4 text-center text-2xl font-bold tracking-tight text-[#E6EDF3] sm:text-3xl">
          {prompt.question}
        </h2>

        {prompt.hint && (
          <p className="mt-2 text-center font-mono text-xs text-[#94A3B8]">
            {prompt.hint}
          </p>
        )}
      </div>

      {/* Tactile Input Row + PASS [ESC] */}
      <form onSubmit={handleSubmit} className="mt-3.5 w-full">
        <div className="mb-1.5 flex items-center justify-between px-0.5">
          <span className="font-pixel text-[10px] text-[#94A3B8]">
            UNLIMITED GUESSES
          </span>
          <button
            type="button"
            onClick={() => finishAsMiss("skipped")}
            disabled={isValidating}
            className="cursor-pointer rounded-[2px] border border-[#334155] bg-[#0a101d]/90 px-2 py-0.5 font-pixel text-[10px] font-bold text-[#94A3B8] transition-colors hover:border-[#EF4444]/60 hover:text-[#EF4444]"
          >
            PASS [ESC]
          </button>
        </div>

        <div
          key={shakeKey}
          className={`pixel-panel flex items-center gap-2 bg-[#070b14]/95 p-1.5 transition-colors focus-within:border-[#38BDF8] ${
            shakeKey > 0 ? "animate-shake border-[#EF4444]" : ""
          }`}
        >
          <span className="pl-2 font-pixel text-sm font-bold text-[#38BDF8]">
            &gt;
          </span>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (feedback) setFeedback(null);
              if (e.target.value.length > 0) {
                playKeyTick();
                onTypingPulse?.();
              }
            }}
            placeholder="Type the rarest valid answer..."
            disabled={isValidating}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label="Your answer"
            className="w-full bg-transparent px-1 py-2 font-mono text-base text-[#E6EDF3] placeholder-[#64748B] focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isValidating}
            className="pixel-btn inline-flex shrink-0 cursor-pointer items-center gap-1.5 bg-[#FF4D6D] px-4 py-2 font-pixel text-xs font-bold uppercase tracking-wider text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isValidating ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Checking...</span>
              </>
            ) : (
              <span>EXEC</span>
            )}
          </button>
        </div>

        {/* Inline error feedback */}
        <div className="mt-2 min-h-[34px]">
          {feedback && (
            <div
              role="alert"
              className="pixel-panel flex items-center gap-2 border-[#EF4444]/70 bg-[#1a0a0e]/95 px-3 py-1.5 font-mono text-xs text-[#FCA5A5]"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#EF4444]" />
              <span>{feedback}</span>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
