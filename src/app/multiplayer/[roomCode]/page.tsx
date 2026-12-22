"use client";

import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  CornerDownLeft,
  Crown,
  Heart,
  Loader2,
  Play,
  RotateCcw,
  Swords,
  Timer,
  Users,
} from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { Header } from "@/components/Header";
import { HowToPlayModal } from "@/components/HowToPlayModal";
import { PROMPTS } from "@/data/prompts";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import type { ValidationResult } from "@/lib/validator";

interface PlayerState {
  id: string;
  name: string;
  lives: number;
  isBot?: boolean;
}

interface UsedAnswer {
  canonical: string;
  playerName: string;
}

type MultiplayerDeck = "swe" | "general";

interface RoomGameState {
  phase: "waiting" | "playing" | "finished";
  deck: MultiplayerDeck;
  promptIndex: number;
  players: PlayerState[];
  activePlayerIndex: number;
  usedAnswers: UsedAnswer[];
  turnDeadlineMs: number;
  winnerName: string | null;
  lastEvent: string;
}

const TURN_SECONDS = 15;
const STARTING_LIVES = 3;

function createPlayerId(): string {
  return `p_${Math.random().toString(36).slice(2, 10)}`;
}

export default function MultiplayerRoomPage({
  params,
}: {
  params: Promise<{ roomCode: string }>;
}) {
  const { roomCode: rawRoomCode } = use(params);
  const roomCode = rawRoomCode.toUpperCase();
  const searchParams = useSearchParams();
  const queryDeck = searchParams.get("deck") === "general" ? "general" : null;

  const [howToOpen, setHowToOpen] = useState(false);
  const [playerId] = useState(() => createPlayerId());
  const [playerName, setPlayerName] = useState("Engineer");
  const [isHost, setIsHost] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [gameState, setGameState] = useState<RoomGameState>(() => ({
    phase: "waiting",
    deck: queryDeck ?? "swe",
    promptIndex: 0,
    players: [],
    activePlayerIndex: 0,
    usedAnswers: [],
    turnDeadlineMs: 0,
    winnerName: null,
    lastEvent: "Waiting for players to join...",
  }));

  const [input, setInput] = useState("");
  const [isValidating, setIsValidating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const channelRef = useRef<RealtimeChannel | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  // Read player name, host flag, and deck preference from sessionStorage / query
  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedName =
      window.sessionStorage.getItem("cachemiss_mp_name") ||
      `Dev_${playerId.slice(-4)}`;
    const hostFlag =
      window.sessionStorage.getItem(`cachemiss_mp_host_${roomCode}`) === "1";
    const storedDeck = window.sessionStorage.getItem(
      `cachemiss_mp_deck_${roomCode}`
    );
    const resolvedDeck: MultiplayerDeck =
      queryDeck ?? (storedDeck === "general" ? "general" : "swe");

    setPlayerName(savedName);
    setIsHost(hostFlag);

    setGameState((prev) => ({
      ...prev,
      deck: prev.phase === "waiting" ? resolvedDeck : prev.deck,
      players: !isSupabaseConfigured
        ? [{ id: playerId, name: savedName, lives: STARTING_LIVES }]
        : prev.players,
    }));
  }, [playerId, queryDeck, roomCode]);

  const broadcastState = useCallback((next: RoomGameState) => {
    setGameState(next);
    if (channelRef.current) {
      void channelRef.current.send({
        type: "broadcast",
        event: "state_sync",
        payload: next,
      });
    }
  }, []);

  // Connect to Supabase Realtime channel room:<ROOMCODE>
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) return;

    const channel = client.channel(`room:${roomCode}`, {
      config: {
        presence: { key: playerId },
        broadcast: { self: false },
      },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        const presenceState = channel.presenceState<{
          id: string;
          name: string;
        }>();
        const presentPlayers: PlayerState[] = [];
        Object.values(presenceState).forEach((entries) => {
          const entry = entries[0];
          if (entry) {
            const existing = gameStateRef.current.players.find(
              (p) => p.id === entry.id
            );
            presentPlayers.push({
              id: entry.id,
              name: entry.name,
              lives: existing ? existing.lives : STARTING_LIVES,
            });
          }
        });

        setGameState((prev) => {
          if (prev.phase !== "waiting") return prev;
          return {
            ...prev,
            players: presentPlayers.slice(0, 8),
          };
        });
      })
      .on("broadcast", { event: "state_sync" }, ({ payload }) => {
        const incoming = payload as RoomGameState;
        setGameState(incoming);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          const savedName =
            typeof window !== "undefined"
              ? window.sessionStorage.getItem("cachemiss_mp_name") || playerName
              : playerName;
          await channel.track({ id: playerId, name: savedName });
        }
      });

    channelRef.current = channel;
    return () => {
      void client.removeChannel(channel);
      channelRef.current = null;
    };
  }, [playerId, playerName, roomCode]);

  // Smooth tick for turn countdown
  useEffect(() => {
    if (gameState.phase !== "playing") return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 100);
    return () => window.clearInterval(id);
  }, [gameState.phase]);

  const deckPrompts = useMemo(
    () =>
      PROMPTS.filter((p) =>
        gameState.deck === "general"
          ? p.track === "general"
          : p.track !== "general"
      ),
    [gameState.deck]
  );

  const currentPrompt = useMemo(
    () => deckPrompts[gameState.promptIndex % deckPrompts.length],
    [deckPrompts, gameState.promptIndex]
  );

  const activePlayer = gameState.players[gameState.activePlayerIndex];
  const isMyTurn =
    gameState.phase === "playing" && activePlayer?.id === playerId;

  // Focus input when it becomes my turn
  useEffect(() => {
    if (isMyTurn) {
      setFeedback(null);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isMyTurn, gameState.activePlayerIndex, gameState.promptIndex]);

  const getNextAliveIndex = useCallback(
    (players: PlayerState[], fromIndex: number): number => {
      for (let offset = 1; offset <= players.length; offset++) {
        const idx = (fromIndex + offset) % players.length;
        if (players[idx].lives > 0) return idx;
      }
      return 0;
    },
    []
  );

  const handleTurnTimeout = useCallback(() => {
    const prev = gameStateRef.current;
    if (prev.phase !== "playing") return;
    const timedOutPlayer = prev.players[prev.activePlayerIndex];
    if (!timedOutPlayer) return;

    const updatedPlayers = prev.players.map((p, idx) =>
      idx === prev.activePlayerIndex
        ? { ...p, lives: Math.max(0, p.lives - 1) }
        : p
    );

    const alive = updatedPlayers.filter((p) => p.lives > 0);
    if (alive.length <= 1) {
      broadcastState({
        ...prev,
        players: updatedPlayers,
        phase: "finished",
        winnerName: alive[0]?.name ?? timedOutPlayer.name,
        lastEvent: `${timedOutPlayer.name} timed out! ${alive[0]?.name ?? "Nobody"} wins Merge Conflict!`,
      });
      return;
    }

    const nextIdx = getNextAliveIndex(updatedPlayers, prev.activePlayerIndex);
    const deckCount = PROMPTS.filter((p) =>
      prev.deck === "general" ? p.track === "general" : p.track !== "general"
    ).length;
    const nextPromptIdx = (prev.promptIndex + 1) % Math.max(1, deckCount);
    broadcastState({
      ...prev,
      players: updatedPlayers,
      activePlayerIndex: nextIdx,
      promptIndex: nextPromptIdx,
      usedAnswers: [],
      turnDeadlineMs: Date.now() + TURN_SECONDS * 1000,
      lastEvent: `${timedOutPlayer.name} ran out of time (-1 life). Rotating to a fresh prompt!`,
    });
  }, [broadcastState, getNextAliveIndex]);

  // Trigger timeout when active player's clock hits 0 (host or active client drives it)
  useEffect(() => {
    if (gameState.phase !== "playing" || !gameState.turnDeadlineMs) return;
    if (nowMs >= gameState.turnDeadlineMs) {
      if (isHost || isMyTurn || !isSupabaseConfigured) {
        handleTurnTimeout();
      }
    }
  }, [
    gameState.phase,
    gameState.turnDeadlineMs,
    handleTurnTimeout,
    isHost,
    isMyTurn,
    nowMs,
  ]);

  // Local Practice Bot turn simulator when bot is active
  useEffect(() => {
    if (gameState.phase !== "playing") return;
    if (!activePlayer?.isBot) return;

    const timer = window.setTimeout(() => {
      const prev = gameStateRef.current;
      const activeDeckPrompts = PROMPTS.filter((p) =>
        prev.deck === "general" ? p.track === "general" : p.track !== "general"
      );
      const prompt =
        activeDeckPrompts[prev.promptIndex % activeDeckPrompts.length];
      const usedSet = new Set(
        prev.usedAnswers.map((u) => u.canonical.toLowerCase())
      );
      const candidates = prompt.answers.filter(
        (a) => !usedSet.has(a.canonical.toLowerCase())
      );

      if (candidates.length === 0) {
        handleTurnTimeout();
        return;
      }

      const pick = candidates[Math.floor(Math.random() * Math.min(8, candidates.length))];
      const nextIdx = getNextAliveIndex(prev.players, prev.activePlayerIndex);
      broadcastState({
        ...prev,
        activePlayerIndex: nextIdx,
        usedAnswers: [
          ...prev.usedAnswers,
          { canonical: pick.canonical, playerName: activePlayer.name },
        ],
        turnDeadlineMs: Date.now() + TURN_SECONDS * 1000,
        lastEvent: `${activePlayer.name} locked "${pick.canonical}".`,
      });
    }, 1700);

    return () => window.clearTimeout(timer);
  }, [
    activePlayer,
    broadcastState,
    gameState.phase,
    getNextAliveIndex,
    handleTurnTimeout,
  ]);

  const handleAddBot = () => {
    setGameState((prev) => {
      if (prev.players.length >= 8) return prev;
      const botNum = prev.players.filter((p) => p.isBot).length + 1;
      const bot: PlayerState = {
        id: `bot_${botNum}_${Date.now()}`,
        name: `Bot_0${botNum}`,
        lives: STARTING_LIVES,
        isBot: true,
      };
      return {
        ...prev,
        players: [...prev.players, bot],
        lastEvent: `${bot.name} joined the conflict.`,
      };
    });
  };

  const handleStartGame = () => {
    if (gameState.players.length < 2) return;
    const resetPlayers = gameState.players.map((p) => ({
      ...p,
      lives: STARTING_LIVES,
    }));
    const startIdx = Math.floor(Math.random() * deckPrompts.length);
    broadcastState({
      phase: "playing",
      deck: gameState.deck,
      promptIndex: startIdx,
      players: resetPlayers,
      activePlayerIndex: 0,
      usedAnswers: [],
      turnDeadlineMs: Date.now() + TURN_SECONDS * 1000,
      winnerName: null,
      lastEvent: "Merge Conflict started! Submit a unique valid answer.",
    });
  };

  const handleSubmitTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMyTurn || isValidating) return;

    const trimmed = input.trim();
    if (!trimmed) {
      setShakeKey((k) => k + 1);
      setFeedback("Type an answer before submitting.");
      return;
    }

    setIsValidating(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promptId: currentPrompt.id,
          rawInput: trimmed,
        }),
      });
      const data = (await res.json()) as ValidationResult;

      if (!data.isValid || !data.canonical) {
        setShakeKey((k) => k + 1);
        setFeedback(
          data.rejectionReason || `"${trimmed}" is not valid for this prompt.`
        );
        setInput("");
        return;
      }

      const alreadyUsed = gameStateRef.current.usedAnswers.some(
        (u) => u.canonical.toLowerCase() === data.canonical!.toLowerCase()
      );
      if (alreadyUsed) {
        setShakeKey((k) => k + 1);
        setFeedback(
          `Merge conflict! "${data.canonical}" was already claimed this round.`
        );
        setInput("");
        return;
      }

      const prev = gameStateRef.current;
      const nextIdx = getNextAliveIndex(prev.players, prev.activePlayerIndex);
      setInput("");
      broadcastState({
        ...prev,
        activePlayerIndex: nextIdx,
        usedAnswers: [
          ...prev.usedAnswers,
          { canonical: data.canonical, playerName },
        ],
        turnDeadlineMs: Date.now() + TURN_SECONDS * 1000,
        lastEvent: `${playerName} locked "${data.canonical}".`,
      });
    } catch {
      setShakeKey((k) => k + 1);
      setFeedback("Validation failed. Try again.");
    } finally {
      setIsValidating(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const timeRemainingSec = Math.max(
    0,
    (gameState.turnDeadlineMs - nowMs) / 1000
  );
  const timerPercent = Math.min(100, (timeRemainingSec / TURN_SECONDS) * 100);
  const timerColor =
    timeRemainingSec < 4
      ? "#F85149"
      : timeRemainingSec < 8
      ? "#D29922"
      : "#3FB950";

  return (
    <div className="min-h-screen bg-[#0D1117] bg-terminal-grid text-[#E6EDF3]">
      <Header onOpenHowToPlay={() => setHowToOpen(true)} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {!isSupabaseConfigured && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-[#D29922]/50 bg-[#D29922]/10 p-3.5 text-xs">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D29922]" />
            <span className="text-[#8B949E]">
              <strong className="font-mono text-[#D29922]">
                Local Room Preview:
              </strong>{" "}
              Configure{" "}
              <code className="rounded bg-[#0D1117] px-1 py-0.5 font-mono text-[#E6EDF3]">
                NEXT_PUBLIC_SUPABASE_URL
              </code>{" "}
              &amp;{" "}
              <code className="rounded bg-[#0D1117] px-1 py-0.5 font-mono text-[#E6EDF3]">
                NEXT_PUBLIC_SUPABASE_ANON_KEY
              </code>{" "}
              for live cross-browser players, or click{" "}
              <strong className="text-[#E6EDF3]">+ Practice Bot</strong> below
              to test Merge Conflict locally.
            </span>
          </div>
        )}

        {/* Room Header Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#30363D] bg-[#161B22] px-5 py-4">
          <div className="flex items-center gap-3">
            <Swords className="h-5 w-5 text-[#58A6FF]" />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-[#E6EDF3]">
                  Room {roomCode}
                </span>
                <span
                  className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase"
                  style={{
                    color:
                      gameState.deck === "general" ? "#3FB950" : "#58A6FF",
                    backgroundColor:
                      gameState.deck === "general"
                        ? "rgba(63, 185, 80, 0.12)"
                        : "rgba(88, 166, 255, 0.12)",
                  }}
                >
                  {gameState.deck === "general" ? "General CS Deck" : "SWE Deck"}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#30363D] bg-[#0D1117] px-2 py-0.5 font-mono text-[11px] text-[#8B949E] hover:text-[#E6EDF3]"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-3 w-3 text-[#3FB950]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <p className="font-mono text-xs text-[#8B949E]">
                {gameState.lastEvent}
              </p>
            </div>
          </div>

          <Link
            href="/multiplayer"
            className="rounded-lg border border-[#30363D] bg-[#0D1117] px-3 py-1.5 font-mono text-xs text-[#8B949E] hover:text-[#E6EDF3]"
          >
            Leave Room
          </Link>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
          {/* Main Arena */}
          <div className="rounded-xl border border-[#30363D] bg-[#161B22] p-6 shadow-xl">
            {gameState.phase === "waiting" ? (
              <div className="space-y-5">
                <div>
                  <h2 className="font-mono text-lg font-bold text-[#E6EDF3]">
                    Waiting Room ({gameState.players.length}/8 Players)
                  </h2>
                  <p className="mt-1 text-sm text-[#8B949E]">
                    Share code{" "}
                    <strong className="font-mono text-[#E6EDF3]">
                      {roomCode}
                    </strong>{" "}
                    with teammates, or add a local bot to test the turn loop.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleStartGame}
                    disabled={gameState.players.length < 2}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#E6EDF3] px-5 py-2.5 font-mono text-xs font-bold text-[#0D1117] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>
                      Start Match{" "}
                      {gameState.players.length < 2 ? "(Need 2+ Players)" : ""}
                    </span>
                  </button>

                  {!isSupabaseConfigured && (
                    <button
                      type="button"
                      onClick={handleAddBot}
                      disabled={gameState.players.length >= 8}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#30363D] bg-[#0D1117] px-4 py-2.5 font-mono text-xs font-semibold text-[#58A6FF] hover:border-[#58A6FF]/60"
                    >
                      <Bot className="h-4 w-4" />
                      <span>+ Practice Bot</span>
                    </button>
                  )}
                </div>
              </div>
            ) : gameState.phase === "finished" ? (
              <div className="space-y-5 text-center py-4">
                <Crown className="mx-auto h-10 w-10 text-[#F0883E]" />
                <div>
                  <p className="font-mono text-xs uppercase tracking-wider text-[#8B949E]">
                    {gameState.deck === "general"
                      ? "Last Player Standing"
                      : "Last Engineer Standing"}
                  </p>
                  <h2 className="mt-1 font-mono text-3xl font-extrabold text-[#E6EDF3]">
                    {gameState.winnerName} Wins!
                  </h2>
                </div>
                <div className="flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleStartGame}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#E6EDF3] px-5 py-2.5 font-mono text-xs font-bold text-[#0D1117]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Rematch</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Active Playing State */
              <div className="space-y-5">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-[#8B949E]">
                    ACTIVE TURN:{" "}
                    <strong className="text-[#58A6FF]">
                      {activePlayer?.name}
                      {isMyTurn ? " (YOU)" : ""}
                    </strong>
                  </span>
                  <span
                    className="inline-flex items-center gap-1 font-bold tabular-nums"
                    style={{ color: timerColor }}
                  >
                    <Timer className="h-3.5 w-3.5" />
                    {timeRemainingSec.toFixed(1)}s
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-[#0D1117]">
                  <div
                    className="h-full transition-[background-color] duration-150"
                    style={{
                      width: `${timerPercent}%`,
                      backgroundColor: timerColor,
                    }}
                  />
                </div>

                <div>
                  <h2 className="text-2xl font-bold text-[#E6EDF3]">
                    {currentPrompt.question}
                  </h2>
                  {currentPrompt.hint && (
                    <p className="mt-1 font-mono text-xs text-[#8B949E]">
                      Constraint: {currentPrompt.hint}
                    </p>
                  )}
                </div>

                <form onSubmit={handleSubmitTurn}>
                  <div
                    key={shakeKey}
                    className={`flex items-center gap-2 rounded-lg border bg-[#0D1117] px-3.5 py-2.5 ${
                      shakeKey > 0
                        ? "animate-shake border-[#F85149]"
                        : isMyTurn
                        ? "border-[#58A6FF]"
                        : "border-[#30363D] opacity-60"
                    }`}
                  >
                    <span className="font-mono text-sm font-bold text-[#F0883E]">
                      $
                    </span>
                    <input
                      ref={inputRef}
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      disabled={!isMyTurn || isValidating}
                      placeholder={
                        isMyTurn
                          ? "Enter a unique valid answer..."
                          : `Waiting for ${activePlayer?.name}...`
                      }
                      className="w-full bg-transparent font-mono text-sm text-[#E6EDF3] placeholder-[#8B949E]/60 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!isMyTurn || isValidating}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#E6EDF3] px-3 py-1.5 font-mono text-xs font-semibold text-[#0D1117] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {isValidating ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <>
                          <span>Lock</span>
                          <CornerDownLeft className="h-3 w-3" />
                        </>
                      )}
                    </button>
                  </div>
                  {feedback && (
                    <p className="mt-2 font-mono text-xs text-[#F85149]">
                      {feedback}
                    </p>
                  )}
                </form>

                {/* Used Answers Chips */}
                <div className="border-t border-[#30363D] pt-4">
                  <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[#8B949E]">
                    Claimed This Round ({gameState.usedAnswers.length})
                  </p>
                  {gameState.usedAnswers.length === 0 ? (
                    <p className="font-mono text-xs text-[#8B949E]/70">
                      No answers locked yet — first move is yours.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {gameState.usedAnswers.map((u) => (
                        <span
                          key={u.canonical}
                          className="rounded-md border border-[#30363D] bg-[#0D1117] px-2.5 py-1 font-mono text-xs text-[#E6EDF3]"
                        >
                          {u.canonical}{" "}
                          <span className="text-[#8B949E]">
                            ({u.playerName})
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Players Sidebar */}
          <aside className="rounded-xl border border-[#30363D] bg-[#161B22] p-4">
            <div className="mb-3 flex items-center justify-between border-b border-[#30363D] pb-2.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#8B949E]">
                <Users className="h-3.5 w-3.5" />
                <span>Roster</span>
              </span>
              <span className="font-mono text-xs text-[#8B949E]">
                {gameState.players.length}/8
              </span>
            </div>

            <div className="space-y-2">
              {gameState.players.map((player, idx) => {
                const isTurn =
                  gameState.phase === "playing" &&
                  idx === gameState.activePlayerIndex;
                const eliminated = player.lives <= 0;

                return (
                  <div
                    key={player.id}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2.5 ${
                      eliminated
                        ? "border-[#30363D]/50 bg-[#0D1117]/40 opacity-50"
                        : isTurn
                        ? "border-[#58A6FF] bg-[#58A6FF]/10"
                        : "border-[#30363D] bg-[#0D1117]"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {player.isBot && (
                        <Bot className="h-3.5 w-3.5 text-[#8B949E]" />
                      )}
                      <span className="font-mono text-xs font-semibold text-[#E6EDF3]">
                        {player.name}
                        {player.id === playerId ? " (you)" : ""}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      {Array.from({ length: STARTING_LIVES }).map((_, i) => (
                        <Heart
                          key={i}
                          className={`h-3.5 w-3.5 ${
                            i < player.lives
                              ? "fill-[#F85149] text-[#F85149]"
                              : "text-[#30363D]"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      </main>

      <HowToPlayModal isOpen={howToOpen} onClose={() => setHowToOpen(false)} />
    </div>
  );
}
