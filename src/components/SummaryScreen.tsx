"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  RotateCcw,
  Share2,
  Sparkles,
  Swords,
  Trophy,
} from "lucide-react";
import {
  getDeepCutsForPrompt,
  type DailySessionState,
  type StreakState,
} from "@/lib/daily";
import {
  formatShareText,
  formatStackBytes,
  getDayNumber,
  getDepthRank,
  getMaxHexAddress,
  getTierMeta,
  getTotalStackBytes,
  TRACK_LABELS,
  type TrackKey,
} from "@/lib/scoring";

interface SummaryScreenProps {
  session: DailySessionState;
  streak: StreakState;
  onSwitchTrack: (track: TrackKey) => void;
  onReplayPractice: () => void;
}

export function SummaryScreen({
  session,
  streak,
  onSwitchTrack,
  onReplayPractice,
}: SummaryScreenProps) {
  const [copied, setCopied] = useState(false);
  const [openDrawerIds, setOpenDrawerIds] = useState<Record<string, boolean>>(
    () => {
      const firstId = session.rounds[0]?.promptId;
      return firstId ? { [firstId]: true } : {};
    }
  );

  const dayNumber = getDayNumber(session.utcDate);
  const rank = getDepthRank(session.totalScore);
  const tiers = session.rounds.map((r) => r.tier);
  const totalStackBytes = getTotalStackBytes(tiers);
  const maxHexAddr = getMaxHexAddress(tiers);

  const toggleDrawer = (promptId: string) => {
    setOpenDrawerIds((prev) => ({
      ...prev,
      [promptId]: !prev[promptId],
    }));
  };

  const handleShare = async () => {
    const shareUrl =
      typeof window !== "undefined" ? window.location.origin : undefined;
    const text = formatShareText({
      utcDate: session.utcDate,
      track: session.track,
      totalScore: session.totalScore,
      tiers: session.rounds.map((r) => r.tier),
      url: shareUrl,
    });

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  const otherTracks = (["all", "web", "systems", "general"] as TrackKey[]).filter(
    (t) => t !== session.track
  );

  return (
    <div className="animate-slide-up space-y-5">
      {/* Hero Summary Card */}
      <section className="pixel-panel-lg bg-[#0a101d]/92 p-5 backdrop-blur-md sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#1e293b] pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 font-pixel text-[10px] text-[#94A3B8]">
              <span>CACHEMISS #{dayNumber}</span>
              <span>•</span>
              <span>{session.utcDate} UTC</span>
              <span>•</span>
              <span className="text-[#38BDF8]">
                {TRACK_LABELS[session.track]}
              </span>
            </div>
            <h2 className="font-pixel mt-2 flex items-center gap-2.5 text-xl font-bold text-[#E6EDF3] sm:text-2xl">
              <Trophy className="h-6 w-6 text-[#FACC15]" />
              <span>DAILY RUN COMPLETE</span>
            </h2>
            <p
              className="mt-1.5 font-mono text-xs font-semibold sm:text-sm"
              style={{ color: rank.color }}
            >
              {rank.title}{" "}
              <span className="font-normal text-[#94A3B8]">
                — {rank.subtitle}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="pixel-panel bg-[#070b14] px-3.5 py-2 text-right">
              <div className="font-pixel text-2xl font-bold text-[#FACC15]">
                {session.totalScore}
                <span className="text-xs font-normal text-[#94A3B8]">
                  /700
                </span>
              </div>
              <div className="font-pixel text-[9px] text-[#38BDF8]">
                {formatStackBytes(totalStackBytes)} STACK DEPTH • MAX {maxHexAddr}
              </div>
            </div>

            <div className="pixel-panel bg-[#070b14] px-3.5 py-2 text-center">
              <div className="flex items-center justify-center gap-1 font-pixel text-xl font-bold text-[#F97316]">
                <Flame className="h-4 w-4" />
                <span>{streak.currentStreak}</span>
              </div>
              <div className="font-pixel text-[9px] text-[#94A3B8]">
                STREAK
              </div>
            </div>
          </div>
        </div>

        {/* Emoji Grid Preview + Share & Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="pixel-panel flex items-center gap-2 bg-[#070b14] px-3.5 py-2">
            <span className="font-pixel text-[10px] text-[#94A3B8]">RUN:</span>
            <span
              className="text-lg tracking-widest"
              aria-label="Emoji score grid"
            >
              {session.rounds.map((r) => getTierMeta(r.tier).emoji).join("")}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleShare}
              className="pixel-btn inline-flex cursor-pointer items-center gap-2 bg-[#E6EDF3] px-4 py-2 font-pixel text-[11px] font-bold text-[#070b14]"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#16A34A]" />
                  <span>COPIED GRID!</span>
                </>
              ) : (
                <>
                  <Share2 className="h-4 w-4" />
                  <span>SHARE RESULT</span>
                </>
              )}
            </button>

            <Link
              href="/multiplayer"
              className="pixel-btn inline-flex items-center gap-1.5 bg-[#11192c] px-3.5 py-2 font-pixel text-[11px] font-bold text-[#38BDF8]"
            >
              <Swords className="h-3.5 w-3.5" />
              <span>MERGE CONFLICT</span>
            </Link>

            <button
              type="button"
              onClick={onReplayPractice}
              className="pixel-btn inline-flex cursor-pointer items-center gap-1.5 bg-[#11192c] px-3 py-2 font-pixel text-[10px] text-[#94A3B8] hover:text-[#E6EDF3]"
              title="Reset today's local run for this track"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>RESET</span>
            </button>
          </div>
        </div>

        {/* Try other tracks */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t-2 border-[#1e293b] pt-4 font-pixel text-[10px] text-[#94A3B8]">
          <span>SWITCH TRACK:</span>
          {otherTracks.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onSwitchTrack(t)}
              className="pixel-btn cursor-pointer bg-[#11192c] px-2.5 py-1 text-[#E6EDF3]"
            >
              {TRACK_LABELS[t]}
            </button>
          ))}
        </div>
      </section>

      {/* Round-by-Round Breakdown + Deep Cuts You Missed */}
      <section className="pixel-panel-lg bg-[#0a101d]/92 p-5 backdrop-blur-md sm:p-6">
        <div className="mb-4">
          <h3 className="font-pixel text-sm font-bold text-[#E6EDF3] sm:text-base">
            STACK BREAKDOWN &amp; DEEP CUTS YOU MISSED
          </h3>
          <p className="mt-1 font-mono text-xs text-[#94A3B8]">
            Expand any frame to inspect 3 high-value Assembly / Root Cause
            answers.
          </p>
        </div>

        <div className="space-y-3">
          {session.rounds.map((round, idx) => {
            const tierMeta = getTierMeta(round.tier);
            const isOpen = Boolean(openDrawerIds[round.promptId]);
            const deepCuts = getDeepCutsForPrompt(round.promptId, 3);

            return (
              <div
                key={`${round.promptId}-${idx}`}
                className="pixel-panel overflow-hidden bg-[#070b14]/95"
              >
                <button
                  type="button"
                  onClick={() => toggleDrawer(round.promptId)}
                  aria-expanded={isOpen}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 p-3.5 text-left transition-colors hover:bg-[#11192c]/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-pixel text-[11px] text-[#94A3B8]">
                        #{idx + 1}
                      </span>
                      <span className="font-display text-sm font-bold text-[#E6EDF3]">
                        {round.question}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-xs">
                      <span
                        className="rounded-[2px] px-2 py-0.5 font-pixel text-[10px] font-bold"
                        style={{
                          color: tierMeta.color,
                          backgroundColor: tierMeta.bgTint,
                          border: `1px solid ${tierMeta.borderTint}`,
                        }}
                      >
                        {tierMeta.displayName}
                      </span>
                      <span className="font-semibold text-[#E6EDF3]">
                        {round.canonical ? round.canonical : "No valid answer"}
                      </span>
                      {round.rawInput &&
                        round.canonical &&
                        round.rawInput.toLowerCase() !==
                          round.canonical.toLowerCase() && (
                          <span className="text-[#94A3B8]">
                            (typed: &quot;{round.rawInput}&quot;)
                          </span>
                        )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <span
                      className="font-pixel text-sm font-bold"
                      style={{ color: tierMeta.color }}
                    >
                      +{round.points}
                    </span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 text-[#94A3B8]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#94A3B8]" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t-2 border-[#1e293b] bg-[#0a101d]/80 px-4 py-3.5">
                    <div className="mb-2.5 flex items-center gap-1.5 font-pixel text-[10px] font-bold uppercase tracking-wider text-[#F97316]">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>DEEP CUTS YOU MISSED</span>
                    </div>
                    <div className="space-y-2">
                      {deepCuts.map((dc) => {
                        const dcMeta = getTierMeta(dc.tier);
                        return (
                          <div
                            key={dc.canonical}
                            className="rounded-[2px] border border-[#1e293b] bg-[#070b14] p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-xs font-bold text-[#E6EDF3]">
                                {dc.canonical}
                              </span>
                              <span
                                className="rounded-[2px] px-2 py-0.5 font-pixel text-[9px] font-bold"
                                style={{
                                  color: dcMeta.color,
                                  backgroundColor: dcMeta.bgTint,
                                  border: `1px solid ${dcMeta.borderTint}`,
                                }}
                              >
                                {dcMeta.displayName} • +{dcMeta.points}
                              </span>
                            </div>
                            <p className="mt-1 font-mono text-xs leading-relaxed text-[#94A3B8]">
                              {dc.explanation}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
