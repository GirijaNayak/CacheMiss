"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Heart,
  Plus,
  Swords,
  Timer,
  Users,
} from "lucide-react";
import { Header } from "@/components/Header";
import { HowToPlayModal } from "@/components/HowToPlayModal";
import { isSupabaseConfigured } from "@/lib/supabase";

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRoomCode(): string {
  let code = "";
  for (let i = 0; i < 4; i++) {
    code +=
      ROOM_CODE_ALPHABET[
        Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)
      ];
  }
  return code;
}

export default function MultiplayerLobbyPage() {
  const router = useRouter();
  const [howToOpen, setHowToOpen] = useState(false);

  const [hostName, setHostName] = useState("");
  const [deck, setDeck] = useState<"swe" | "general">("swe");
  const [joinName, setJoinName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = hostName.trim();
    if (!cleanName) {
      setError("Enter a display name before creating a room.");
      return;
    }
    const code = generateRoomCode();
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("cachemiss_mp_name", cleanName);
      window.sessionStorage.setItem(`cachemiss_mp_host_${code}`, "1");
      window.sessionStorage.setItem(`cachemiss_mp_deck_${code}`, deck);
    }
    router.push(`/multiplayer/${code}?deck=${deck}`);
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = joinName.trim();
    const cleanCode = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");

    if (!cleanName) {
      setError("Enter your display name to join a room.");
      return;
    }
    if (cleanCode.length !== 4) {
      setError("Room code must be 4 uppercase characters (e.g. K8PX).");
      return;
    }

    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("cachemiss_mp_name", cleanName);
    }
    router.push(`/multiplayer/${cleanCode}`);
  };

  return (
    <div className="min-h-screen bg-[#0D1117] bg-terminal-grid text-[#E6EDF3]">
      <Header onOpenHowToPlay={() => setHowToOpen(true)} />

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        {/* Title Banner */}
        <div className="mb-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#58A6FF]/40 bg-[#58A6FF]/10 px-3 py-1 font-mono text-xs font-semibold text-[#58A6FF]">
            <Swords className="h-3.5 w-3.5" />
            <span>Mode B • Real-Time Survival</span>
          </div>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#E6EDF3]">
            Merge Conflict
          </h1>
          <p className="mt-1.5 text-sm text-[#8B949E]">
            2–8 engineers share one prompt. Take turns naming unique valid
            answers within 15 seconds — no repeats allowed. Last engineer
            standing wins.
          </p>
        </div>

        {/* Missing Supabase Config Banner */}
        {!isSupabaseConfigured && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-[#D29922]/50 bg-[#D29922]/10 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#D29922]" />
            <div className="text-xs leading-relaxed text-[#E6EDF3]">
              <p className="font-mono font-bold text-[#D29922]">
                Supabase Realtime Not Configured (Inspectable Lobby Mode)
              </p>
              <p className="mt-1 text-[#8B949E]">
                Add{" "}
                <code className="rounded bg-[#0D1117] px-1.5 py-0.5 font-mono text-[#E6EDF3]">
                  NEXT_PUBLIC_SUPABASE_URL
                </code>{" "}
                and{" "}
                <code className="rounded bg-[#0D1117] px-1.5 py-0.5 font-mono text-[#E6EDF3]">
                  NEXT_PUBLIC_SUPABASE_ANON_KEY
                </code>{" "}
                to{" "}
                <code className="rounded bg-[#0D1117] px-1.5 py-0.5 font-mono text-[#E6EDF3]">
                  .env.local
                </code>{" "}
                to enable live cross-browser rooms. You can still enter a room
                below to preview the Merge Conflict interface or battle a local
                practice bot.
              </p>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-[#F85149]/50 bg-[#F85149]/10 px-4 py-2.5 font-mono text-xs text-[#F85149]"
          >
            {error}
          </div>
        )}

        {/* Create / Join Cards */}
        <div className="grid gap-6 md:grid-cols-2">
          {/* Create Room */}
          <form
            onSubmit={handleCreateRoom}
            className="flex flex-col justify-between rounded-xl border border-[#30363D] bg-[#161B22] p-6 shadow-xl"
          >
            <div>
              <div className="flex items-center gap-2 font-mono text-sm font-bold text-[#E6EDF3]">
                <Plus className="h-4 w-4 text-[#3FB950]" />
                <span>Create Room</span>
              </div>
              <p className="mt-1.5 text-xs text-[#8B949E]">
                Generates a 4-character room code and opens a live Supabase
                Realtime channel.
              </p>

              <label className="mt-5 block">
                <span className="font-mono text-xs text-[#8B949E]">
                  Display Name
                </span>
                <input
                  type="text"
                  maxLength={20}
                  value={hostName}
                  onChange={(e) => {
                    setHostName(e.target.value);
                    setError(null);
                  }}
                  placeholder="e.g. linus_t"
                  className="mt-1.5 w-full rounded-lg border border-[#30363D] bg-[#0D1117] px-3.5 py-2.5 font-mono text-sm text-[#E6EDF3] placeholder-[#8B949E]/50 focus:border-[#58A6FF] focus:outline-none"
                />
              </label>

              <div className="mt-4">
                <span className="font-mono text-xs text-[#8B949E]">
                  Prompt Deck
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeck("swe")}
                    className={`cursor-pointer rounded-lg border px-3 py-2 text-left font-mono text-xs transition-colors ${
                      deck === "swe"
                        ? "border-[#58A6FF]/70 bg-[#58A6FF]/15 text-[#E6EDF3]"
                        : "border-[#30363D] bg-[#0D1117] text-[#8B949E] hover:text-[#E6EDF3]"
                    }`}
                  >
                    <div className="font-bold">SWE</div>
                    <div className="text-[10px] opacity-80">Web &amp; Systems</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeck("general")}
                    className={`cursor-pointer rounded-lg border px-3 py-2 text-left font-mono text-xs transition-colors ${
                      deck === "general"
                        ? "border-[#3FB950]/70 bg-[#3FB950]/15 text-[#3FB950]"
                        : "border-[#30363D] bg-[#0D1117] text-[#8B949E] hover:text-[#E6EDF3]"
                    }`}
                  >
                    <div className="font-bold">General CS</div>
                    <div className="text-[10px] opacity-80">Beginner CS &amp; Tech</div>
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="mt-6 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#E6EDF3] px-4 py-2.5 font-mono text-xs font-bold text-[#0D1117] transition-opacity hover:opacity-90"
            >
              <span>Create &amp; Enter Room</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          {/* Join Room */}
          <form
            onSubmit={handleJoinRoom}
            className="flex flex-col justify-between rounded-xl border border-[#30363D] bg-[#161B22] p-6 shadow-xl"
          >
            <div>
              <div className="flex items-center gap-2 font-mono text-sm font-bold text-[#E6EDF3]">
                <Users className="h-4 w-4 text-[#58A6FF]" />
                <span>Join Room</span>
              </div>
              <p className="mt-1.5 text-xs text-[#8B949E]">
                Enter an active 4-letter room code shared by your host.
              </p>

              <div className="mt-5 space-y-3.5">
                <label className="block">
                  <span className="font-mono text-xs text-[#8B949E]">
                    Room Code
                  </span>
                  <input
                    type="text"
                    maxLength={4}
                    value={joinCode}
                    onChange={(e) => {
                      setJoinCode(e.target.value.toUpperCase());
                      setError(null);
                    }}
                    placeholder="K8PX"
                    className="mt-1.5 w-full rounded-lg border border-[#30363D] bg-[#0D1117] px-3.5 py-2.5 font-mono text-sm uppercase tracking-widest text-[#E6EDF3] placeholder-[#8B949E]/50 focus:border-[#58A6FF] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="font-mono text-xs text-[#8B949E]">
                    Display Name
                  </span>
                  <input
                    type="text"
                    maxLength={20}
                    value={joinName}
                    onChange={(e) => {
                      setJoinName(e.target.value);
                      setError(null);
                    }}
                    placeholder="e.g. grace_h"
                    className="mt-1.5 w-full rounded-lg border border-[#30363D] bg-[#0D1117] px-3.5 py-2.5 font-mono text-sm text-[#E6EDF3] placeholder-[#8B949E]/50 focus:border-[#58A6FF] focus:outline-none"
                  />
                </label>
              </div>
            </div>

            <button
              type="submit"
              className="mt-6 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#58A6FF]/60 bg-[#58A6FF]/15 px-4 py-2.5 font-mono text-xs font-bold text-[#58A6FF] transition-colors hover:bg-[#58A6FF]/25"
            >
              <span>Join Conflict</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>

        {/* Rules Strip */}
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[#30363D] bg-[#161B22] p-4">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#58A6FF]">
              <Timer className="h-3.5 w-3.5" />
              <span>15s Turn Clock</span>
            </div>
            <p className="mt-1 text-xs text-[#8B949E]">
              Every turn gives 15 seconds to name a valid, unused answer.
            </p>
          </div>
          <div className="rounded-xl border border-[#30363D] bg-[#161B22] p-4">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#F85149]">
              <Heart className="h-3.5 w-3.5" />
              <span>3 Lives Per Player</span>
            </div>
            <p className="mt-1 text-xs text-[#8B949E]">
              Timing out costs 1 life. Zero lives eliminates you from the
              conflict.
            </p>
          </div>
          <div className="rounded-xl border border-[#30363D] bg-[#161B22] p-4">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#3FB950]">
              <Users className="h-3.5 w-3.5" />
              <span>Uniqueness Rules</span>
            </div>
            <p className="mt-1 text-xs text-[#8B949E]">
              Rarity points don&apos;t matter here — only validity and never
              repeating an answer.
            </p>
          </div>
        </div>
      </main>

      <HowToPlayModal isOpen={howToOpen} onClose={() => setHowToOpen(false)} />
    </div>
  );
}
