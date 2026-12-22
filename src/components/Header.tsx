"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HelpCircle, Layers, Swords, Terminal } from "lucide-react";
import { TRACK_LABELS, type TrackKey } from "@/lib/scoring";

interface HeaderProps {
  selectedTrack?: TrackKey;
  onSelectTrack?: (track: TrackKey) => void;
  onOpenHowToPlay: () => void;
  disableTrackSwitch?: boolean;
}

const TRACKS: TrackKey[] = ["all", "web", "systems"];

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
              Stack<span className="root-cause-text-gradient">Trace</span>
            </span>
            <span className="hidden font-mono text-[10px] uppercase tracking-widest text-[#8B949E] sm:block">
              prod://daily-trivia
            </span>
          </div>
        </Link>

        {/* Track Selector (visible on Daily Trace home) */}
        {!isMultiplayer && onSelectTrack && (
          <div
            className="flex items-center rounded-lg border border-[#30363D] bg-[#161B22] p-1"
            role="tablist"
            aria-label="Track selector"
          >
            <Layers className="ml-2 mr-1.5 hidden h-3.5 w-3.5 text-[#8B949E] sm:block" />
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
                      ? "Finish or reset current trace to switch tracks"
                      : TRACK_LABELS[track]
                  }
                  className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-all ${
                    active
                      ? "bg-[#21262D] text-[#E6EDF3] shadow-sm ring-1 ring-[#30363D]"
                      : disableTrackSwitch
                      ? "cursor-not-allowed text-[#8B949E]/40"
                      : "cursor-pointer text-[#8B949E] hover:text-[#E6EDF3]"
                  }`}
                >
                  {track === "all"
                    ? "All"
                    : track === "web"
                    ? "Web"
                    : "Systems"}
                </button>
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
              <span>Daily Trace</span>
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
