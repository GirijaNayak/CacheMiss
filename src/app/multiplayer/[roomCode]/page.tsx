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
import { StackWorldCanvas } from "@/components/StackWorldCanvas";
import { PROMPTS } from "@/data/prompts";
import { playErrorBuzz, playLockChime } from "@/lib/sound";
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

    playErrorBuzz();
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

      const pick =
        candidates[Math.floor(Math.random() * Math.min(8, candidates.length))];
      const nextIdx = getNextAliveIndex(prev.players, prev.activePlayerIndex);
      playLockChime("common");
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
      playErrorBuzz();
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
        playErrorBuzz();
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
        playErrorBuzz();
        setInput("");
        return;
      }

      const prev = gameStateRef.current;
      const nextIdx = getNextAliveIndex(prev.players, prev.activePlayerIndex);
      setInput("");
      playLockChime("uncommon");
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
      playErrorBuzz();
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
      ? "#EF4444"
      : timeRemainingSec < 8
      ? "#F59E0B"
      : "#22C55E";

  return (
    <div className="relative min-h-screen overflow-x-hidden text-[#E6EDF3]">
      <StackWorldCanvas cameraDepthMeters={560} mode="dimmed" />

      <div className="relative z-10 flex min-h-screen flex-col">
        <Header onOpenHowToPlay={() => setHowToOpen(true)} />

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
          {!isSupabaseConfigured && (
            <div className="pixel-panel mb-5 flex items-start gap-3 border-[#F59E0B]/60 bg-[#1c1406]/90 p-3.5 text-xs backdrop-blur-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
              <span className="font-mono text-[#94A3B8]">
                <strong className="font-pixel text-[10px] text-[#F59E0B]">
                  LOCAL ROOM PREVIEW:
                </strong>{" "}
                Configure{" "}
                <code className="rounded-[2px] bg-[#070b14] px-1 py-0.5 text-[#E6EDF3]">
                  NEXT_PUBLIC_SUPABASE_URL
                </code>{" "}
                &amp;{" "}
                <code className="rounded-[2px] bg-[#070b14] px-1 py-0.5 text-[#E6EDF3]">
                  NEXT_PUBLIC_SUPABASE_ANON_KEY
                </code>{" "}
                for live cross-browser players, or click{" "}
                <strong className="text-[#E6EDF3]">+ PRACTICE BOT</strong> below
                to test Merge Conflict locally.
              </span>
            </div>
          )}

          {/* Room Header Bar */}
          <div className="pixel-panel-lg mb-6 flex flex-wrap items-center justify-between gap-4 bg-[#0a101d]/92 px-5 py-4 backdrop-blur-md">
            <div className="flex items-center gap-3">
              <Swords className="h-5 w-5 text-[#38BDF8]" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-pixel text-sm font-bold text-[#E6EDF3]">
                    ROOM {roomCode}
                  </span>
                  <span
                    className="rounded-[2px] border px-2 py-0.5 font-pixel text-[10px] font-bold uppercase"
                    style={{
                      color:
                        gameState.deck === "general" ? "#22C55E" : "#38BDF8",
                      backgroundColor:
                        gameState.deck === "general"
                          ? "rgba(34, 197, 94, 0.14)"
                          : "rgba(56, 189, 248, 0.14)",
                      borderColor:
                        gameState.deck === "general" ? "#22C55E" : "#38BDF8",
                    }}
                  >
                    {gameState.deck === "general"
                      ? "GENERAL CS DECK"
                      : "SWE DECK"}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="pixel-btn inline-flex cursor-pointer items-center gap-1 bg-[#11192c] px-2 py-0.5 font-pixel text-[10px] text-[#94A3B8] hover:text-[#E6EDF3]"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3 w-3 text-[#22C55E]" />
                        <span>COPIED</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>COPY</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-1 font-mono text-xs text-[#94A3B8]">
                  {gameState.lastEvent}
                </p>
              </div>
            </div>

            <Link
              href="/multiplayer"
              className="pixel-btn bg-[#11192c] px-3 py-1.5 font-pixel text-[10px] font-bold text-[#94A3B8] hover:text-[#E6EDF3]"
            >
              LEAVE ROOM
            </Link>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
            {/* Main Arena */}
            <div className="pixel-panel-lg bg-[#0a101d]/92 p-6 backdrop-blur-md">
              {gameState.phase === "waiting" ? (
                <div className="space-y-5">
                  <div>
                    <h2 className="font-pixel text-base font-bold text-[#E6EDF3]">
                      WAITING ROOM ({gameState.players.length}/8 PLAYERS)
                    </h2>
                    <p className="mt-1.5 font-mono text-xs text-[#94A3B8] sm:text-sm">
                      Share code{" "}
                      <strong className="font-pixel text-[#E6EDF3]">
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
                      className="pixel-btn inline-flex cursor-pointer items-center gap-2 bg-[#FF4D6D] px-5 py-2.5 font-pixel text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>
                        START MATCH{" "}
                        {gameState.players.length < 2 ? "(NEED 2+)" : ""}
                      </span>
                    </button>

                    {!isSupabaseConfigured && (
                      <button
                        type="button"
                        onClick={handleAddBot}
                        disabled={gameState.players.length >= 8}
                        className="pixel-btn inline-flex cursor-pointer items-center gap-1.5 bg-[#11192c] px-4 py-2.5 font-pixel text-xs font-bold text-[#38BDF8]"
                      >
                        <Bot className="h-4 w-4" />
                        <span>+ PRACTICE BOT</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : gameState.phase === "finished" ? (
                <div className="space-y-5 py-4 text-center">
                  <Crown className="mx-auto h-10 w-10 text-[#FACC15]" />
                  <div>
                    <p className="font-pixel text-[10px] uppercase tracking-wider text-[#94A3B8]">
                      {gameState.deck === "general"
                        ? "LAST PLAYER STANDING"
                        : "LAST ENGINEER STANDING"}
                    </p>
                    <h2 className="font-pixel mt-2 text-2xl font-bold text-[#E6EDF3] sm:text-3xl">
                      {gameState.winnerName} WINS!
                    </h2>
                  </div>
                  <div className="flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleStartGame}
                      className="pixel-btn inline-flex cursor-pointer items-center gap-2 bg-[#38BDF8] px-5 py-2.5 font-pixel text-xs font-bold text-[#070b14]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>REMATCH</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* Active Playing State */
                <div className="space-y-5">
                  <div className="flex items-center justify-between font-pixel text-[11px]">
                    <span className="text-[#94A3B8]">
                      TURN:{" "}
                      <strong className="text-[#38BDF8]">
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

                  <div className="h-2 w-full overflow-hidden border border-[#1e293b] bg-[#070b14]">
                    <div
                      className="h-full transition-[background-color] duration-150"
                      style={{
                        width: `${timerPercent}%`,
                        backgroundColor: timerColor,
                      }}
                    />
                  </div>

                  <div>
                    <h2 className="font-display text-2xl font-bold text-[#E6EDF3]">
                      {currentPrompt.question}
                    </h2>
                    {currentPrompt.hint && (
                      <p className="mt-1 font-mono text-xs text-[#94A3B8]">
                        {currentPrompt.hint}
                      </p>
                    )}
                  </div>

                  <form onSubmit={handleSubmitTurn}>
                    <div
                      key={shakeKey}
                      className={`pixel-panel flex items-center gap-2 bg-[#070b14] p-1.5 ${
                        shakeKey > 0
                          ? "animate-shake border-[#EF4444]"
                          : isMyTurn
                          ? "border-[#38BDF8]"
                          : "border-[#334155] opacity-60"
                      }`}
                    >
                      <span className="pl-2 font-pixel text-sm font-bold text-[#38BDF8]">
                        &gt;
                      </span>
                      <input
                        ref={inputRef}
                        type="text"
                        value={input}
                        onChange={(e) => {
                          setInput(e.target.value);
                          if (feedback) setFeedback(null);
                        }}
                        disabled={!isMyTurn || isValidating}
                        placeholder={
                          isMyTurn
                            ? "Enter a unique valid answer..."
                            : `Waiting for ${activePlayer?.name}...`
                        }
                        className="w-full bg-transparent px-1 py-1.5 font-mono text-sm text-[#E6EDF3] placeholder-[#64748B] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!isMyTurn || isValidating}
                        className="pixel-btn inline-flex cursor-pointer items-center gap-1 bg-[#FF4D6D] px-3 py-1.5 font-pixel text-[11px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {isValidating ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <>
                            <span>LOCK</span>
                            <CornerDownLeft className="h-3 w-3" />
                          </>
                        )}
                      </button>
                    </div>
                    {feedback && (
                      <p className="mt-2 font-mono text-xs text-[#FCA5A5]">
                        {feedback}
                      </p>
                    )}
                  </form>

                  {/* Used Answers Chips */}
                  <div className="border-t-2 border-[#1e293b] pt-4">
                    <p className="mb-2 font-pixel text-[10px] uppercase tracking-wider text-[#94A3B8]">
                      CLAIMED THIS ROUND ({gameState.usedAnswers.length})
                    </p>
                    {gameState.usedAnswers.length === 0 ? (
                      <p className="font-mono text-xs text-[#64748B]">
                        No answers locked yet — first move is yours.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {gameState.usedAnswers.map((u) => (
                          <span
                            key={u.canonical}
                            className="rounded-[2px] border border-[#334155] bg-[#070b14] px-2.5 py-1 font-mono text-xs text-[#E6EDF3]"
                          >
                            {u.canonical}{" "}
                            <span className="text-[#94A3B8]">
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
            <aside className="pixel-panel-lg bg-[#0a101d]/92 p-4 backdrop-blur-md">
              <div className="mb-3 flex items-center justify-between border-b-2 border-[#1e293b] pb-2.5">
                <span className="inline-flex items-center gap-1.5 font-pixel text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  <Users className="h-3.5 w-3.5" />
                  <span>ROSTER</span>
                </span>
                <span className="font-pixel text-[11px] text-[#94A3B8]">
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
                      className={`pixel-panel flex items-center justify-between px-3 py-2.5 ${
                        eliminated
                          ? "bg-[#070b14]/50 opacity-45"
                          : isTurn
                          ? "border-[#38BDF8] bg-[#38BDF8]/15"
                          : "bg-[#070b14]"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {player.isBot && (
                          <Bot className="h-3.5 w-3.5 text-[#94A3B8]" />
                        )}
                        <span className="font-mono text-xs font-bold text-[#E6EDF3]">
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
                                ? "fill-[#EF4444] text-[#EF4444]"
                                : "text-[#334155]"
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
      </div>

      <HowToPlayModal isOpen={howToOpen} onClose={() => setHowToOpen(false)} />
    </div>
  );
}
