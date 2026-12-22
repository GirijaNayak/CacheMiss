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
  getDayNumber,
  getDepthRank,
  getTierMeta,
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
      // Expand the first prompt's Deep Cuts drawer by default so users discover it immediately
      const firstId = session.rounds[0]?.promptId;
      return firstId ? { [firstId]: true } : {};
    }
  );

  const dayNumber = getDayNumber(session.utcDate);
  const rank = getDepthRank(session.totalScore);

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
      // Fallback copy via textarea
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
    <div className="animate-slide-up space-y-6">
      {/* Hero Summary Card */}
      <section className="rounded-xl border border-[#30363D] bg-[#161B22] p-6 shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#30363D] pb-5">
          <div>
            <div className="flex items-center gap-2 font-mono text-xs text-[#8B949E]">
              <span>CacheMiss #{dayNumber}</span>
              <span>•</span>
              <span>{session.utcDate} UTC</span>
              <span>•</span>
              <span className="text-[#58A6FF]">
                {TRACK_LABELS[session.track]}
              </span>
            </div>
            <h2 className="mt-2 flex items-center gap-2.5 text-2xl font-bold text-[#E6EDF3] sm:text-3xl">
              <Trophy className="h-7 w-7 text-[#F0883E]" />
              <span>Daily Run Complete</span>
            </h2>
            <p
              className="mt-1 font-mono text-sm font-semibold"
              style={{ color: rank.color }}
            >
              {rank.title}{" "}
              <span className="font-normal text-[#8B949E]">
                — {rank.subtitle}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-5">
            <div className="text-right">
              <div className="font-mono text-3xl font-extrabold text-[#E6EDF3] sm:text-4xl">
                {session.totalScore}
                <span className="text-lg font-normal text-[#8B949E]">
                  /700
                </span>
              </div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#8B949E]">
                Total Score
              </div>
            </div>

            <div className="rounded-lg border border-[#30363D] bg-[#0D1117] px-3.5 py-2 text-center">
              <div className="flex items-center justify-center gap-1 font-mono text-xl font-bold text-[#F0883E]">
                <Flame className="h-4 w-4" />
                <span>{streak.currentStreak}</span>
              </div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#8B949E]">
                Day Streak
              </div>
            </div>
          </div>
        </div>

        {/* Emoji Grid Preview + Share & Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 rounded-lg border border-[#30363D] bg-[#0D1117] px-3.5 py-2">
            <span className="font-mono text-xs text-[#8B949E]">RUN:</span>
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
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#E6EDF3] px-4 py-2 font-mono text-xs font-bold text-[#0D1117] transition-opacity hover:opacity-90"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#16A34A]" />
                  <span>Copied Grid!</span>
                </>
              ) : (
                <>
                  <Share2 className="h-4 w-4" />
                  <span>Share Result</span>
                </>
              )}
            </button>

            <Link
              href="/multiplayer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#30363D] bg-[#0D1117] px-3.5 py-2 font-mono text-xs font-semibold text-[#58A6FF] transition-colors hover:border-[#58A6FF]/60"
            >
              <Swords className="h-3.5 w-3.5" />
              <span>Merge Conflict</span>
            </Link>

            <button
              type="button"
              onClick={onReplayPractice}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#30363D] bg-[#0D1117] px-3 py-2 font-mono text-xs text-[#8B949E] transition-colors hover:text-[#E6EDF3]"
              title="Reset today's local run for this track"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Track</span>
            </button>
          </div>
        </div>

        {/* Try other tracks */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#30363D]/70 pt-4 font-mono text-xs text-[#8B949E]">
          <span>Switch daily track:</span>
          {otherTracks.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onSwitchTrack(t)}
              className="cursor-pointer rounded border border-[#30363D] bg-[#0D1117] px-2.5 py-1 text-[#E6EDF3] transition-colors hover:border-[#58A6FF]"
            >
              {TRACK_LABELS[t]}
            </button>
          ))}
        </div>
      </section>

      {/* Round-by-Round Breakdown + Deep Cuts You Missed */}
      <section className="rounded-xl border border-[#30363D] bg-[#161B22] p-6 shadow-xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-mono text-base font-bold text-[#E6EDF3]">
              Stack Breakdown &amp; Deep Cuts You Missed
            </h3>
            <p className="text-xs text-[#8B949E]">
              Expand any frame to inspect 3 high-value Assembly / Root Cause
              answers.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {session.rounds.map((round, idx) => {
            const tierMeta = getTierMeta(round.tier);
            const isOpen = Boolean(openDrawerIds[round.promptId]);
            const deepCuts = getDeepCutsForPrompt(round.promptId, 3);

            return (
              <div
                key={`${round.promptId}-${idx}`}
                className="overflow-hidden rounded-lg border border-[#30363D] bg-[#0D1117]"
              >
                <button
                  type="button"
                  onClick={() => toggleDrawer(round.promptId)}
                  aria-expanded={isOpen}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 p-4 text-left transition-colors hover:bg-[#161B22]/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-[#8B949E]">
                        #{idx + 1}
                      </span>
                      <span className="text-sm font-semibold text-[#E6EDF3]">
                        {round.question}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-xs">
                      <span
                        className="rounded px-2 py-0.5 font-semibold"
                        style={{
                          color: tierMeta.color,
                          backgroundColor: tierMeta.bgTint,
                          border: `1px solid ${tierMeta.borderTint}`,
                        }}
                      >
                        {tierMeta.displayName}
                      </span>
                      <span className="text-[#E6EDF3]">
                        {round.canonical ? round.canonical : "No valid answer"}
                      </span>
                      {round.rawInput &&
                        round.canonical &&
                        round.rawInput.toLowerCase() !==
                          round.canonical.toLowerCase() && (
                          <span className="text-[#8B949E]">
                            (typed: &quot;{round.rawInput}&quot;)
                          </span>
                        )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <span
                      className="font-mono text-sm font-bold"
                      style={{ color: tierMeta.color }}
                    >
                      +{round.points}
                    </span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 text-[#8B949E]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#8B949E]" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-[#30363D] bg-[#161B22]/50 px-4 py-3.5">
                    <div className="mb-2.5 flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#F0883E]">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Deep Cuts You Missed</span>
                    </div>
                    <div className="space-y-2.5">
                      {deepCuts.map((dc) => {
                        const dcMeta = getTierMeta(dc.tier);
                        return (
                          <div
                            key={dc.canonical}
                            className="rounded-md border border-[#30363D] bg-[#0D1117] p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-xs font-bold text-[#E6EDF3]">
                                {dc.canonical}
                              </span>
                              <span
                                className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold"
                                style={{
                                  color: dcMeta.color,
                                  backgroundColor: dcMeta.bgTint,
                                  border: `1px solid ${dcMeta.borderTint}`,
                                }}
                              >
                                {dcMeta.displayName} • +{dcMeta.points}
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-[#8B949E]">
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
