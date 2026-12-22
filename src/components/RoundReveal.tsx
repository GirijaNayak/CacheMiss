"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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

const VIEWPORT_HEIGHT = 256;
const PROBE_Y = 128;
const PX_PER_M = 1.25;
const POST_LOCK_AUTO_ADVANCE_MS = 2500;

interface StratumDef {
  depth: number;
  label: string;
  tierKey: TierKey | "entry";
  color: string;
  shortLabel: string;
}

const STRATA: StratumDef[] = [
  {
    depth: 0,
    label: "ENTRY / SURFACE",
    tierKey: "entry",
    color: "#8B949E",
    shortLabel: "0x00",
  },
  ...ORDERED_TIERS.map((t, idx) => ({
    depth: t.points * 10,
    label: `#${idx} ${t.displayName}`,
    tierKey: t.key,
    color: t.color,
    shortLabel: t.shortLabel,
  })),
];

const PARALLAX_MARKERS = [
  { depth: 45, text: "0x00F4", side: "left" as const },
  { depth: 125, text: "HTTP/2", side: "right" as const },
  { depth: 230, text: "SYSCALL", side: "left" as const },
  { depth: 390, text: "EBP+08", side: "right" as const },
  { depth: 520, text: "SYS_FUTEX", side: "left" as const },
  { depth: 680, text: "MOV EAX", side: "right" as const },
  { depth: 790, text: "0xDEAD", side: "left" as const },
  { depth: 920, text: "RING-0", side: "right" as const },
  { depth: 1030, text: "RET 0x0", side: "left" as const },
];

const RULER_TICKS = Array.from({ length: 22 }, (_, i) => i * 50); // 0m .. 1050m

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function depthToTier(depthMeters: number): TierKey | null {
  if (depthMeters < 50) return null;
  if (depthMeters < 135) return "common";
  if (depthMeters < 240) return "hn_bait";
  if (depthMeters < 480) return "uncommon";
  if (depthMeters < 740) return "rare";
  if (depthMeters < 930) return "deep_cut";
  return "root_cause";
}

function getStratumBanner(
  depthMeters: number,
  targetTier: TierKey,
  inTrapFreezeOrYank: boolean,
  settled: boolean
): string {
  if (targetTier === "miss") {
    return "STACK OVERFLOW / TIMEOUT";
  }
  if (inTrapFreezeOrYank) {
    return "! TRAP DETECTED — REJECTING CLICHÉ";
  }
  if (settled) {
    return `LOCKED AT ${getTierMeta(targetTier).displayName.toUpperCase()}`;
  }
  if (depthMeters < 95) return "ENTERING SURFACE...";
  if (depthMeters < 145) return "PASSING HN BAIT...";
  if (depthMeters < 295) return "BREAKING MIDDLEWARE...";
  if (depthMeters < 595) return "ENTERING KERNEL...";
  if (depthMeters < 845) return "HITTING ASSEMBLY...";
  return "REACHING ROOT CAUSE...";
}

function getTargetDurationMs(tier: TierKey, reducedMotion: boolean): number {
  if (tier === "miss") return 400;
  if (reducedMotion) {
    switch (tier) {
      case "common":
        return 600;
      case "hn_bait":
      case "uncommon":
        return 700;
      case "rare":
        return 800;
      case "deep_cut":
      case "root_cause":
        return 900;
    }
  }
  switch (tier) {
    case "common":
      return 650;
    case "uncommon":
      return 1050;
    case "rare":
      return 1350;
    case "deep_cut":
      return 1650;
    case "root_cause":
      return 1950;
    case "hn_bait":
      return 1700;
  }
}

export function RoundReveal({
  round,
  roundIndex,
  totalRounds,
  onAdvance,
  onDiveUpdate,
}: RoundRevealProps) {
  const isMiss = round.tier === "miss";
  const finalMeta = getTierMeta(round.tier);
  const targetDepth = round.points * 10;

  const [depth, setDepth] = useState(0);
  const [velocity, setVelocity] = useState(0);
  const [trapBannerActive, setTrapBannerActive] = useState(false);
  const [settled, setSettled] = useState(false);
  const [progress, setProgress] = useState(100);
  const [reducedMotion, setReducedMotion] = useState(false);

  const settledRef = useRef(false);
  const hasAdvancedRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastTierRef = useRef<TierKey | null>(null);
  const lastDepthRef = useRef(0);

  const triggerAdvance = useCallback(() => {
    if (hasAdvancedRef.current) return;
    hasAdvancedRef.current = true;
    onAdvance();
  }, [onAdvance]);

  const snapToSettled = useCallback(() => {
    if (settledRef.current) return;
    settledRef.current = true;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setDepth(targetDepth);
    setVelocity(0);
    setTrapBannerActive(round.tier === "hn_bait");
    setSettled(true);
    lastTierRef.current = round.tier;
    onDiveUpdate?.(round.tier, false);
  }, [onDiveUpdate, round.tier, targetDepth]);

  // Run continuous vertical camera dive animation
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReducedMotion(prefersReduced);

    settledRef.current = false;
    hasAdvancedRef.current = false;
    lastDepthRef.current = 0;
    lastTierRef.current = isMiss ? "miss" : null;
    setDepth(0);
    setVelocity(0);
    setTrapBannerActive(false);
    setSettled(false);

    if (isMiss) {
      onDiveUpdate?.("miss", false);
      const missTimer = window.setTimeout(() => {
        snapToSettled();
      }, 400);
      return () => window.clearTimeout(missTimer);
    }

    onDiveUpdate?.(null, true);
    const totalDuration = getTargetDurationMs(round.tier, prefersReduced);
    const startTime = performance.now();
    let prevTime = startTime;

    const tick = (now: number) => {
      if (settledRef.current) {
        rafRef.current = null;
        return;
      }

      const elapsed = now - startTime;
      const dtSec = Math.max(0.008, (now - prevTime) / 1000);
      prevTime = now;

      let nextDepth = targetDepth;
      let isTrapPhase = false;

      if (round.tier === "hn_bait" && !prefersReduced) {
        // 0..950ms: plunge 0m -> 780m
        // 950..1130ms: freeze at 780m + flash amber trap warning
        // 1130..1700ms: yank back UP 780m -> 150m with overshoot bounce
        if (elapsed < 950) {
          const p = elapsed / 950;
          nextDepth = 780 * easeInOutCubic(p);
        } else if (elapsed < 1130) {
          nextDepth = 780;
          isTrapPhase = true;
        } else {
          const p = Math.min(1, (elapsed - 1130) / 570);
          nextDepth = 780 + (150 - 780) * easeOutBack(p);
          isTrapPhase = true;
        }
      } else {
        const p = Math.min(1, elapsed / totalDuration);
        nextDepth = targetDepth * easeOutCubic(p);
      }

      const rawVel = (nextDepth - lastDepthRef.current) / dtSec;
      lastDepthRef.current = nextDepth;

      setDepth(nextDepth);
      setVelocity(rawVel);
      setTrapBannerActive(isTrapPhase);

      const crossedTier = depthToTier(nextDepth);
      if (crossedTier !== lastTierRef.current) {
        lastTierRef.current = crossedTier;
        onDiveUpdate?.(crossedTier, true);
      }

      if (elapsed >= totalDuration) {
        snapToSettled();
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isMiss, onDiveUpdate, round.tier, snapToSettled, targetDepth]);

  // Post-lock 2.5s auto-advance countdown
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
        triggerAdvance();
      }
    }, 30);

    return () => window.clearInterval(timer);
  }, [settled, triggerAdvance]);

  // Two-stage Enter / Space control
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || hasAdvancedRef.current) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        if (!settledRef.current) {
          snapToSettled();
          return;
        }
        triggerAdvance();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [snapToSettled, triggerAdvance]);

  const handleCardClick = () => {
    if (!settled) {
      snapToSettled();
      return;
    }
    triggerAdvance();
  };

  const displayDepth = Math.max(0, Math.round(depth));
  const displayPoints = settled
    ? round.points
    : Math.max(0, Math.round(depth / 10));

  const currentTierKey: TierKey = settled
    ? round.tier
    : depthToTier(displayDepth) ?? (isMiss ? "miss" : "common");
  const activeMeta = getTierMeta(
    trapBannerActive ? "hn_bait" : currentTierKey
  );

  const trackTranslateY = PROBE_Y - depth * PX_PER_M;
  const parallaxTranslateY = PROBE_Y - depth * PX_PER_M * 0.72;
  const absVel = Math.abs(velocity);
  const trailHeight = Math.min(48, Math.max(8, absVel * 0.045));
  const isMovingUp = velocity < -30;
  const speedLinesOpacity =
    !reducedMotion && absVel > 240
      ? Math.min(0.65, (absVel - 240) / 700)
      : 0;

  const isRootCauseSettled = settled && round.tier === "root_cause";
  const isAssemblySettled = settled && round.tier === "deep_cut";
  const isTrapSnapSettled = settled && round.tier === "hn_bait";
  const isMidKernelSettled =
    settled && (round.tier === "uncommon" || round.tier === "rare");

  const bannerText = getStratumBanner(
    displayDepth,
    round.tier,
    trapBannerActive && !settled,
    settled
  );

  return (
    <div
      onClick={handleCardClick}
      role="button"
      tabIndex={0}
      className={`relative cursor-pointer overflow-hidden rounded-xl border bg-[#161B22] p-5 shadow-xl transition-colors duration-150 sm:p-6 ${
        isMiss
          ? "animate-miss-glitch"
          : isRootCauseSettled
          ? "animate-root-pulse animate-impact-shake"
          : isTrapSnapSettled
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
      {/* Top Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-xs uppercase tracking-wider text-[#8B949E]">
          Frame {roundIndex + 1} / {totalRounds}{" "}
          {settled ? "Locked" : "Diving"}
        </span>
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

      {/* VERTICAL DIVE SHAFT VIEWPORT */}
      <div
        className="relative mt-4 overflow-hidden rounded-xl border border-[#30363D] bg-[#090D13]"
        style={{ height: `${VIEWPORT_HEIGHT}px` }}
      >
        {/* Subtle depth gradient tint */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-colors duration-200"
          style={{
            background: `radial-gradient(circle at 38% 50%, ${activeMeta.color}1C 0%, transparent 65%)`,
          }}
        />

        {/* Vertical speed lines during fast descent */}
        {!reducedMotion && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-100"
            style={{ opacity: speedLinesOpacity }}
          >
            <div className="absolute left-[22%] top-0 h-full w-px bg-gradient-to-b from-transparent via-[#E6EDF3]/25 to-transparent" />
            <div className="absolute left-[46%] top-0 h-full w-px bg-gradient-to-b from-transparent via-[#58A6FF]/30 to-transparent" />
            <div className="absolute left-[63%] top-0 h-full w-px bg-gradient-to-b from-transparent via-[#E6EDF3]/20 to-transparent" />
          </div>
        )}

        {/* Assembly purple scanline sweep */}
        {isAssemblySettled && !reducedMotion && (
          <div
            aria-hidden="true"
            className="animate-scanline-sweep pointer-events-none absolute inset-x-0 top-0 z-20 h-20 bg-gradient-to-b from-transparent via-[#A371F7]/30 to-transparent"
          />
        )}

        {/* Root Cause SVG spark burst */}
        {isRootCauseSettled && !reducedMotion && (
          <svg
            aria-hidden="true"
            viewBox="0 0 120 120"
            className="animate-spark-burst pointer-events-none absolute left-[28%] top-12 z-20 h-32 w-32 text-[#F0883E]"
          >
            <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="60" y1="10" x2="60" y2="28" />
              <line x1="60" y1="92" x2="60" y2="110" />
              <line x1="10" y1="60" x2="28" y2="60" />
              <line x1="92" y1="60" x2="110" y2="60" />
              <line x1="24" y1="24" x2="38" y2="38" />
              <line x1="82" y1="82" x2="96" y2="96" />
              <line x1="96" y1="24" x2="82" y2="38" />
              <line x1="38" y1="82" x2="24" y2="96" />
            </g>
          </svg>
        )}

        {/* Parallax Memory / Stack Markers (0.72x camera speed) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 will-change-transform"
          style={{ transform: `translate3d(0, ${parallaxTranslateY}px, 0)` }}
        >
          {PARALLAX_MARKERS.map((m) => (
            <span
              key={m.text}
              className="absolute font-mono text-[10px] tracking-widest text-[#8B949E]/25"
              style={{
                top: `${m.depth * PX_PER_M}px`,
                left: m.side === "left" ? "92px" : undefined,
                right: m.side === "right" ? "200px" : undefined,
              }}
            >
              {m.text}
            </span>
          ))}
        </div>

        {/* Main Scrolling Strata Track (1.0x camera speed) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 will-change-transform"
          style={{ transform: `translate3d(0, ${trackTranslateY}px, 0)` }}
        >
          {/* Left Depth Ruler */}
          <div className="absolute left-0 top-[-150px] h-[1600px] w-16 border-r border-[#30363D]/80 bg-[#0D1117]/75">
            {RULER_TICKS.map((tickDepth) => {
              const isMajor = tickDepth % 100 === 0;
              return (
                <div
                  key={tickDepth}
                  className="absolute right-0 flex items-center gap-1.5"
                  style={{
                    top: `${tickDepth * PX_PER_M + 150}px`,
                    transform: "translateY(-50%)",
                  }}
                >
                  {isMajor && (
                    <span className="font-mono text-[10px] tabular-nums text-[#8B949E]/80">
                      {tickDepth}m
                    </span>
                  )}
                  <span
                    className="block h-px bg-[#8B949E]/60"
                    style={{ width: isMajor ? "10px" : "5px" }}
                  />
                </div>
              );
            })}
          </div>

          {/* Strata Bands & Layer Boundaries */}
          {STRATA.map((stratum) => {
            const y = stratum.depth * PX_PER_M;
            const isLandedStratum =
              settled &&
              ((isMiss && stratum.tierKey === "entry") ||
                stratum.tierKey === round.tier);

            return (
              <div
                key={stratum.label}
                className="absolute left-16 right-0 flex items-center"
                style={{ top: `${y - 24}px`, height: "48px" }}
              >
                {/* Faint stratum band */}
                <div
                  className="absolute inset-0 transition-opacity duration-200"
                  style={{
                    background: `linear-gradient(90deg, ${stratum.color}${
                      isLandedStratum ? "33" : "12"
                    } 0%, transparent 85%)`,
                  }}
                />
                {/* Horizontal layer boundary divider */}
                <div
                  className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 border-t border-dashed transition-colors duration-200"
                  style={{
                    borderColor: isLandedStratum
                      ? stratum.color
                      : `${stratum.color}40`,
                  }}
                />
                {/* Stratum Label */}
                <div className="relative z-10 ml-4 flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: stratum.color }}
                  />
                  <span
                    className="rounded border px-2 py-0.5 font-mono text-[11px] font-bold tracking-wide"
                    style={{
                      color: isLandedStratum ? "#0D1117" : stratum.color,
                      backgroundColor: isLandedStratum
                        ? stratum.color
                        : "#0D1117CC",
                      borderColor: `${stratum.color}88`,
                    }}
                  >
                    {stratum.label}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Centered Probe / Cursor Beacon */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-16 z-20 flex items-center"
          style={{ top: `${PROBE_Y}px`, transform: "translateY(-50%)" }}
        >
          {/* Laser Reticle Line */}
          <div
            className="h-px w-full opacity-55 transition-colors duration-150"
            style={{
              background: `linear-gradient(90deg, ${activeMeta.color} 0%, ${activeMeta.color}66 55%, transparent 100%)`,
            }}
          />
          {/* Probe Diamond & Velocity Trail */}
          <div className="absolute left-3 flex flex-col items-center">
            {!isMovingUp && !settled && (
              <div
                className="w-1 rounded-full transition-all duration-75"
                style={{
                  height: `${trailHeight}px`,
                  marginBottom: "2px",
                  background: `linear-gradient(to top, ${activeMeta.color}, transparent)`,
                  transform: `translateY(-${trailHeight / 2}px)`,
                }}
              />
            )}
            <div
              className="h-3.5 w-3.5 rotate-45 border-2 transition-colors duration-150"
              style={{
                borderColor: "#E6EDF3",
                backgroundColor: activeMeta.color,
                boxShadow: `0 0 14px ${activeMeta.color}`,
              }}
            />
            {isMovingUp && !settled && (
              <div
                className="w-1 rounded-full transition-all duration-75"
                style={{
                  height: `${trailHeight}px`,
                  marginTop: "2px",
                  background: `linear-gradient(to bottom, ${activeMeta.color}, transparent)`,
                  transform: `translateY(${trailHeight / 2}px)`,
                }}
              />
            )}
          </div>
        </div>

        {/* Top & Bottom Vignette Fade inside Shaft */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-10 bg-gradient-to-b from-[#090D13] to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-10 bg-gradient-to-t from-[#090D13] to-transparent"
        />

        {/* Live Depth & Score HUD Overlay (Right Side of Viewport) */}
        <div className="pointer-events-none absolute right-3 top-3 z-30 flex flex-col items-end gap-1.5 rounded-lg border border-[#30363D]/90 bg-[#0D1117]/90 px-3.5 py-2.5 backdrop-blur-sm">
          <div className="flex items-baseline gap-2.5 font-mono">
            <span className="text-[10px] uppercase tracking-widest text-[#8B949E]">
              DEPTH
            </span>
            <span
              className="text-2xl font-extrabold tabular-nums transition-colors duration-150"
              style={{ color: activeMeta.color }}
            >
              {displayDepth}m
            </span>
          </div>
          <div className="flex items-baseline gap-2 font-mono">
            <span className="text-[10px] uppercase tracking-widest text-[#8B949E]">
              SCORE
            </span>
            <span className="text-base font-bold tabular-nums text-[#E6EDF3]">
              +{displayPoints}
            </span>
          </div>
          <div
            className="mt-0.5 rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider"
            style={{
              color:
                trapBannerActive && !settled
                  ? "#0D1117"
                  : activeMeta.color,
              backgroundColor:
                trapBannerActive && !settled
                  ? "#D29922"
                  : activeMeta.bgTint,
              border: `1px solid ${activeMeta.borderTint}`,
            }}
          >
            {bannerText}
          </div>
        </div>
      </div>

      {/* Answer Summary Row */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {isMiss ? (
            <XCircle className="h-7 w-7 shrink-0 text-[#F85149]" />
          ) : isTrapSnapSettled ? (
            <AlertTriangle className="h-7 w-7 shrink-0 text-[#D29922]" />
          ) : (
            <CheckCircle2
              className="h-7 w-7 shrink-0 transition-colors duration-150"
              style={{ color: activeMeta.color }}
            />
          )}

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md px-2.5 py-0.5 font-mono text-xs font-bold uppercase tracking-wider ${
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
                {settled
                  ? isTrapSnapSettled
                    ? "TRAP DETECTED · HN BAIT"
                    : finalMeta.displayName
                  : activeMeta.displayName}
              </span>
              {!isMiss && round.rawInput && (
                <span className="font-mono text-xs text-[#8B949E]">
                  input: &quot;{round.rawInput}&quot;
                </span>
              )}
            </div>

            <h3 className="mt-1 font-mono text-xl font-bold text-[#E6EDF3] sm:text-2xl">
              {isMiss
                ? round.skipped
                  ? "Frame Skipped"
                  : "Timer Expired"
                : settled
                ? round.canonical
                : `Diving "${round.rawInput}"...`}
            </h3>
          </div>
        </div>
      </div>

      {/* Staged Post-Lock Explanation & Countdown */}
      <div
        className={`mt-4 transition-all duration-300 ${
          settled
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-1 opacity-25"
        }`}
      >
        <div className="rounded-lg border border-[#30363D] bg-[#0D1117] p-3.5">
          {settled ? (
            <p className="animate-slide-up text-sm leading-relaxed text-[#E6EDF3]">
              {round.explanation ||
                "No valid answer was locked before the stack frame unwound."}
            </p>
          ) : (
            <p className="font-mono text-xs text-[#8B949E]">
              Awaiting stack lock-in...
            </p>
          )}
        </div>

        <div className="mt-4 space-y-2">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0D1117]">
            <div
              className="h-full transition-[width] duration-75 ease-linear"
              style={{
                width: settled ? `${progress}%` : "100%",
                backgroundColor: activeMeta.color,
                opacity: settled ? 1 : 0.3,
              }}
            />
          </div>
          <div className="flex items-center justify-between font-mono text-xs text-[#8B949E]">
            <span>
              {settled
                ? `Locked at ${finalMeta.displayName} (${targetDepth}m)`
                : "Descending stack..."}
            </span>
            <span className="inline-flex items-center gap-1 text-[#E6EDF3]">
              {settled ? "Next Frame ↵" : "Click or press Enter to snap"}
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
