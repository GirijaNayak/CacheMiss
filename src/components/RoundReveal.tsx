"use client";

import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Sparkles, XCircle } from "lucide-react";
import type { RoundRecord } from "@/lib/daily";
import { getTierMeta } from "@/lib/scoring";

interface RoundRevealProps {
  round: RoundRecord;
  roundIndex: number;
  totalRounds: number;
  onAdvance: () => void;
}

const REVEAL_DURATION_MS = 2500;

export function RoundReveal({
  round,
  roundIndex,
  totalRounds,
  onAdvance,
}: RoundRevealProps) {
  const [progress, setProgress] = useState(100);
  const tierMeta = getTierMeta(round.tier);
  const isMiss = round.tier === "miss";
  const isRootCause = round.tier === "root_cause";

  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const remaining = Math.max(0, 100 - (elapsed / REVEAL_DURATION_MS) * 100);
      setProgress(remaining);
      if (elapsed >= REVEAL_DURATION_MS) {
        window.clearInterval(timer);
        onAdvance();
      }
    }, 30);

    return () => window.clearInterval(timer);
  }, [onAdvance]);

  useEffect(() => {
    let advanced = false;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || advanced) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        advanced = true;
        onAdvance();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onAdvance]);

  return (
    <div
      onClick={onAdvance}
      role="button"
      tabIndex={0}
      className={`animate-slide-up cursor-pointer rounded-xl border bg-[#161B22] p-6 shadow-xl transition-colors ${
        isRootCause ? "animate-root-pulse" : ""
      }`}
      style={{
        borderColor: tierMeta.color,
      }}
    >
      {/* Top bar */}
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-xs uppercase tracking-wider text-[#8B949E]">
          Frame {roundIndex + 1} / {totalRounds} Resolved
        </span>
        <div className="flex items-center gap-2">
          {round.layer === 2 && (
            <span className="rounded border border-[#30363D] bg-[#0D1117] px-2 py-0.5 font-mono text-[10px] text-[#8B949E]">
              FUZZY MATCH
            </span>
          )}
          {round.layer === 3 && (
            <span className="inline-flex items-center gap-1 rounded border border-[#F0883E]/50 bg-[#F0883E]/15 px-2 py-0.5 font-mono text-[10px] text-[#F0883E]">
              <Sparkles className="h-2.5 w-2.5" />
              AI VERIFIED
            </span>
          )}
        </div>
      </div>

      {/* Tier + Points */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {isMiss ? (
            <XCircle className="h-8 w-8 shrink-0 text-[#F85149]" />
          ) : (
            <CheckCircle2
              className="h-8 w-8 shrink-0"
              style={{ color: tierMeta.color }}
            />
          )}
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-md px-2.5 py-0.5 font-mono text-xs font-bold uppercase tracking-wider ${
                  isRootCause ? "root-cause-gradient text-[#0D1117]" : ""
                }`}
                style={
                  isRootCause
                    ? undefined
                    : {
                        color: tierMeta.color,
                        backgroundColor: tierMeta.bgTint,
                        border: `1px solid ${tierMeta.borderTint}`,
                      }
                }
              >
                {tierMeta.displayName}
              </span>
              {!isMiss && round.rawInput && (
                <span className="font-mono text-xs text-[#8B949E]">
                  input: &quot;{round.rawInput}&quot;
                </span>
              )}
            </div>
            <h3 className="mt-1.5 font-mono text-2xl font-bold text-[#E6EDF3]">
              {isMiss
                ? round.skipped
                  ? "Frame Skipped"
                  : "Timer Expired"
                : round.canonical}
            </h3>
          </div>
        </div>

        <div className="text-right">
          <div
            className="font-mono text-3xl font-extrabold"
            style={{ color: tierMeta.color }}
          >
            +{round.points}
          </div>
          <div className="font-mono text-[11px] text-[#8B949E]">POINTS</div>
        </div>
      </div>

      {/* Technical Explanation */}
      <div className="mt-5 rounded-lg border border-[#30363D] bg-[#0D1117] p-4">
        <p className="text-sm leading-relaxed text-[#E6EDF3]">
          {round.explanation ||
            "No valid answer was locked before the stack frame unwound."}
        </p>
      </div>

      {/* Auto-advance bar + CTA */}
      <div className="mt-5 space-y-2">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0D1117]">
          <div
            className="h-full transition-[width] duration-75 ease-linear"
            style={{
              width: `${progress}%`,
              backgroundColor: tierMeta.color,
            }}
          />
        </div>
        <div className="flex items-center justify-between font-mono text-xs text-[#8B949E]">
          <span>Auto-advancing...</span>
          <span className="inline-flex items-center gap-1 text-[#E6EDF3]">
            Click or press Enter to continue
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </div>
  );
}
