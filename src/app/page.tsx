"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Calendar, Flame, Play, ShieldCheck, Zap } from "lucide-react";
import { GameBoard } from "@/components/GameBoard";
import { Header } from "@/components/Header";
import { HowToPlayModal } from "@/components/HowToPlayModal";
import { RoundReveal } from "@/components/RoundReveal";
import { StackWorldCanvas, type WorldMode } from "@/components/StackWorldCanvas";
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
  TRACK_LABELS,
  type TierKey,
  type TrackKey,
} from "@/lib/scoring";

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

const TRACK_DESCRIPTIONS: Record<TrackKey, string> = {
  all: "Web & Systems mix — pure software engineering.",
  web: "Frontend, HTTP, CSS, JS/TS tooling, Git & web security.",
  systems: "Algorithms, Linux CLI, databases, concurrency & cloud infra.",
  general: "Beginner-friendly CS & everyday tech.",
};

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
  const [howToOpen, setHowToOpen] = useState(false);
  const [timeRemainingSec, setTimeRemainingSec] = useState<number | null>(null);

  // Living StackWorldCanvas state
  const [cameraDepthMeters, setCameraDepthMeters] = useState(0);
  const [diveVelocity, setDiveVelocity] = useState(0);
  const [diveActiveTier, setDiveActiveTier] = useState<TierKey | null>(null);
  const [isDiving, setIsDiving] = useState(false);
  const [trapActive, setTrapActive] = useState(false);
  const [typingPulseKey, setTypingPulseKey] = useState(0);
  const [errorPulseKey, setErrorPulseKey] = useState(0);
  const [lockBurstKey, setLockBurstKey] = useState(0);

  const returnRafRef = useRef<number | null>(null);
  const cameraDepthRef = useRef(0);
  cameraDepthRef.current = cameraDepthMeters;

  useEffect(() => {
    const todayUtc = getUtcDateString();
    setUtcDate(todayUtc);
    const saved = loadDailySession(todayUtc, "all");
    setSession(saved ?? createFreshSession(todayUtc, "all"));
    setStreak(loadStreak());
    setMounted(true);

    return () => {
      if (returnRafRef.current !== null) {
        window.cancelAnimationFrame(returnRafRef.current);
      }
    };
  }, []);

  const cancelReturnAnimation = useCallback(() => {
    if (returnRafRef.current !== null) {
      window.cancelAnimationFrame(returnRafRef.current);
      returnRafRef.current = null;
    }
  }, []);

  const animateCameraBackToSurface = useCallback(() => {
    cancelReturnAnimation();
    const startDepth = cameraDepthRef.current;
    if (startDepth <= 1) {
      setCameraDepthMeters(0);
      setDiveVelocity(0);
      setDiveActiveTier(null);
      return;
    }

    const duration = 360;
    const startTime = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const nextDepth = startDepth * (1 - eased);
      setCameraDepthMeters(nextDepth);
      setDiveVelocity(-startDepth / (duration / 1000));
      if (p < 1) {
        returnRafRef.current = window.requestAnimationFrame(tick);
      } else {
        returnRafRef.current = null;
        setCameraDepthMeters(0);
        setDiveVelocity(0);
        setDiveActiveTier(null);
      }
    };
    returnRafRef.current = window.requestAnimationFrame(tick);
  }, [cancelReturnAnimation]);

  const dailyPrompts = useMemo(
    () => getDailyPrompts(utcDate, track),
    [utcDate, track]
  );

  const handleTrackChange = useCallback(
    (nextTrack: TrackKey) => {
      cancelReturnAnimation();
      setTrack(nextTrack);
      setPendingReveal(null);
      setCameraDepthMeters(0);
      setDiveVelocity(0);
      setDiveActiveTier(null);
      setIsDiving(false);
      setTrapActive(false);
      setTimeRemainingSec(null);
      const saved = loadDailySession(utcDate, nextTrack);
      setSession(saved ?? createFreshSession(utcDate, nextTrack));
    },
    [cancelReturnAnimation, utcDate]
  );

  const handleBeginDive = () => {
    cancelReturnAnimation();
    setCameraDepthMeters(0);
    setSession((prev) => {
      const next: DailySessionState = {
        ...prev,
        status: "playing",
      };
      saveDailySession(next);
      return next;
    });
  };

  const handleRoundComplete = useCallback(
    (record: RoundRecord) => {
      cancelReturnAnimation();
      setSession((prev) => {
        if (
          prev.rounds.some((r) => r.promptId === record.promptId) ||
          prev.rounds.length >= DAILY_QUESTION_COUNT
        ) {
          return prev;
        }
        const nextRounds = [...prev.rounds, record].slice(
          0,
          DAILY_QUESTION_COUNT
        );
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
    },
    [cancelReturnAnimation]
  );

  const handleCameraUpdate = useCallback(
    (cam: {
      depthMeters: number;
      velocity: number;
      activeTier: TierKey | null;
      isDiving: boolean;
      trapActive: boolean;
      lockBurst: boolean;
    }) => {
      setCameraDepthMeters(cam.depthMeters);
      setDiveVelocity(cam.velocity);
      setDiveActiveTier(cam.activeTier);
      setIsDiving(cam.isDiving);
      setTrapActive(cam.trapActive);
      if (cam.lockBurst) {
        setLockBurstKey((k) => k + 1);
      }
    },
    []
  );

  const handleAdvanceFromReveal = useCallback(() => {
    setPendingReveal(null);
    setIsDiving(false);
    setTrapActive(false);
    setTimeRemainingSec(null);
    animateCameraBackToSurface();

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
  }, [animateCameraBackToSurface]);

  const handleResetTrack = useCallback(() => {
    cancelReturnAnimation();
    const fresh = createFreshSession(utcDate, track);
    saveDailySession(fresh);
    setPendingReveal(null);
    setCameraDepthMeters(0);
    setDiveVelocity(0);
    setDiveActiveTier(null);
    setIsDiving(false);
    setTrapActive(false);
    setTimeRemainingSec(null);
    setSession(fresh);
  }, [cancelReturnAnimation, track, utcDate]);

  const currentPrompt = dailyPrompts[session.currentRoundIndex];
  const dayNumber = getDayNumber(utcDate);

  const worldMode: WorldMode = !mounted
    ? "idle"
    : session.status === "completed"
    ? "dimmed"
    : pendingReveal
    ? isDiving
      ? "diving"
      : "locked"
    : session.status === "playing"
    ? "prompt"
    : "idle";

  const isGameActive = session.status === "playing" && !pendingReveal;

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden text-[#E6EDF3]">
      {/* Full-bleed 60fps Pixel-Art World Canvas */}
      <StackWorldCanvas
        cameraDepthMeters={cameraDepthMeters}
        diveVelocity={diveVelocity}
        mode={worldMode}
        activeTier={diveActiveTier}
        typingPulseKey={typingPulseKey}
        errorPulseKey={errorPulseKey}
        lockBurstKey={lockBurstKey}
        trapActive={trapActive}
      />

      {/* Foreground HUD & Play Layer */}
      <div className="relative z-10 flex min-h-screen flex-col">
        <Header
          selectedTrack={track}
          onSelectTrack={handleTrackChange}
          onOpenHowToPlay={() => setHowToOpen(true)}
          disableTrackSwitch={session.status === "playing" && !pendingReveal}
          rounds={session.rounds}
          currentRoundIndex={session.currentRoundIndex}
          totalRounds={DAILY_QUESTION_COUNT}
          totalScore={session.totalScore}
          timeRemainingSec={timeRemainingSec}
          isGameActive={isGameActive}
        />

        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-5 sm:px-6">
          {!mounted ? (
            <div className="m-auto pixel-panel bg-[#0a101d]/90 px-6 py-4 font-pixel text-xs text-[#38BDF8]">
              BOOTING CACHEMISS KERNEL...
            </div>
          ) : session.status === "idle" ? (
            /* Floating Arcade Hero directly over the live 0m Pixel Horizon */
            <div className="mx-auto my-auto flex w-full max-w-2xl flex-col items-center text-center">
              <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
                <span className="pixel-panel inline-flex items-center gap-1.5 bg-[#0a101d]/90 px-3 py-1 font-pixel text-[10px] text-[#38BDF8]">
                  <Calendar className="h-3 w-3" />
                  <span>
                    DAILY RUN #{dayNumber} • {utcDate} UTC
                  </span>
                </span>
                {streak.currentStreak > 0 && (
                  <span className="pixel-panel inline-flex items-center gap-1 bg-[#1f1205]/90 px-3 py-1 font-pixel text-[10px] text-[#F97316]">
                    <Flame className="h-3 w-3" />
                    <span>{streak.currentStreak} DAY STREAK</span>
                  </span>
                )}
              </div>

              <h1 className="font-pixel text-4xl font-bold tracking-tight drop-shadow-[4px_4px_0_#000] sm:text-6xl">
                Cache<span className="root-cause-text-gradient">Miss</span>
              </h1>
              <p className="font-display mt-3 max-w-xl text-base font-bold text-[#E6EDF3] drop-shadow-[2px_2px_0_#000] sm:text-lg">
                Common answers stay on the surface. Rarer answers dive deeper.
              </p>

              {/* Compact Translucent Track Selector */}
              <div className="pixel-panel-lg mt-5 w-full bg-[#0a101d]/86 p-4 backdrop-blur-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-pixel text-[10px] uppercase tracking-wider text-[#94A3B8]">
                    SELECT TRACK
                  </span>
                  <span className="font-mono text-xs text-[#94A3B8]">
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
                          className={`pixel-btn cursor-pointer px-2.5 py-2 text-left font-pixel text-[11px] font-bold transition-colors ${
                            active
                              ? t === "general"
                                ? "bg-[#22C55E] text-[#070b14]"
                                : "bg-[#38BDF8] text-[#070b14]"
                              : "bg-[#11192c] text-[#94A3B8] hover:text-[#E6EDF3]"
                          }`}
                        >
                          <div>{TRACK_LABELS[t]}</div>
                          <div className="mt-0.5 font-mono text-[10px] opacity-80">
                            {t === "general" ? "Beginner CS" : "SWE Track"}
                          </div>
                        </button>
                      );
                    }
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#1e293b] pt-4">
                  <button
                    type="button"
                    onClick={handleBeginDive}
                    className="pixel-btn inline-flex cursor-pointer items-center gap-2 bg-[#FF4D6D] px-6 py-3 font-pixel text-sm font-bold text-white"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>
                      {session.rounds.length > 0
                        ? `RESUME DIVE (${session.rounds.length}/7)`
                        : "BEGIN DIVE"}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-[#94A3B8]">
                    <span className="inline-flex items-center gap-1">
                      <Zap className="h-3.5 w-3.5 text-[#FACC15]" />
                      700 MAX PTS
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#22C55E]" />
                      TYPO-TOLERANT
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : session.status === "completed" ? (
            <div className="mx-auto w-full max-w-3xl py-2">
              <SummaryScreen
                session={session}
                streak={streak}
                onSwitchTrack={handleTrackChange}
                onReplayPractice={handleResetTrack}
              />
            </div>
          ) : pendingReveal ? (
            <RoundReveal
              round={pendingReveal}
              roundIndex={session.currentRoundIndex}
              totalRounds={DAILY_QUESTION_COUNT}
              onAdvance={handleAdvanceFromReveal}
              onCameraUpdate={handleCameraUpdate}
            />
          ) : currentPrompt ? (
            <div className="mt-4 sm:mt-8">
              <GameBoard
                prompt={currentPrompt}
                roundIndex={session.currentRoundIndex}
                totalRounds={DAILY_QUESTION_COUNT}
                onRoundComplete={handleRoundComplete}
                onTimeUpdate={setTimeRemainingSec}
                onTypingPulse={() => setTypingPulseKey((k) => k + 1)}
                onErrorPulse={() => setErrorPulseKey((k) => k + 1)}
              />
            </div>
          ) : null}
        </main>
      </div>

      <HowToPlayModal isOpen={howToOpen} onClose={() => setHowToOpen(false)} />
    </div>
  );
}
