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
import { StackWorldCanvas } from "@/components/StackWorldCanvas";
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
    <div className="relative min-h-screen overflow-x-hidden text-[#E6EDF3]">
      <StackWorldCanvas cameraDepthMeters={280} mode="dimmed" />

      <div className="relative z-10 flex min-h-screen flex-col">
        <Header onOpenHowToPlay={() => setHowToOpen(true)} />

        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
          {/* Title Banner */}
          <div className="mb-6">
            <div className="pixel-panel inline-flex items-center gap-2 border-[#38BDF8]/60 bg-[#0a101d]/90 px-3 py-1 font-pixel text-[10px] font-bold text-[#38BDF8]">
              <Swords className="h-3.5 w-3.5" />
              <span>MODE B • REAL-TIME SURVIVAL</span>
            </div>
            <h1 className="font-pixel mt-3 text-3xl font-bold tracking-tight text-[#E6EDF3] drop-shadow-[3px_3px_0_#000]">
              MERGE CONFLICT
            </h1>
            <p className="mt-1.5 font-mono text-xs text-[#94A3B8] sm:text-sm">
              2–8 players share one prompt. Take turns naming unique valid
              answers within 15 seconds — no repeats allowed. Last player
              standing wins.
            </p>
          </div>

          {/* Missing Supabase Config Banner */}
          {!isSupabaseConfigured && (
            <div className="pixel-panel mb-6 flex items-start gap-3 border-[#F59E0B]/60 bg-[#1c1406]/90 p-4 backdrop-blur-sm">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#F59E0B]" />
              <div className="font-mono text-xs leading-relaxed text-[#E6EDF3]">
                <p className="font-pixel text-[11px] font-bold text-[#F59E0B]">
                  SUPABASE REALTIME NOT CONFIGURED (LOCAL PREVIEW MODE)
                </p>
                <p className="mt-1 text-[#94A3B8]">
                  Add{" "}
                  <code className="rounded-[2px] bg-[#070b14] px-1.5 py-0.5 text-[#E6EDF3]">
                    NEXT_PUBLIC_SUPABASE_URL
                  </code>{" "}
                  and{" "}
                  <code className="rounded-[2px] bg-[#070b14] px-1.5 py-0.5 text-[#E6EDF3]">
                    NEXT_PUBLIC_SUPABASE_ANON_KEY
                  </code>{" "}
                  to{" "}
                  <code className="rounded-[2px] bg-[#070b14] px-1.5 py-0.5 text-[#E6EDF3]">
                    .env.local
                  </code>{" "}
                  to enable live cross-browser rooms. You can still enter a room
                  below to preview Merge Conflict or battle a local practice bot.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="pixel-panel mb-5 border-[#EF4444]/70 bg-[#1a0a0e]/95 px-4 py-2.5 font-mono text-xs text-[#FCA5A5]"
            >
              {error}
            </div>
          )}

          {/* Create / Join Cards */}
          <div className="grid gap-6 md:grid-cols-2">
            {/* Create Room */}
            <form
              onSubmit={handleCreateRoom}
              className="pixel-panel-lg flex flex-col justify-between bg-[#0a101d]/92 p-6 backdrop-blur-md"
            >
              <div>
                <div className="flex items-center gap-2 font-pixel text-sm font-bold text-[#E6EDF3]">
                  <Plus className="h-4 w-4 text-[#22C55E]" />
                  <span>CREATE ROOM</span>
                </div>
                <p className="mt-1.5 font-mono text-xs text-[#94A3B8]">
                  Generates a 4-character room code and opens a live Supabase
                  Realtime channel.
                </p>

                <label className="mt-5 block">
                  <span className="font-pixel text-[10px] text-[#94A3B8]">
                    DISPLAY NAME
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
                    className="mt-1.5 w-full rounded-[2px] border-2 border-[#334155] bg-[#070b14] px-3.5 py-2.5 font-mono text-sm text-[#E6EDF3] placeholder-[#64748B] focus:border-[#38BDF8] focus:outline-none"
                  />
                </label>

                <div className="mt-4">
                  <span className="font-pixel text-[10px] text-[#94A3B8]">
                    PROMPT DECK
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDeck("swe")}
                      className={`pixel-btn cursor-pointer px-3 py-2 text-left font-pixel text-[11px] font-bold transition-colors ${
                        deck === "swe"
                          ? "bg-[#38BDF8] text-[#070b14]"
                          : "bg-[#11192c] text-[#94A3B8] hover:text-[#E6EDF3]"
                      }`}
                    >
                      <div>SWE</div>
                      <div className="font-mono text-[10px] opacity-80">
                        Web &amp; Systems
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeck("general")}
                      className={`pixel-btn cursor-pointer px-3 py-2 text-left font-pixel text-[11px] font-bold transition-colors ${
                        deck === "general"
                          ? "bg-[#22C55E] text-[#070b14]"
                          : "bg-[#11192c] text-[#94A3B8] hover:text-[#E6EDF3]"
                      }`}
                    >
                      <div>GENERAL CS</div>
                      <div className="font-mono text-[10px] opacity-80">
                        Beginner CS &amp; Tech
                      </div>
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="pixel-btn mt-6 inline-flex w-full cursor-pointer items-center justify-center gap-2 bg-[#FF4D6D] px-4 py-2.5 font-pixel text-xs font-bold text-white"
              >
                <span>CREATE &amp; ENTER ROOM</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </form>

            {/* Join Room */}
            <form
              onSubmit={handleJoinRoom}
              className="pixel-panel-lg flex flex-col justify-between bg-[#0a101d]/92 p-6 backdrop-blur-md"
            >
              <div>
                <div className="flex items-center gap-2 font-pixel text-sm font-bold text-[#E6EDF3]">
                  <Users className="h-4 w-4 text-[#38BDF8]" />
                  <span>JOIN ROOM</span>
                </div>
                <p className="mt-1.5 font-mono text-xs text-[#94A3B8]">
                  Enter an active 4-letter room code shared by your host.
                </p>

                <div className="mt-5 space-y-3.5">
                  <label className="block">
                    <span className="font-pixel text-[10px] text-[#94A3B8]">
                      ROOM CODE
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
                      className="mt-1.5 w-full rounded-[2px] border-2 border-[#334155] bg-[#070b14] px-3.5 py-2.5 font-pixel text-sm uppercase tracking-widest text-[#E6EDF3] placeholder-[#64748B] focus:border-[#38BDF8] focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="font-pixel text-[10px] text-[#94A3B8]">
                      DISPLAY NAME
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
                      className="mt-1.5 w-full rounded-[2px] border-2 border-[#334155] bg-[#070b14] px-3.5 py-2.5 font-mono text-sm text-[#E6EDF3] placeholder-[#64748B] focus:border-[#38BDF8] focus:outline-none"
                    />
                  </label>
                </div>
              </div>

              <button
                type="submit"
                className="pixel-btn mt-6 inline-flex w-full cursor-pointer items-center justify-center gap-2 bg-[#38BDF8] px-4 py-2.5 font-pixel text-xs font-bold text-[#070b14]"
              >
                <span>JOIN CONFLICT</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>

          {/* Rules Strip */}
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="pixel-panel bg-[#0a101d]/90 p-4">
              <div className="flex items-center gap-2 font-pixel text-[10px] font-bold text-[#38BDF8]">
                <Timer className="h-3.5 w-3.5" />
                <span>15S TURN CLOCK</span>
              </div>
              <p className="mt-1.5 font-mono text-xs text-[#94A3B8]">
                Every turn gives 15 seconds to name a valid, unused answer.
              </p>
            </div>
            <div className="pixel-panel bg-[#0a101d]/90 p-4">
              <div className="flex items-center gap-2 font-pixel text-[10px] font-bold text-[#EF4444]">
                <Heart className="h-3.5 w-3.5" />
                <span>3 LIVES PER PLAYER</span>
              </div>
              <p className="mt-1.5 font-mono text-xs text-[#94A3B8]">
                Timing out costs 1 life. Zero lives eliminates you from the
                conflict.
              </p>
            </div>
            <div className="pixel-panel bg-[#0a101d]/90 p-4">
              <div className="flex items-center gap-2 font-pixel text-[10px] font-bold text-[#22C55E]">
                <Users className="h-3.5 w-3.5" />
                <span>UNIQUENESS RULES</span>
              </div>
              <p className="mt-1.5 font-mono text-xs text-[#94A3B8]">
                Rarity points don&apos;t matter here — only validity and never
                repeating an answer.
              </p>
            </div>
          </div>
        </main>
      </div>

      <HowToPlayModal isOpen={howToOpen} onClose={() => setHowToOpen(false)} />
    </div>
  );
}
