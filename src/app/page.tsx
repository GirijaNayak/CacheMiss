"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Flame,
  Play,
  ShieldCheck,
  Terminal,
  Zap,
} from "lucide-react";
import { Header } from "@/components/Header";
import { HowToPlayModal } from "@/components/HowToPlayModal";
import { GameBoard } from "@/components/GameBoard";
import { RoundReveal } from "@/components/RoundReveal";
import { StackMeter } from "@/components/StackMeter";
import { SummaryScreen } from "@/components/SummaryScreen";
import {
  DAILY_QUESTION_COUNT,
  getDailyPrompts,
  getUtcDateString,
  loadDailySession,
  loadStreak,
  recordStreakCompletion,
  saveDailySession,
  type DailySessionState,
  type RoundRecord,
  type StreakState,
} from "@/lib/daily";
import {
  getDayNumber,
  getTierMeta,
  TRACK_LABELS,
  type TierKey,
  type TrackKey,
} from "@/lib/scoring";

const TRACK_DESCRIPTIONS: Record<TrackKey, string> = {
  all: "Web & Systems mix — pure software engineering.",
  web: "Frontend, HTTP, CSS, JS/TS tooling, Git & web security.",
  systems: "Algorithms, Linux CLI, databases, concurrency & cloud infra.",
  general: "Beginner-friendly CS & everyday tech.",
};

function createFreshSession(
  utcDate: string,
  track: TrackKey
): DailySessionState {
  return {
    utcDate,
    track,
    status: "idle",
    currentRoundIndex: 0,
    rounds: [],
    totalScore: 0,
  };
}

export default function HomePage() {
  const [mounted, setMounted] = useState(false);
  const [utcDate, setUtcDate] = useState(() => getUtcDateString());
  const [track, setTrack] = useState<TrackKey>("all");
  const [session, setSession] = useState<DailySessionState>(() =>
    createFreshSession(getUtcDateString(), "all")
  );
  const [streak, setStreak] = useState<StreakState>({
    currentStreak: 0,
    bestStreak: 0,
    lastCompletedUtcDate: null,
    gamesPlayed: 0,
  });
  const [pendingReveal, setPendingReveal] = useState<RoundRecord | null>(null);
  const [diveTier, setDiveTier] = useState<TierKey | null>(null);
  const [isDiving, setIsDiving] = useState(false);
  const [howToOpen, setHowToOpen] = useState(false);

  // Hydrate from localStorage on mount
  useEffect(() => {
    const todayUtc = getUtcDateString();
    setUtcDate(todayUtc);
    const saved = loadDailySession(todayUtc, "all");
    setSession(saved ?? createFreshSession(todayUtc, "all"));
    setStreak(loadStreak());
    setMounted(true);
  }, []);

  const dailyPrompts = useMemo(
    () => getDailyPrompts(utcDate, track),
    [utcDate, track]
  );

  const handleTrackChange = useCallback(
    (nextTrack: TrackKey) => {
      setTrack(nextTrack);
      setPendingReveal(null);
      setDiveTier(null);
      setIsDiving(false);
      const saved = loadDailySession(utcDate, nextTrack);
      setSession(saved ?? createFreshSession(utcDate, nextTrack));
    },
    [utcDate]
  );

  const handleBeginTrace = () => {
    setSession((prev) => {
      const next: DailySessionState = {
        ...prev,
        status: "playing",
      };
      saveDailySession(next);
      return next;
    });
  };

  const handleRoundComplete = useCallback((record: RoundRecord) => {
    setSession((prev) => {
      if (
        prev.rounds.some((r) => r.promptId === record.promptId) ||
        prev.rounds.length >= DAILY_QUESTION_COUNT
      ) {
        return prev;
      }
      const nextRounds = [...prev.rounds, record].slice(0, DAILY_QUESTION_COUNT);
      const nextScore = nextRounds.reduce((sum, r) => sum + r.points, 0);
      const next: DailySessionState = {
        ...prev,
        rounds: nextRounds,
        totalScore: nextScore,
      };
      saveDailySession(next);
      return next;
    });
    setPendingReveal(record);
    setDiveTier(record.tier === "miss" ? "miss" : null);
    setIsDiving(record.tier !== "miss");
  }, []);

  const handleDiveUpdate = useCallback(
    (tier: TierKey | null, descending: boolean) => {
      setDiveTier(tier);
      setIsDiving(descending);
    },
    []
  );

  const handleAdvanceFromReveal = useCallback(() => {
    setPendingReveal(null);
    setDiveTier(null);
    setIsDiving(false);
    setSession((prev) => {
      const nextIndex = Math.min(prev.rounds.length, DAILY_QUESTION_COUNT);
      if (nextIndex >= DAILY_QUESTION_COUNT) {
        const completed: DailySessionState = {
          ...prev,
          status: "completed",
          currentRoundIndex: DAILY_QUESTION_COUNT,
          completedAt: prev.completedAt ?? new Date().toISOString(),
        };
        saveDailySession(completed);
        const updatedStreak = recordStreakCompletion(prev.utcDate);
        setStreak(updatedStreak);
        return completed;
      }

      const next: DailySessionState = {
        ...prev,
        status: "playing",
        currentRoundIndex: nextIndex,
      };
      saveDailySession(next);
      return next;
    });
  }, []);

  const handleResetTrack = useCallback(() => {
    const fresh = createFreshSession(utcDate, track);
    saveDailySession(fresh);
    setPendingReveal(null);
    setDiveTier(null);
    setIsDiving(false);
    setSession(fresh);
  }, [track, utcDate]);

  const currentPrompt = dailyPrompts[session.currentRoundIndex];
  const dayNumber = getDayNumber(utcDate);
  const activeTier = pendingReveal ? diveTier ?? pendingReveal.tier : null;
  const landedTier = pendingReveal && !isDiving ? pendingReveal.tier : null;
  const completedTiers = session.rounds.map((r) => r.tier);
  const visibleRoundTiers =
    pendingReveal && isDiving ? completedTiers.slice(0, -1) : completedTiers;
  const activeGlowColor = activeTier ? getTierMeta(activeTier).color : null;

  return (
    <div
      className={`relative min-h-screen bg-[#0D1117] bg-terminal-grid text-[#E6EDF3] ${
        isDiving ? "bg-terminal-grid-diving" : ""
      }`}
    >
      {/* Subtle tier-tinted radial glow during Stack Dive */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 transition-opacity duration-500"
        style={{
          opacity: activeGlowColor ? 1 : 0,
          background: activeGlowColor
            ? `radial-gradient(ellipse at 50% 20%, ${activeGlowColor}1A 0%, transparent 65%)`
            : "none",
        }}
      />
      <Header
        selectedTrack={track}
        onSelectTrack={handleTrackChange}
        onOpenHowToPlay={() => setHowToOpen(true)}
        disableTrackSwitch={session.status === "playing" && !pendingReveal}
      />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        {!mounted ? (
          <div className="rounded-xl border border-[#30363D] bg-[#161B22] p-8 font-mono text-sm text-[#8B949E]">
            Initializing stack frame...
          </div>
        ) : session.status === "idle" ? (
          /* Landing Screen (Zero-Signup Entry) */
          <div className="mx-auto max-w-2xl">
            <div className="rounded-2xl border border-[#30363D] bg-[#161B22] p-6 shadow-2xl sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#30363D] bg-[#0D1117] px-3 py-1 font-mono text-xs text-[#8B949E]">
                  <Calendar className="h-3.5 w-3.5 text-[#58A6FF]" />
                  <span>
                    Daily Run #{dayNumber} • {utcDate} UTC
                  </span>
                </span>
                {streak.currentStreak > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#F0883E]/40 bg-[#F0883E]/10 px-3 py-1 font-mono text-xs font-semibold text-[#F0883E]">
                    <Flame className="h-3.5 w-3.5" />
                    <span>{streak.currentStreak} day streak</span>
                  </span>
                )}
              </div>

              <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-[#E6EDF3] sm:text-4xl">
                Cache<span className="root-cause-text-gradient">Miss</span>
              </h1>
              <p className="mt-2 font-mono text-sm font-semibold text-[#E6EDF3]">
                Common answers are hot in cache. Dig for the rare ones.
              </p>
              <p className="mt-3 text-base leading-relaxed text-[#8B949E]">
                {track === "general" ? (
                  <>
                    7 beginner-friendly CS &amp; everyday tech prompts. 25
                    seconds each. Everyone knows{" "}
                    <code className="rounded bg-[#0D1117] px-1.5 py-0.5 font-mono text-xs text-[#E6EDF3]">
                      Chrome
                    </code>{" "}
                    or{" "}
                    <code className="rounded bg-[#0D1117] px-1.5 py-0.5 font-mono text-xs text-[#E6EDF3]">
                      .pdf
                    </code>
                    — trigger a cache miss by pulling the rarest valid answer
                    before the clock runs dry.
                  </>
                ) : (
                  <>
                    7 engineering prompts. 25 seconds each. Everyone knows{" "}
                    <code className="rounded bg-[#0D1117] px-1.5 py-0.5 font-mono text-xs text-[#E6EDF3]">
                      Bubble Sort
                    </code>{" "}
                    or{" "}
                    <code className="rounded bg-[#0D1117] px-1.5 py-0.5 font-mono text-xs text-[#E6EDF3]">
                      404
                    </code>
                    — you score big by triggering a cache miss and pulling the
                    rarest valid answer before the clock runs dry.
                  </>
                )}
              </p>

              {/* Landing Track Selector */}
              <div className="mt-5 rounded-xl border border-[#30363D] bg-[#0D1117] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8B949E]">
                    Select Track
                  </span>
                  <span className="font-mono text-[11px] text-[#8B949E]">
                    {TRACK_DESCRIPTIONS[track]}
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(["all", "web", "systems", "general"] as TrackKey[]).map(
                    (t) => {
                      const active = track === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => handleTrackChange(t)}
                          className={`cursor-pointer rounded-lg border px-3 py-2 text-left font-mono text-xs transition-all ${
                            active
                              ? t === "general"
                                ? "border-[#3FB950]/60 bg-[#3FB950]/12 text-[#3FB950]"
                                : "border-[#58A6FF]/60 bg-[#58A6FF]/12 text-[#E6EDF3]"
                              : "border-[#30363D] bg-[#161B22] text-[#8B949E] hover:border-[#8B949E]/60 hover:text-[#E6EDF3]"
                          }`}
                        >
                          <div className="font-bold">{TRACK_LABELS[t]}</div>
                          <div className="mt-0.5 text-[10px] opacity-80">
                            {t === "general" ? "Beginner CS" : "SWE Track"}
                          </div>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* Quick Terminal Spec Strip */}
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-[#30363D] bg-[#0D1117] p-3">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-[#58A6FF]">
                    <Terminal className="h-3.5 w-3.5" />
                    <span>Track</span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-[#E6EDF3]">
                    {TRACK_LABELS[track]}
                  </p>
                </div>
                <div className="rounded-lg border border-[#30363D] bg-[#0D1117] p-3">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-[#3FB950]">
                    <Zap className="h-3.5 w-3.5" />
                    <span>Max Score</span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-[#E6EDF3]">
                    700 pts (7 × Root Cause)
                  </p>
                </div>
                <div className="rounded-lg border border-[#30363D] bg-[#0D1117] p-3">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-[#F0883E]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Typo-Tolerant</span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-[#E6EDF3]">
                    Exact + Fuzzy + AI Judge
                  </p>
                </div>
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={handleBeginTrace}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#E6EDF3] px-6 py-3 font-mono text-sm font-bold text-[#0D1117] shadow-lg transition-transform hover:scale-[1.01] active:scale-[0.99]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>
                    {session.rounds.length > 0
                      ? `Resume Daily Run (${session.rounds.length}/7)`
                      : "Start Daily Run"}
                  </span>
                </button>

                <span className="font-mono text-xs text-[#8B949E]">
                  No account required • Saved locally
                </span>
              </div>
            </div>
          </div>
        ) : session.status === "completed" ? (
          <SummaryScreen
            session={session}
            streak={streak}
            onSwitchTrack={handleTrackChange}
            onReplayPractice={handleResetTrack}
          />
        ) : (
          /* Active Gameplay Grid */
          <div className="grid gap-6 lg:grid-cols-[1fr_290px]">
            <div className="space-y-4">
              {pendingReveal ? (
                <RoundReveal
                  round={pendingReveal}
                  roundIndex={session.currentRoundIndex}
                  totalRounds={DAILY_QUESTION_COUNT}
                  onAdvance={handleAdvanceFromReveal}
                  onDiveUpdate={handleDiveUpdate}
                />
              ) : currentPrompt ? (
                <GameBoard
                  prompt={currentPrompt}
                  roundIndex={session.currentRoundIndex}
                  totalRounds={DAILY_QUESTION_COUNT}
                  totalScore={session.totalScore}
                  onRoundComplete={handleRoundComplete}
                />
              ) : null}

              {/* Mini Trace Breadcrumb */}
              {session.rounds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#30363D] bg-[#161B22] px-4 py-3">
                  <span className="font-mono text-xs text-[#8B949E]">
                    FRAMES:
                  </span>
                  {session.rounds.map((r, i) => {
                    const meta = getTierMeta(r.tier);
                    return (
                      <span
                        key={`${r.promptId}-${i}`}
                        title={`${r.topic}: ${r.canonical ?? "Miss"} (+${r.points})`}
                        className="inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px]"
                        style={{
                          color: meta.color,
                          backgroundColor: meta.bgTint,
                          borderColor: meta.borderTint,
                        }}
                      >
                        <span>#{i + 1}</span>
                        <span>+{r.points}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-4">
              <StackMeter
                activeTier={activeTier}
                activeDescentTier={diveTier}
                isDescending={isDiving}
                landedTier={landedTier}
                roundTiers={visibleRoundTiers}
              />

              <div className="rounded-xl border border-[#30363D] bg-[#161B22] p-4 font-mono text-xs text-[#8B949E]">
                <div className="flex items-center justify-between">
                  <span>DAY #{dayNumber}</span>
                  <span>{TRACK_LABELS[track]}</span>
                </div>
                <p className="mt-2 leading-relaxed">
                  {track === "general" ? (
                    <>
                      Tip: Cliché &quot;clever&quot; pulls like{" "}
                      <span className="text-[#D29922]">Vim</span> or{" "}
                      <span className="text-[#D29922]">TempleOS</span> are
                      trapped in{" "}
                      <span className="text-[#D29922]">HN Bait (15 pts)</span>.
                      Dig deeper!
                    </>
                  ) : (
                    <>
                      Tip: Classic memes like{" "}
                      <span className="text-[#D29922]">Bogosort</span> or{" "}
                      <span className="text-[#D29922]">418</span> are trapped in{" "}
                      <span className="text-[#D29922]">HN Bait (15 pts)</span>.
                      Dig deeper!
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>
        )}
      </main>

      <HowToPlayModal isOpen={howToOpen} onClose={() => setHowToOpen(false)} />
    </div>
  );
}
