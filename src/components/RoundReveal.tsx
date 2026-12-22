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
import {
  formatHexAddress,
  formatStackBytes,
  getTierMeta,
  ORDERED_TIERS,
  type TierKey,
} from "@/lib/scoring";
import {
  playDiveStart,
  playLayerPing,
  playLockChime,
  playTrapBoing,
} from "@/lib/sound";

interface RoundRevealProps {
  round: RoundRecord;
  roundIndex: number;
  totalRounds: number;
  onAdvance: () => void;
  onCameraUpdate: (state: {
    bytes: number;
    velocity: number;
    activeTier: TierKey | null;
    isDiving: boolean;
    trapActive: boolean;
    lockBurst: boolean;
  }) => void;
}

const POST_LOCK_AUTO_ADVANCE_MS = 2600;
const TRAP_PEAK_BYTES = 0x0b80; // 2,944 B inside Assembly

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

function bytesToTier(bytes: number): TierKey | null {
  if (bytes < 120) return null;
  if (bytes < 320) return "common";
  if (bytes < 640) return "hn_bait";
  if (bytes < 1480) return "uncommon";
  if (bytes < 2560) return "rare";
  if (bytes < 3584) return "deep_cut";
  return "root_cause";
}

function getStratumStatus(
  bytes: number,
  targetTier: TierKey,
  inTrapPhase: boolean,
  settled: boolean
): string {
  if (targetTier === "miss") {
    return "STACK OVERFLOW / TIMEOUT";
  }
  if (inTrapPhase) {
    return "! HN BAIT TRAP — REJECTING CLICHÉ !";
  }
  if (settled) {
    return `LOCKED // ${getTierMeta(targetTier).displayName.toUpperCase()}`;
  }
  if (bytes < 320) return "BREAKING SURFACE / UI...";
  if (bytes < 640) return "PASSING HN BAIT...";
  if (bytes < 1480) return "TRACING MIDDLEWARE...";
  if (bytes < 2560) return "ENTERING KERNEL...";
  if (bytes < 3584) return "SCANNING ASSEMBLY...";
  return "REACHING ROOT CAUSE...";
}

function getTargetDurationMs(tier: TierKey, reducedMotion: boolean): number {
  if (tier === "miss") return 380;
  if (reducedMotion) {
    switch (tier) {
      case "common":
        return 550;
      case "hn_bait":
      case "uncommon":
        return 680;
      case "rare":
        return 780;
      case "deep_cut":
      case "root_cause":
        return 880;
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
  onCameraUpdate,
}: RoundRevealProps) {
  const isMiss = round.tier === "miss";
  const finalMeta = getTierMeta(round.tier);
  const targetBytes = finalMeta.addressBytes;

  const [bytes, setBytes] = useState(0);
  const [trapPhase, setTrapPhase] = useState(false);
  const [settled, setSettled] = useState(false);
  const [progress, setProgress] = useState(100);

  const settledRef = useRef(false);
  const hasAdvancedRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastTierRef = useRef<TierKey | null>(null);
  const lastBytesRef = useRef(0);
  const trapBoingPlayedRef = useRef(false);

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
    setBytes(targetBytes);
    setTrapPhase(round.tier === "hn_bait");
    setSettled(true);
    playLockChime(round.tier);
    onCameraUpdate({
      bytes: targetBytes,
      velocity: 0,
      activeTier: round.tier,
      isDiving: false,
      trapActive: false,
      lockBurst: !isMiss,
    });
  }, [isMiss, onCameraUpdate, round.tier, targetBytes]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    settledRef.current = false;
    hasAdvancedRef.current = false;
    trapBoingPlayedRef.current = false;
    lastBytesRef.current = 0;
    lastTierRef.current = isMiss ? "miss" : null;
    setBytes(0);
    setTrapPhase(false);
    setSettled(false);

    if (isMiss) {
      onCameraUpdate({
        bytes: 0,
        velocity: 0,
        activeTier: "miss",
        isDiving: false,
        trapActive: false,
        lockBurst: false,
      });
      const missTimer = window.setTimeout(() => {
        snapToSettled();
      }, 380);
      return () => window.clearTimeout(missTimer);
    }

    playDiveStart();
    onCameraUpdate({
      bytes: 0,
      velocity: 0,
      activeTier: null,
      isDiving: true,
      trapActive: false,
      lockBurst: false,
    });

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

      let nextBytes = targetBytes;
      let isTrapActive = false;

      if (round.tier === "hn_bait" && !prefersReduced) {
        if (elapsed < 950) {
          nextBytes = TRAP_PEAK_BYTES * easeInOutCubic(elapsed / 950);
        } else if (elapsed < 1130) {
          nextBytes = TRAP_PEAK_BYTES;
          isTrapActive = true;
          if (!trapBoingPlayedRef.current) {
            trapBoingPlayedRef.current = true;
            playTrapBoing();
          }
        } else {
          const p = Math.min(1, (elapsed - 1130) / 570);
          nextBytes =
            TRAP_PEAK_BYTES + (targetBytes - TRAP_PEAK_BYTES) * easeOutBack(p);
          isTrapActive = true;
        }
      } else {
        const p = Math.min(1, elapsed / totalDuration);
        nextBytes = targetBytes * easeOutCubic(p);
      }

      const vel = (nextBytes - lastBytesRef.current) / dtSec;
      lastBytesRef.current = nextBytes;

      setBytes(nextBytes);
      setTrapPhase(isTrapActive);

      const crossedTier = bytesToTier(nextBytes);
      if (crossedTier !== lastTierRef.current) {
        lastTierRef.current = crossedTier;
        if (crossedTier && !isTrapActive) {
          const tierIdx = ORDERED_TIERS.findIndex((t) => t.key === crossedTier);
          if (tierIdx >= 0) playLayerPing(tierIdx);
        }
      }

      onCameraUpdate({
        bytes: nextBytes,
        velocity: vel,
        activeTier: isTrapActive ? "hn_bait" : crossedTier,
        isDiving: true,
        trapActive: isTrapActive,
        lockBurst: false,
      });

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
  }, [isMiss, onCameraUpdate, round.tier, snapToSettled, targetBytes]);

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

  const handleInteract = () => {
    if (!settled) {
      snapToSettled();
      return;
    }
    triggerAdvance();
  };

  const displayBytes = Math.max(0, Math.round(bytes));
  const displayHex = formatHexAddress(displayBytes);
  const displayPoints = settled
    ? round.points
    : Math.min(100, Math.max(0, Math.round((displayBytes / 4096) * 100)));
  const activeTierKey: TierKey = settled
    ? round.tier
    : trapPhase
    ? "hn_bait"
    : bytesToTier(displayBytes) ?? (isMiss ? "miss" : "common");
  const activeMeta = getTierMeta(activeTierKey);
  const statusBanner = getStratumStatus(
    displayBytes,
    round.tier,
    trapPhase && !settled,
    settled
  );

  if (!settled) {
    return (
      <div
        onClick={handleInteract}
        role="button"
        tabIndex={0}
        className="flex min-h-[calc(100vh-96px)] w-full cursor-pointer flex-col items-center justify-between py-4"
      >
        <div className="pixel-panel-lg flex flex-col items-center bg-[#070b14]/84 px-6 py-4 backdrop-blur-sm">
          <div className="font-pixel text-[11px] uppercase tracking-widest text-[#94A3B8]">
            FRAME {roundIndex + 1} / {totalRounds} • TRACING
          </div>
          <div className="mt-2 flex items-baseline gap-5">
            <span
              className="font-pixel text-3xl font-bold tabular-nums sm:text-5xl"
              style={{ color: activeMeta.color }}
            >
              {displayHex}
            </span>
            <span className="font-pixel text-2xl font-bold tabular-nums text-[#E6EDF3]">
              +{displayPoints}
            </span>
          </div>
          <div
            className="mt-2.5 rounded-[2px] border px-3 py-1 font-pixel text-xs font-bold uppercase tracking-wider"
            style={{
              color: trapPhase ? "#070b14" : activeMeta.color,
              backgroundColor: trapPhase ? "#F59E0B" : activeMeta.bgTint,
              borderColor: activeMeta.color,
            }}
          >
            {statusBanner}
          </div>
        </div>

        <div className="pixel-panel inline-flex items-center gap-2 bg-[#070b14]/80 px-3 py-1.5 font-pixel text-[10px] text-[#94A3B8]">
          <FastForward className="h-3 w-3 text-[#38BDF8]" />
          <span>PRESS ENTER OR CLICK TO SNAP</span>
        </div>
      </div>
    );
  }

  const isTrapSettled = round.tier === "hn_bait";
  const isRootCause = round.tier === "root_cause";

  return (
    <div
      onClick={handleInteract}
      role="button"
      tabIndex={0}
      className="flex min-h-[calc(100vh-96px)] w-full cursor-pointer flex-col justify-end pb-4 sm:pb-6"
    >
      <div
        className={`pixel-panel-lg mx-auto w-full max-w-2xl bg-[#0a101d]/92 p-5 backdrop-blur-md sm:p-6 ${
          isMiss
            ? "animate-miss-glitch"
            : isRootCause
            ? "animate-root-pulse animate-impact-shake"
            : isTrapSettled
            ? "animate-trap-snap"
            : "animate-slide-up"
        }`}
        style={{ borderColor: finalMeta.color }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-pixel text-[11px] text-[#94A3B8]">
              FRAME {roundIndex + 1}/{totalRounds} LOCKED
            </span>
            {round.layer === 2 && (
              <span className="rounded-[2px] border border-[#334155] bg-[#070b14] px-2 py-0.5 font-pixel text-[9px] text-[#94A3B8]">
                FUZZY
              </span>
            )}
            {round.layer === 3 && (
              <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#F97316]/60 bg-[#F97316]/15 px-2 py-0.5 font-pixel text-[9px] text-[#F97316]">
                <Sparkles className="h-2.5 w-2.5" />
                AI VERIFIED
              </span>
            )}
          </div>

          <div className="flex items-baseline gap-3 font-pixel">
            <span className="text-xs text-[#94A3B8]">
              {finalMeta.hexAddress} ({formatStackBytes(finalMeta.addressBytes)})
            </span>
            <span
              className="text-xl font-bold"
              style={{ color: finalMeta.color }}
            >
              +{round.points} PTS
            </span>
          </div>
        </div>

        {/* Tier Badge + Canonical Answer */}
        <div className="mt-3.5 flex items-center gap-3">
          {isMiss ? (
            <XCircle className="h-7 w-7 shrink-0 text-[#EF4444]" />
          ) : isTrapSettled ? (
            <AlertTriangle className="h-7 w-7 shrink-0 text-[#F59E0B]" />
          ) : (
            <CheckCircle2
              className="h-7 w-7 shrink-0"
              style={{ color: finalMeta.color }}
            />
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-[2px] px-2.5 py-0.5 font-pixel text-[11px] font-bold uppercase ${
                  isRootCause ? "root-cause-gradient text-[#070b14]" : ""
                }`}
                style={
                  isRootCause
                    ? undefined
                    : {
                        color: finalMeta.color,
                        backgroundColor: finalMeta.bgTint,
                        border: `1px solid ${finalMeta.color}`,
                      }
                }
              >
                {isTrapSettled ? "TRAP DETECTED · HN BAIT" : finalMeta.displayName}
              </span>
              {!isMiss && round.rawInput && (
                <span className="font-mono text-xs text-[#94A3B8]">
                  typed: &quot;{round.rawInput}&quot;
                </span>
              )}
            </div>

            <h3 className="font-display mt-1 truncate text-2xl font-bold text-[#E6EDF3]">
              {isMiss
                ? round.skipped
                  ? "Frame Skipped"
                  : "Timer Expired"
                : round.canonical}
            </h3>
          </div>
        </div>

        {/* 1-Sentence Technical Explanation */}
        <div className="mt-3.5 rounded-[2px] border border-[#1e293b] bg-[#070b14]/90 p-3">
          <p className="font-mono text-xs leading-relaxed text-[#E2E8F0] sm:text-sm">
            {round.explanation ||
              "No valid answer was locked before the 25-second clock expired."}
          </p>
        </div>

        {/* Auto-Advance Bar + NEXT FRAME Button */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="h-2 min-w-[140px] flex-1 overflow-hidden border border-[#1e293b] bg-[#070b14]">
            <div
              className="h-full transition-[width] duration-75 ease-linear"
              style={{
                width: `${progress}%`,
                backgroundColor: finalMeta.color,
              }}
            />
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerAdvance();
            }}
            className="pixel-btn inline-flex cursor-pointer items-center gap-1.5 bg-[#E6EDF3] px-3.5 py-1.5 font-pixel text-[11px] font-bold text-[#070b14]"
          >
            <span>NEXT FRAME ↵</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
