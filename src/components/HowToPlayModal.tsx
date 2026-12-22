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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
      onClick={onClose}
    >
      <div
        className="animate-slide-up pixel-panel-lg max-h-[90vh] w-full max-w-xl overflow-y-auto bg-[#0a101d] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#1e293b] pb-4">
          <div>
            <h2
              id="how-to-play-title"
              className="font-pixel text-base font-bold text-[#E6EDF3] sm:text-lg"
            >
              HOW TO PLAY CACHEMISS
            </h2>
            <p className="mt-1.5 font-mono text-xs text-[#94A3B8]">
              Common answers stay at the UI layer. Rarer answers trace down to
              bare metal — deeper stack addresses score higher.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="pixel-btn cursor-pointer bg-[#11192c] p-1.5 text-[#94A3B8] hover:text-[#E6EDF3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Core Rules */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="pixel-panel bg-[#070b14] p-3">
              <div className="flex items-center gap-2 font-pixel text-[10px] font-bold text-[#38BDF8]">
                <Timer className="h-3.5 w-3.5" />
                <span>25S PER FRAME</span>
              </div>
              <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-[#94A3B8]">
                7 daily prompts across 4 tracks (All SWE, Web, Systems, and
                General CS). Unlimited guesses until one locks in.
              </p>
            </div>
            <div className="pixel-panel bg-[#070b14] p-3">
              <div className="flex items-center gap-2 font-pixel text-[10px] font-bold text-[#22C55E]">
                <Layers className="h-3.5 w-3.5" />
                <span>STACK DEPTH</span>
              </div>
              <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-[#94A3B8]">
                Obvious answers stop at UI (10 pts / 0x0100). Rare pulls trace
                all the way to Root Cause (100 pts / 0x1000).
              </p>
            </div>
            <div className="pixel-panel bg-[#070b14] p-3">
              <div className="flex items-center gap-2 font-pixel text-[10px] font-bold text-[#F59E0B]">
                <Keyboard className="h-3.5 w-3.5" />
                <span>KEYBOARD FIRST</span>
              </div>
              <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-[#94A3B8]">
                <kbd className="rounded-[2px] border border-[#334155] bg-[#11192c] px-1 py-0.5 text-[#E6EDF3]">
                  Enter
                </kbd>{" "}
                executes / snaps / advances.{" "}
                <kbd className="rounded-[2px] border border-[#334155] bg-[#11192c] px-1 py-0.5 text-[#E6EDF3]">
                  Esc
                </kbd>{" "}
                passes.
              </p>
            </div>
          </div>

          {/* Scoring Tiers */}
          <div>
            <h3 className="mb-2.5 font-pixel text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
              STACK DEPTH &amp; SCORING TIERS
            </h3>
            <div className="pixel-panel overflow-hidden bg-[#070b14]">
              {ALL_TIERS_WITH_MISS.map((tier) => (
                <div
                  key={tier.key}
                  className="flex items-center justify-between gap-3 border-b border-[#1e293b] px-3.5 py-2.5 last:border-b-0"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm" aria-hidden="true">
                      {tier.emoji}
                    </span>
                    <div>
                      <span
                        className="font-pixel text-[11px] font-bold"
                        style={{ color: tier.color }}
                      >
                        {tier.displayName}
                      </span>
                      <p className="font-mono text-[11px] text-[#94A3B8]">
                        {tier.description}
                      </p>
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-[2px] px-2 py-0.5 font-pixel text-[10px] font-bold"
                    style={{
                      color: tier.color,
                      backgroundColor: tier.bgTint,
                      border: `1px solid ${tier.borderTint}`,
                    }}
                  >
                    {tier.points} PTS
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Multiplayer note */}
          <div className="pixel-panel flex items-start gap-3 bg-[#070b14] p-3.5">
            <Swords className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
            <div className="font-mono text-xs leading-relaxed text-[#94A3B8]">
              <span className="font-pixel text-[10px] font-bold text-[#E6EDF3]">
                MERGE CONFLICT (MULTIPLAYER):
              </span>{" "}
              2–8 players take turns answering the same prompt in 15 seconds
              without repeating anyone else&apos;s answer. 3 lives — last player
              standing wins.
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn cursor-pointer bg-[#E6EDF3] px-4 py-2 font-pixel text-xs font-bold text-[#070b14]"
          >
            GOT IT — BACK TO STACK
          </button>
        </div>
      </div>
    </div>
  );
}
