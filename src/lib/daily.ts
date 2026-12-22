import { PROMPTS, type PromptTrack, type TriviaPrompt } from "@/data/prompts";
import type { TierKey, TrackKey } from "@/lib/scoring";

export const DAILY_QUESTION_COUNT = 7;
export const QUESTION_TIME_SECONDS = 25;

export interface RoundRecord {
  promptId: string;
  topic: string;
  question: string;
  track: PromptTrack;
  rawInput: string;
  canonical: string | null;
  tier: TierKey;
  points: number;
  explanation: string | null;
  skipped?: boolean;
  timedOut?: boolean;
  layer?: 1 | 2 | 3 | "none";
}

export interface DailySessionState {
  utcDate: string;
  track: TrackKey;
  status: "idle" | "playing" | "completed";
  currentRoundIndex: number;
  rounds: RoundRecord[];
  totalScore: number;
  completedAt?: string;
}

export interface StreakState {
  currentStreak: number;
  bestStreak: number;
  lastCompletedUtcDate: string | null;
  gamesPlayed: number;
}

const STREAK_STORAGE_KEY = "cachemiss_streak";

export function getUtcDateString(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function fnv1aHash(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: T[], seedStr: string): T[] {
  const copy = [...items];
  const rand = mulberry32(fnv1aHash(seedStr));
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Deterministically selects 7 daily prompts based on UTC date (YYYY-MM-DD) and track.
 */
export function getDailyPrompts(
  utcDate: string,
  track: TrackKey
): TriviaPrompt[] {
  const webPrompts = PROMPTS.filter((p) => p.track === "web");
  const systemsPrompts = PROMPTS.filter((p) => p.track === "systems");
  const generalPrompts = PROMPTS.filter((p) => p.track === "general");

  if (track === "general") {
    return seededShuffle(generalPrompts, `${utcDate}:general`).slice(
      0,
      DAILY_QUESTION_COUNT
    );
  }

  if (track === "web") {
    return seededShuffle(webPrompts, `${utcDate}:web`).slice(
      0,
      DAILY_QUESTION_COUNT
    );
  }

  if (track === "systems") {
    return seededShuffle(systemsPrompts, `${utcDate}:systems`).slice(
      0,
      DAILY_QUESTION_COUNT
    );
  }

  // "all" / SWE Mixed: strictly combines web + systems (never general)
  const dayHash = fnv1aHash(`${utcDate}:all`);
  const webCount = dayHash % 2 === 0 ? 4 : 3;
  const systemsCount = DAILY_QUESTION_COUNT - webCount;

  const pickedWeb = seededShuffle(webPrompts, `${utcDate}:all:web`).slice(
    0,
    webCount
  );
  const pickedSystems = seededShuffle(
    systemsPrompts,
    `${utcDate}:all:systems`
  ).slice(0, systemsCount);

  return seededShuffle([...pickedWeb, ...pickedSystems], `${utcDate}:all:mix`);
}

export function getPromptById(promptId: string): TriviaPrompt | undefined {
  return PROMPTS.find((p) => p.id === promptId);
}

export function getDeepCutsForPrompt(promptId: string, count = 3) {
  const prompt = getPromptById(promptId);
  if (!prompt) return [];
  const deepAnswers = prompt.answers.filter(
    (a) => a.tier === "root_cause" || a.tier === "deep_cut"
  );
  // Sort root_cause first, then deep_cut
  const prioritized = [...deepAnswers].sort((a, b) => {
    if (a.tier === b.tier) return 0;
    return a.tier === "root_cause" ? -1 : 1;
  });
  return prioritized.slice(0, count);
}

export function getDailyStorageKey(utcDate: string, track: TrackKey): string {
  return `cachemiss_daily_${utcDate}_${track}`;
}

export function sanitizeDailySession(
  session: DailySessionState
): DailySessionState {
  const seen = new Set<string>();
  const dedupedRounds: RoundRecord[] = [];
  for (const round of session.rounds ?? []) {
    if (!round?.promptId || seen.has(round.promptId)) continue;
    seen.add(round.promptId);
    dedupedRounds.push(round);
    if (dedupedRounds.length >= DAILY_QUESTION_COUNT) break;
  }

  const totalScore = dedupedRounds.reduce((sum, r) => sum + r.points, 0);
  const completed = dedupedRounds.length >= DAILY_QUESTION_COUNT;

  return {
    ...session,
    rounds: dedupedRounds,
    totalScore,
    currentRoundIndex: completed
      ? DAILY_QUESTION_COUNT
      : Math.min(
          Math.max(0, dedupedRounds.length),
          DAILY_QUESTION_COUNT - 1
        ),
    status: completed
      ? "completed"
      : session.status === "completed"
      ? "playing"
      : session.status,
  };
}

export function loadDailySession(
  utcDate: string,
  track: TrackKey
): DailySessionState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(getDailyStorageKey(utcDate, track));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailySessionState;
    if (parsed.utcDate !== utcDate || parsed.track !== track) {
      return null;
    }
    const sanitized = sanitizeDailySession(parsed);
    if (sanitized.rounds.length !== (parsed.rounds?.length ?? 0)) {
      saveDailySession(sanitized);
    }
    return sanitized;
  } catch {
    return null;
  }
}

export function saveDailySession(session: DailySessionState): void {
  if (typeof window === "undefined") return;
  try {
    const clean = sanitizeDailySession(session);
    window.localStorage.setItem(
      getDailyStorageKey(clean.utcDate, clean.track),
      JSON.stringify(clean)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadStreak(): StreakState {
  const fallback: StreakState = {
    currentStreak: 0,
    bestStreak: 0,
    lastCompletedUtcDate: null,
    gamesPlayed: 0,
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(STREAK_STORAGE_KEY);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<StreakState>) };
  } catch {
    return fallback;
  }
}

function getPreviousUtcDate(utcDate: string): string {
  const [y, m, d] = utcDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return getUtcDateString(dt);
}

export function recordStreakCompletion(utcDate: string): StreakState {
  const current = loadStreak();
  if (current.lastCompletedUtcDate === utcDate) {
    return current;
  }

  const yesterday = getPreviousUtcDate(utcDate);
  const nextStreak =
    current.lastCompletedUtcDate === yesterday ? current.currentStreak + 1 : 1;

  const updated: StreakState = {
    currentStreak: nextStreak,
    bestStreak: Math.max(current.bestStreak, nextStreak),
    lastCompletedUtcDate: utcDate,
    gamesPlayed: current.gamesPlayed + 1,
  };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota errors
    }
  }
  return updated;
}
