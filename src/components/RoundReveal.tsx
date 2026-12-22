"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FastForward,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { RoundRecord } from "@/lib/daily";
import { getTierMeta, ORDERED_TIERS, type TierKey } from "@/lib/scoring";

interface RoundRevealProps {
  round: RoundRecord;
  roundIndex: number;
  totalRounds: number;
  onAdvance: () => void;
  onDiveUpdate?: (tier: TierKey | null, isDescending: boolean) => void;
}

interface DiveStep {
  tier: TierKey;
  rungIndex: number;
  durationMs: number;
  isFakeoutPeak?: boolean;
  isTrapSnap?: boolean;
}

const POST_LOCK_AUTO_ADVANCE_MS = 2500;

function buildDiveTimeline(targetTier: TierKey): DiveStep[] {
  switch (targetTier) {
    case "miss":
      return [];
    case "common":
      return [{ tier: "common", rungIndex: 0, durationMs: 280 }];
    case "hn_bait":
      // Fake-out plunge past #1 down to #4 Assembly, flash, then snap back to #1 HN Bait
      return [
        { tier: "common", rungIndex: 0, durationMs: 110 },
        { tier: "hn_bait", rungIndex: 1, durationMs: 115 },
        { tier: "uncommon", rungIndex: 2, durationMs: 130 },
        { tier: "rare", rungIndex: 3, durationMs: 155 },
        { tier: "deep_cut", rungIndex: 4, durationMs: 340, isFakeoutPeak: true },
        { tier: "hn_bait", rungIndex: 1, durationMs: 200, isTrapSnap: true },
      ];
    case "uncommon":
      return [
        { tier: "common", rungIndex: 0, durationMs: 140 },
        { tier: "hn_bait", rungIndex: 1, durationMs: 170 },
        { tier: "uncommon", rungIndex: 2, durationMs: 240 },
      ];
    case "rare":
      return [
        { tier: "common", rungIndex: 0, durationMs: 120 },
        { tier: "hn_bait", rungIndex: 1, durationMs: 145 },
        { tier: "uncommon", rungIndex: 2, durationMs: 180 },
        { tier: "rare", rungIndex: 3, durationMs: 250 },
      ];
    case "deep_cut":
      return [
        { tier: "common", rungIndex: 0, durationMs: 115 },
        { tier: "hn_bait", rungIndex: 1, durationMs: 135 },
        { tier: "uncommon", rungIndex: 2, durationMs: 165 },
        { tier: "rare", rungIndex: 3, durationMs: 205 },
        { tier: "deep_cut", rungIndex: 4, durationMs: 280 },
      ];
    case "root_cause":
      return [
        { tier: "common", rungIndex: 0, durationMs: 115 },
        { tier: "hn_bait", rungIndex: 1, durationMs: 130 },
        { tier: "uncommon", rungIndex: 2, durationMs: 150 },
        { tier: "rare", rungIndex: 3, durationMs: 180 },
        { tier: "deep_cut", rungIndex: 4, durationMs: 220 },
        { tier: "root_cause", rungIndex: 5, durationMs: 310 },
      ];
  }
}

export function RoundReveal({
  round,
  roundIndex,
  totalRounds,
  onAdvance,
  onDiveUpdate,
}: RoundRevealProps) {
  const timeline = useMemo(() => buildDiveTimeline(round.tier), [round.tier]);
  const isMiss = round.tier === "miss";
  const finalMeta = getTierMeta(round.tier);

  const [settled, setSettled] = useState(() => isMiss || timeline.length === 0);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [displayPoints, setDisplayPoints] = useState(() =>
    isMiss ? 0 : 0
  );
  const [progress, setProgress] = useState(100);

  const settledRef = useRef(settled);
  settledRef.current = settled;
  const displayPointsRef = useRef(displayPoints);
  displayPointsRef.current = displayPoints;
  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);

  const clearDiveTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const snapToSettled = useCallback(() => {
    if (settledRef.current) return;
    settledRef.current = true;
    clearDiveTimers();
    setSettled(true);
    setActiveStepIndex(Math.max(0, timeline.length - 1));
    setDisplayPoints(round.points);
    onDiveUpdate?.(round.tier, false);
  }, [clearDiveTimers, onDiveUpdate, round.points, round.tier, timeline.length]);

  // Smoothly animate numeric points / depth counter toward current target
  const animatePointsTo = useCallback((targetPoints: number, durationMs: number) => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (settledRef.current) return;

    const startVal = displayPointsRef.current;
    const startTime = performance.now();
    const span = Math.max(80, durationMs);

    const step = (now: number) => {
      if (settledRef.current) {
        rafRef.current = null;
        return;
      }
      const t = Math.min(1, (now - startTime) / span);
      const eased = 1 - Math.pow(1 - t, 2);
      const nextVal = Math.round(startVal + (targetPoints - startVal) * eased);
      setDisplayPoints(nextVal);
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = window.requestAnimationFrame(step);
  }, []);

  // Run the Stack Dive timeline on mount
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (isMiss || prefersReducedMotion || timeline.length === 0) {
      settledRef.current = true;
      setSettled(true);
      setDisplayPoints(round.points);
      onDiveUpdate?.(round.tier, false);
      return;
    }

    settledRef.current = false;
    setSettled(false);
    setActiveStepIndex(0);

    let elapsed = 0;
    timeline.forEach((step, idx) => {
      const timerId = window.setTimeout(() => {
        if (settledRef.current) return;
        setActiveStepIndex(idx);
        onDiveUpdate?.(step.tier, true);
        animatePointsTo(getTierMeta(step.tier).points, step.durationMs);
      }, elapsed);
      timersRef.current.push(timerId);
      elapsed += step.durationMs;
    });

    const settleId = window.setTimeout(() => {
      snapToSettled();
    }, elapsed);
    timersRef.current.push(settleId);

    return () => {
      clearDiveTimers();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [
    animatePointsTo,
    clearDiveTimers,
    isMiss,
    onDiveUpdate,
    round.points,
    round.tier,
    snapToSettled,
    timeline,
  ]);

  // Auto-advance countdown starts ONLY after dive locks/settles
  useEffect(() => {
    if (!settled) return;
    setProgress(100);
    const start = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const remaining = Math.max(
        0,
        100 - (elapsed / POST_LOCK_AUTO_ADVANCE_MS) * 100
      );
      setProgress(remaining);
      if (elapsed >= POST_LOCK_AUTO_ADVANCE_MS) {
        window.clearInterval(timer);
        onAdvance();
      }
    }, 30);

    return () => window.clearInterval(timer);
  }, [onAdvance, settled]);

  // Keyboard fast-skip: Enter/Space mid-dive snaps to settled; Enter/Space once settled advances
  useEffect(() => {
    let advanced = false;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || advanced) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        if (!settledRef.current) {
          snapToSettled();
          return;
        }
        advanced = true;
        onAdvance();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onAdvance, snapToSettled]);

  const handleCardClick = () => {
    if (!settled) {
      snapToSettled();
      return;
    }
    onAdvance();
  };

  const currentStep = timeline[activeStepIndex];
  const activeTierKey: TierKey = settled
    ? round.tier
    : currentStep?.tier ?? round.tier;
  const activeMeta = getTierMeta(activeTierKey);
  const activeRungIndex = settled
    ? isMiss
      ? 0
      : ORDERED_TIERS.findIndex((t) => t.key === round.tier)
    : currentStep?.rungIndex ?? 0;

  const isFakeoutPeak = !settled && Boolean(currentStep?.isFakeoutPeak);
  const isTrapSnap =
    (settled && round.tier === "hn_bait") ||
    (!settled && Boolean(currentStep?.isTrapSnap));
  const isRootCauseSettled = settled && round.tier === "root_cause";
  const isAssemblySettled = settled && round.tier === "deep_cut";
  const isMidKernelSettled =
    settled && (round.tier === "uncommon" || round.tier === "rare");

  const shownPoints = settled ? round.points : displayPoints;
  const depthMeters = shownPoints * 10;

  return (
    <div
      onClick={handleCardClick}
      role="button"
      tabIndex={0}
      className={`relative cursor-pointer overflow-hidden rounded-xl border bg-[#161B22] p-6 shadow-xl transition-colors duration-150 ${
        isMiss
          ? "animate-miss-glitch"
          : isRootCauseSettled
          ? "animate-root-pulse animate-impact-shake"
          : isTrapSnap
          ? "animate-trap-snap"
          : isMidKernelSettled
          ? "animate-lock-ring"
          : "animate-slide-up"
      }`}
      style={
        {
          borderColor: activeMeta.color,
          "--lock-color": `${activeMeta.color}70`,
        } as React.CSSProperties
      }
    >
      {/* Assembly purple scanline sweep */}
      {isAssemblySettled && (
        <div
          aria-hidden="true"
          className="animate-scanline-sweep pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-transparent via-[#A371F7]/25 to-transparent"
        />
      )}

      {/* Root Cause SVG spark burst */}
      {isRootCauseSettled && (
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          className="animate-spark-burst pointer-events-none absolute -top-4 right-6 h-24 w-24 text-[#F0883E]"
        >
          <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <line x1="60" y1="12" x2="60" y2="28" />
            <line x1="60" y1="92" x2="60" y2="108" />
            <line x1="12" y1="60" x2="28" y2="60" />
            <line x1="92" y1="60" x2="108" y2="60" />
            <line x1="26" y1="26" x2="38" y2="38" />
            <line x1="82" y1="82" x2="94" y2="94" />
            <line x1="94" y1="26" x2="82" y2="38" />
            <line x1="38" y1="82" x2="26" y2="94" />
          </g>
        </svg>
      )}

      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#8B949E]">
          <span>
            Frame {roundIndex + 1} / {totalRounds}{" "}
            {settled ? "Locked" : "Diving"}
          </span>
          <span>•</span>
          <span
            className="font-bold"
            style={{ color: activeMeta.color }}
          >
            FRAME #{activeRungIndex}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!settled && (
            <span className="inline-flex items-center gap-1 rounded border border-[#30363D] bg-[#0D1117] px-2 py-0.5 font-mono text-[10px] text-[#8B949E]">
              <FastForward className="h-2.5 w-2.5" />
              Enter to snap
            </span>
          )}
          {settled && round.layer === 2 && (
            <span className="rounded border border-[#30363D] bg-[#0D1117] px-2 py-0.5 font-mono text-[10px] text-[#8B949E]">
              FUZZY MATCH
            </span>
          )}
          {settled && round.layer === 3 && (
            <span className="inline-flex items-center gap-1 rounded border border-[#F0883E]/50 bg-[#F0883E]/15 px-2 py-0.5 font-mono text-[10px] text-[#F0883E]">
              <Sparkles className="h-2.5 w-2.5" />
              AI VERIFIED
            </span>
          )}
        </div>
      </div>

      {/* Live Stack Dive Rung Strip */}
      {!isMiss && (
        <div className="mt-4 grid grid-cols-6 gap-1.5">
          {ORDERED_TIERS.map((tier, idx) => {
            const isCurrent = activeRungIndex === idx;
            const isPassed = idx < activeRungIndex;
            return (
              <div
                key={tier.key}
                className="flex flex-col items-center rounded-md border px-1.5 py-1 transition-all duration-100"
                style={{
                  borderColor: isCurrent
                    ? tier.color
                    : isPassed
                    ? `${activeMeta.color}55`
                    : "#30363D",
                  backgroundColor: isCurrent
                    ? tier.bgTint
                    : isPassed
                    ? "rgba(255,255,255,0.03)"
                    : "#0D1117",
                }}
              >
                <span
                  className="font-mono text-[10px] font-bold"
                  style={{ color: isCurrent ? tier.color : "#8B949E" }}
                >
                  #{idx}
                </span>
                <span className="truncate font-mono text-[9px] text-[#8B949E]">
                  {tier.shortLabel}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Tier + Live Points & Depth */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {isMiss ? (
            <XCircle className="h-8 w-8 shrink-0 text-[#F85149]" />
          ) : isTrapSnap ? (
            <AlertTriangle className="h-8 w-8 shrink-0 text-[#D29922]" />
          ) : (
            <CheckCircle2
              className="h-8 w-8 shrink-0 transition-colors duration-150"
              style={{ color: activeMeta.color }}
            />
          )}

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md px-2.5 py-0.5 font-mono text-xs font-bold uppercase tracking-wider transition-all duration-150 ${
                  settled && round.tier === "root_cause"
                    ? "root-cause-gradient text-[#0D1117]"
                    : ""
                }`}
                style={
                  settled && round.tier === "root_cause"
                    ? undefined
                    : {
                        color: activeMeta.color,
                        backgroundColor: activeMeta.bgTint,
                        border: `1px solid ${activeMeta.borderTint}`,
                      }
                }
              >
                {isTrapSnap
                  ? "TRAP DETECTED · HN BAIT"
                  : isFakeoutPeak
                  ? "SCANNING ASSEMBLY..."
                  : activeMeta.displayName}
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
                : settled
                ? round.canonical
                : `Tracing "${round.rawInput}"...`}
            </h3>
          </div>
        </div>

        <div className="text-right">
          <div
            className="font-mono text-3xl font-extrabold tabular-nums transition-colors duration-150"
            style={{ color: activeMeta.color }}
          >
            +{shownPoints}
          </div>
          <div className="font-mono text-[11px] tabular-nums text-[#8B949E]">
            {depthMeters}m DEPTH
          </div>
        </div>
      </div>

      {/* Technical Explanation (appears sharply when settled, or preview placeholder while diving) */}
      <div className="mt-5 rounded-lg border border-[#30363D] bg-[#0D1117] p-4">
        {settled ? (
          <p className="animate-slide-up text-sm leading-relaxed text-[#E6EDF3]">
            {round.explanation ||
              "No valid answer was locked before the stack frame unwound."}
          </p>
        ) : (
          <p className="font-mono text-xs text-[#8B949E]">
            {isFakeoutPeak
              ? "Wait — checking cache-hit heuristics..."
              : `Inspecting stack frame #${activeRungIndex} (${activeMeta.displayName})...`}
          </p>
        )}
      </div>

      {/* Auto-advance bar + Next Frame CTA */}
      <div className="mt-5 space-y-2">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0D1117]">
          <div
            className="h-full transition-[width] duration-75 ease-linear"
            style={{
              width: settled ? `${progress}%` : "100%",
              backgroundColor: activeMeta.color,
              opacity: settled ? 1 : 0.35,
            }}
          />
        </div>
        <div className="flex items-center justify-between font-mono text-xs text-[#8B949E]">
          <span>
            {settled
              ? `Locked at ${finalMeta.displayName} (${depthMeters}m)`
              : "Descending stack..."}
          </span>
          <span className="inline-flex items-center gap-1 text-[#E6EDF3]">
            {settled ? "Next Frame ↵" : "Click or press Enter to skip dive"}
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </div>
  );
}
