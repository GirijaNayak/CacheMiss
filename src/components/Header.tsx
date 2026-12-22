"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HelpCircle, Layers, Swords, Terminal } from "lucide-react";
import { type TrackKey } from "@/lib/scoring";

interface HeaderProps {
  selectedTrack?: TrackKey;
  onSelectTrack?: (track: TrackKey) => void;
  onOpenHowToPlay: () => void;
  disableTrackSwitch?: boolean;
}

const TRACKS: TrackKey[] = ["all", "web", "systems", "general"];

const TRACK_SHORT_LABELS: Record<TrackKey, string> = {
  all: "All SWE",
  web: "Web",
  systems: "Systems",
  general: "General CS",
};

const TRACK_TOOLTIPS: Record<TrackKey, string> = {
  all: "All SWE (Web & Systems mix)",
  web: "Web & Frontend",
  systems: "Systems & Infra",
  general: "General CS (Beginner-friendly CS & everyday tech)",
};

export function Header({
  selectedTrack = "all",
  onSelectTrack,
  onOpenHowToPlay,
  disableTrackSwitch = false,
}: HeaderProps) {
  const pathname = usePathname();
  const isMultiplayer = pathname?.startsWith("/multiplayer");

  return (
    <header className="sticky top-0 z-30 border-b border-[#30363D] bg-[#0D1117]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-[#E6EDF3] transition-opacity hover:opacity-90"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-md border border-[#30363D] bg-[#161B22] text-[#F0883E] shadow-inner">
            <Terminal className="h-4 w-4" />
          </span>
          <div className="flex flex-col">
            <span className="font-mono text-base font-bold tracking-tight">
              Cache<span className="root-cause-text-gradient">Miss</span>
            </span>
            <span className="hidden font-mono text-[10px] uppercase tracking-widest text-[#8B949E] sm:block">
              prod://daily-trivia
            </span>
          </div>
        </Link>

        {/* Track Selector (visible on Daily Run home) */}
        {!isMultiplayer && onSelectTrack && (
          <div
            className="flex max-w-full items-center overflow-x-auto rounded-lg border border-[#30363D] bg-[#161B22] p-1"
            role="tablist"
            aria-label="Track selector"
          >
            <Layers className="ml-2 mr-1.5 hidden h-3.5 w-3.5 shrink-0 text-[#8B949E] sm:block" />
            {TRACKS.map((track) => {
              const active = selectedTrack === track;
              return (
                <div key={track} className="flex items-center">
                  {track === "general" && (
                    <span
                      aria-hidden="true"
                      className="mx-1 h-4 w-px bg-[#30363D]"
                    />
                  )}
                  <button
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
                    className={`whitespace-nowrap rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-all sm:px-2.5 sm:text-xs ${
                      active
                        ? track === "general"
                          ? "bg-[#3FB950]/15 text-[#3FB950] shadow-sm ring-1 ring-[#3FB950]/40"
                          : "bg-[#21262D] text-[#E6EDF3] shadow-sm ring-1 ring-[#30363D]"
                        : disableTrackSwitch
                        ? "cursor-not-allowed text-[#8B949E]/40"
                        : "cursor-pointer text-[#8B949E] hover:text-[#E6EDF3]"
                    }`}
                  >
                    {TRACK_SHORT_LABELS[track]}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {isMultiplayer ? (
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#30363D] bg-[#161B22] px-3 py-1.5 font-mono text-xs font-medium text-[#E6EDF3] transition-colors hover:border-[#58A6FF]/60 hover:bg-[#1C2128]"
            >
              <Terminal className="h-3.5 w-3.5 text-[#F0883E]" />
              <span>Daily Run</span>
            </Link>
          ) : (
            <Link
              href="/multiplayer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#30363D] bg-[#161B22] px-3 py-1.5 font-mono text-xs font-medium text-[#E6EDF3] transition-colors hover:border-[#58A6FF]/60 hover:bg-[#1C2128]"
            >
              <Swords className="h-3.5 w-3.5 text-[#58A6FF]" />
              <span>Multiplayer</span>
            </Link>
          )}

          <button
            type="button"
            onClick={onOpenHowToPlay}
            aria-label="How to play"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#30363D] bg-[#161B22] px-2.5 py-1.5 font-mono text-xs font-medium text-[#8B949E] transition-colors hover:border-[#8B949E]/60 hover:text-[#E6EDF3]"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">How to Play</span>
          </button>
        </div>
      </div>
    </header>
  );
}
