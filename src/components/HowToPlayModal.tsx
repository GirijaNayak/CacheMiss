"use client";

import { useEffect } from "react";
import { Keyboard, Layers, Swords, Timer, X } from "lucide-react";
import { ALL_TIERS_WITH_MISS } from "@/lib/scoring";

interface HowToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ isOpen, onClose }: HowToPlayModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
      onClick={onClose}
    >
      <div
        className="animate-slide-up max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[#30363D] bg-[#161B22] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#30363D] pb-4">
          <div>
            <h2
              id="how-to-play-title"
              className="font-mono text-lg font-bold text-[#E6EDF3]"
            >
              How to Play CacheMiss
            </h2>
            <p className="mt-1 text-sm text-[#8B949E]">
              Common answers are hot in cache — trigger a cache miss by digging
              deeper down the stack. Rarer valid answers score higher.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="cursor-pointer rounded-md p-1.5 text-[#8B949E] transition-colors hover:bg-[#21262D] hover:text-[#E6EDF3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Core Rules */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-[#30363D] bg-[#0D1117] p-3">
              <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#58A6FF]">
                <Timer className="h-3.5 w-3.5" />
                <span>25s Per Frame</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#8B949E]">
                7 daily prompts across 4 tracks (All SWE, Web, Systems, and
                General CS for beginner-friendly CS &amp; everyday tech).
                Unlimited guesses until one locks in.
              </p>
            </div>
            <div className="rounded-lg border border-[#30363D] bg-[#0D1117] p-3">
              <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#3FB950]">
                <Layers className="h-3.5 w-3.5" />
                <span>Rarity Scoring</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#8B949E]">
                Obvious answers only scratch the UI layer (10 pts). Obscure
                engineering pulls hit Root Cause (100 pts).
              </p>
            </div>
            <div className="rounded-lg border border-[#30363D] bg-[#0D1117] p-3">
              <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#D29922]">
                <Keyboard className="h-3.5 w-3.5" />
                <span>Keyboard First</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#8B949E]">
                <kbd className="rounded bg-[#21262D] px-1 py-0.5 text-[#E6EDF3]">
                  Enter
                </kbd>{" "}
                submits or advances.{" "}
                <kbd className="rounded bg-[#21262D] px-1 py-0.5 text-[#E6EDF3]">
                  Esc
                </kbd>{" "}
                skips the current prompt.
              </p>
            </div>
          </div>

          {/* Scoring Tiers */}
          <div>
            <h3 className="mb-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#8B949E]">
              Stack Depth &amp; Scoring Tiers
            </h3>
            <div className="overflow-hidden rounded-lg border border-[#30363D] bg-[#0D1117]">
              {ALL_TIERS_WITH_MISS.map((tier) => (
                <div
                  key={tier.key}
                  className="flex items-center justify-between gap-3 border-b border-[#30363D]/70 px-3.5 py-2.5 last:border-b-0"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm" aria-hidden="true">
                      {tier.emoji}
                    </span>
                    <div>
                      <span
                        className="font-mono text-xs font-semibold"
                        style={{ color: tier.color }}
                      >
                        {tier.displayName}
                      </span>
                      <p className="text-xs text-[#8B949E]">
                        {tier.description}
                      </p>
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-md px-2 py-0.5 font-mono text-xs font-bold"
                    style={{
                      color: tier.color,
                      backgroundColor: tier.bgTint,
                      border: `1px solid ${tier.borderTint}`,
                    }}
                  >
                    {tier.points} pts
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Multiplayer note */}
          <div className="flex items-start gap-3 rounded-lg border border-[#30363D] bg-[#0D1117] p-3.5">
            <Swords className="mt-0.5 h-4 w-4 shrink-0 text-[#58A6FF]" />
            <div className="text-xs leading-relaxed text-[#8B949E]">
              <span className="font-mono font-semibold text-[#E6EDF3]">
                Merge Conflict (Multiplayer):
              </span>{" "}
              2–8 players take turns answering the same prompt in 15 seconds
              without repeating anyone else&apos;s answer. 3 lives — last
              engineer standing wins.
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg bg-[#E6EDF3] px-4 py-2 font-mono text-xs font-semibold text-[#0D1117] transition-opacity hover:opacity-90"
          >
            Got it — Back to Terminal
          </button>
        </div>
      </div>
    </div>
  );
}
