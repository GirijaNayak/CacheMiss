"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HelpCircle, Swords, Terminal, Volume2, VolumeX } from "lucide-react";
import { QUESTION_TIME_SECONDS, type RoundRecord } from "@/lib/daily";
import {
  formatStackBytes,
  getTierMeta,
  getTotalStackBytes,
  type TrackKey,
} from "@/lib/scoring";
import { isMuted, toggleMuted } from "@/lib/sound";

interface HeaderProps {
  selectedTrack?: TrackKey;
  onSelectTrack?: (track: TrackKey) => void;
  onOpenHowToPlay: () => void;
  disableTrackSwitch?: boolean;
  rounds?: RoundRecord[];
  currentRoundIndex?: number;
  totalRounds?: number;
  totalScore?: number;
  timeRemainingSec?: number | null;
  isGameActive?: boolean;
}

const TRACKS: TrackKey[] = ["all", "web", "systems", "general"];

const TRACK_SHORT_LABELS: Record<TrackKey, string> = {
  all: "ALL SWE",
  web: "WEB",
  systems: "SYS",
  general: "GEN CS",
};

const TRACK_TOOLTIPS: Record<TrackKey, string> = {
  all: "All SWE (Web & Systems mix)",
  web: "Web & Frontend",
  systems: "Systems & Infra",
  general: "General CS (Beginner-friendly CS & everyday tech)",
};

function OscilloscopeTimer({
  timeRemainingSec,
  active,
}: {
  timeRemainingSec: number | null;
  active: boolean;
}) {
  const sec = timeRemainingSec ?? QUESTION_TIME_SECONDS;
  const isCritical = active && sec < 5;
  const isLow = active && sec >= 5 && sec < 10;
  const strokeColor = !active
    ? "#38BDF8"
    : isCritical
    ? "#EF4444"
    : isLow
    ? "#F59E0B"
    : "#22C55E";

  // Speed up beat period as timer drops
  const beatDuration = !active ? "2.4s" : isCritical ? "0.45s" : isLow ? "0.8s" : "1.3s";

  return (
    <div
      className={`flex items-center gap-2 rounded-sm border-2 bg-[#0a101d]/90 px-2 py-1 shadow-[2px_2px_0_#000] ${
        isCritical ? "animate-pulse" : ""
      }`}
      style={{ borderColor: strokeColor }}
      title="Frame Countdown Timer"
    >
      <svg
        width="44"
        height="18"
        viewBox="0 0 44 18"
        className="overflow-visible"
        aria-hidden="true"
      >
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinecap="square"
          strokeLinejoin="miter"
          points={
            active
              ? "0,9 10,9 14,3 18,15 22,2 26,16 30,9 44,9"
              : "0,9 14,9 18,7 22,11 26,9 44,9"
          }
          style={{
            strokeDasharray: "64",
            animation: `oscPulse ${beatDuration} linear infinite`,
          }}
        />
        <style>{`
          @keyframes oscPulse {
            0% { stroke-dashoffset: 64; }
            100% { stroke-dashoffset: 0; }
          }
        `}</style>
      </svg>
      <span
        className="font-pixel min-w-[2.4ch] text-right text-xs font-bold tabular-nums"
        style={{ color: strokeColor }}
      >
        {active ? `${Math.ceil(sec)}s` : `${QUESTION_TIME_SECONDS}s`}
      </span>
    </div>
  );
}

export function Header({
  selectedTrack = "all",
  onSelectTrack,
  onOpenHowToPlay,
  disableTrackSwitch = false,
  rounds = [],
  currentRoundIndex = 0,
  totalRounds = 7,
  totalScore = 0,
  timeRemainingSec = null,
  isGameActive = false,
}: HeaderProps) {
  const pathname = usePathname();
  const isMultiplayer = pathname?.startsWith("/multiplayer");
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setMuted(isMuted());
  }, []);

  const handleToggleMute = () => {
    setMuted(toggleMuted());
  };

  const totalStackBytes = getTotalStackBytes(rounds.map((r) => r.tier));

  return (
    <header className="sticky top-0 z-40 border-b-2 border-[#1e293b] bg-[#070b14]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-5">
        {/* Left: Pixel Brand + Compact Track Pills */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <Link
            href="/"
            className="group flex items-center gap-2 text-[#E6EDF3] transition-opacity hover:opacity-90"
          >
            {/* Tiny 8-bit Chip Icon */}
            <span className="pixel-pip flex h-7 w-7 shrink-0 items-center justify-center bg-[#0f172a]">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <rect x="4" y="4" width="8" height="8" fill="#38BDF8" />
                <rect x="6" y="6" width="4" height="4" fill="#070b14" />
                <rect x="6" y="1" width="1" height="3" fill="#F97316" />
                <rect x="9" y="1" width="1" height="3" fill="#F97316" />
                <rect x="6" y="12" width="1" height="3" fill="#F97316" />
                <rect x="9" y="12" width="1" height="3" fill="#F97316" />
                <rect x="1" y="6" width="3" height="1" fill="#F97316" />
                <rect x="1" y="9" width="3" height="1" fill="#F97316" />
                <rect x="12" y="6" width="3" height="1" fill="#F97316" />
                <rect x="12" y="9" width="3" height="1" fill="#F97316" />
              </svg>
            </span>
            <span className="font-pixel text-sm font-bold tracking-tight sm:text-base">
              Cache<span className="root-cause-text-gradient">Miss</span>
            </span>
          </Link>

          {!isMultiplayer && onSelectTrack && (
            <div
              className="hidden items-center gap-1 rounded-sm border-2 border-[#1e293b] bg-[#0a101d] p-0.5 md:flex"
              role="tablist"
              aria-label="Track selector"
            >
              {TRACKS.map((track) => {
                const active = selectedTrack === track;
                return (
                  <button
                    key={track}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    disabled={disableTrackSwitch && !active}
                    onClick={() => onSelectTrack(track)}
                    title={
                      disableTrackSwitch && !active
                        ? "Finish or reset current run to switch tracks"
                        : TRACK_TOOLTIPS[track]
                    }
                    className={`font-pixel whitespace-nowrap rounded-[1px] px-2 py-1 text-[10px] font-bold transition-colors ${
                      active
                        ? track === "general"
                          ? "bg-[#22C55E] text-[#070b14]"
                          : "bg-[#38BDF8] text-[#070b14]"
                        : disableTrackSwitch
                        ? "cursor-not-allowed text-[#475569]"
                        : "cursor-pointer text-[#94A3B8] hover:text-[#E6EDF3]"
                    }`}
                  >
                    {TRACK_SHORT_LABELS[track]}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Center: 7 Chunky Pixel-Bordered Frame Progress Squares */}
        {!isMultiplayer && (
          <div
            className="flex items-center gap-1.5"
            aria-label="Round progress"
          >
            {Array.from({ length: totalRounds }).map((_, idx) => {
              const completed = rounds[idx];
              const isCurrent = !completed && idx === currentRoundIndex && isGameActive;
              const meta = completed ? getTierMeta(completed.tier) : null;

              return (
                <div
                  key={idx}
                  title={
                    completed
                      ? `#${idx + 1}: ${
                          completed.canonical ?? "Syntax Error"
                        } (${meta?.displayName}, +${completed.points})`
                      : isCurrent
                      ? `Frame ${idx + 1} (Active)`
                      : `Frame ${idx + 1}`
                  }
                  className={`pixel-pip flex h-5 w-5 items-center justify-center font-pixel text-[9px] font-bold transition-all sm:h-6 sm:w-6 ${
                    isCurrent ? "animate-pulse ring-1 ring-[#38BDF8]" : ""
                  }`}
                  style={{
                    backgroundColor: meta ? meta.color : "#0a101d",
                    borderColor: meta
                      ? "#000000"
                      : isCurrent
                      ? "#38BDF8"
                      : "#334155",
                    color: meta ? "#070b14" : isCurrent ? "#38BDF8" : "#475569",
                  }}
                >
                  {completed ? (completed.tier === "miss" ? "×" : idx + 1) : idx + 1}
                </div>
              );
            })}
          </div>
        )}

        {/* Right: Oscilloscope Timer, Depth/Score Counters, Action Icons */}
        <div className="flex items-center gap-2">
          {!isMultiplayer && (
            <>
              <OscilloscopeTimer
                timeRemainingSec={timeRemainingSec}
                active={isGameActive}
              />

              <div className="hidden items-center gap-2.5 rounded-sm border-2 border-[#1e293b] bg-[#0a101d]/90 px-2.5 py-1 shadow-[2px_2px_0_#000] lg:flex">
                <div className="font-pixel text-[10px] text-[#94A3B8]">
                  STACK{" "}
                  <span className="text-[#38BDF8] tabular-nums">
                    {formatStackBytes(totalStackBytes)}
                  </span>
                </div>
                <span className="h-3 w-0.5 bg-[#1e293b]" />
                <div className="font-pixel text-[10px] text-[#94A3B8]">
                  SCORE{" "}
                  <span className="text-[#FACC15] tabular-nums">
                    {totalScore}
                  </span>
                </div>
              </div>
            </>
          )}

          {isMultiplayer ? (
            <Link
              href="/"
              title="Back to Daily Run"
              className="pixel-btn inline-flex items-center gap-1.5 bg-[#11192c] px-2.5 py-1.5 font-pixel text-[10px] font-bold text-[#E6EDF3]"
            >
              <Terminal className="h-3.5 w-3.5 text-[#F97316]" />
              <span className="hidden sm:inline">DAILY</span>
            </Link>
          ) : (
            <Link
              href="/multiplayer"
              title="Merge Conflict Multiplayer"
              className="pixel-btn inline-flex items-center gap-1.5 bg-[#11192c] px-2.5 py-1.5 font-pixel text-[10px] font-bold text-[#38BDF8]"
            >
              <Swords className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">VERSUS</span>
            </Link>
          )}

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
            title={muted ? "Sound: OFF (Click to enable)" : "Sound: ON (Click to mute)"}
            className="pixel-btn inline-flex h-8 w-8 cursor-pointer items-center justify-center bg-[#11192c] text-[#94A3B8] hover:text-[#E6EDF3]"
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-[#EF4444]" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-[#22C55E]" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenHowToPlay}
            aria-label="How to play"
            title="How to Play"
            className="pixel-btn inline-flex h-8 w-8 cursor-pointer items-center justify-center bg-[#11192c] font-pixel text-xs font-bold text-[#94A3B8] hover:text-[#E6EDF3]"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Mobile Track Switcher Strip (below 768px where desktop md:flex hides) */}
      {!isMultiplayer && onSelectTrack && (
        <div className="flex items-center justify-center gap-1 border-t border-[#1e293b] bg-[#070b14]/90 px-3 py-1.5 md:hidden">
          {TRACKS.map((track) => {
            const active = selectedTrack === track;
            return (
              <button
                key={track}
                type="button"
                disabled={disableTrackSwitch && !active}
                onClick={() => onSelectTrack(track)}
                className={`font-pixel whitespace-nowrap rounded-[1px] px-2 py-0.5 text-[10px] font-bold ${
                  active
                    ? track === "general"
                      ? "bg-[#22C55E] text-[#070b14]"
                      : "bg-[#38BDF8] text-[#070b14]"
                    : disableTrackSwitch
                    ? "text-[#475569]"
                    : "text-[#94A3B8]"
                }`}
              >
                {TRACK_SHORT_LABELS[track]}
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
}
