"use client";

import { ORDERED_TIERS, type TierKey } from "@/lib/scoring";

interface StackMeterProps {
  activeTier?: TierKey | null;
  roundTiers?: TierKey[];
}

export function StackMeter({ activeTier, roundTiers = [] }: StackMeterProps) {
  return (
    <aside className="rounded-xl border border-[#30363D] bg-[#161B22] p-4">
      <div className="mb-3 flex items-center justify-between border-b border-[#30363D] pb-2.5">
        <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#8B949E]">
          Call Stack Depth
        </span>
        <span className="font-mono text-[11px] text-[#8B949E]">
          Surface → Root
        </span>
      </div>

      <div className="space-y-1.5">
        {ORDERED_TIERS.map((tier, index) => {
          const isActive = activeTier === tier.key;
          const hitCount = roundTiers.filter((t) => t === tier.key).length;

          return (
            <div
              key={tier.key}
              className={`flex items-center justify-between rounded-lg border px-3 py-2 transition-all duration-200 ${
                isActive ? "scale-[1.02]" : ""
              }`}
              style={{
                borderColor: isActive ? tier.color : "rgba(48, 54, 61, 0.7)",
                backgroundColor: isActive ? tier.bgTint : "#0D1117",
              }}
            >
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-[11px] text-[#8B949E]">
                  #{index}
                </span>
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: tier.color }}
                />
                <span
                  className="font-mono text-xs font-semibold"
                  style={{ color: isActive ? tier.color : "#E6EDF3" }}
                >
                  {tier.displayName}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {hitCount > 0 && (
                  <span className="rounded bg-[#21262D] px-1.5 py-0.5 font-mono text-[10px] text-[#E6EDF3]">
                    ×{hitCount}
                  </span>
                )}
                <span
                  className="font-mono text-xs font-bold"
                  style={{ color: tier.color }}
                >
                  +{tier.points}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {activeTier === "miss" && (
        <div className="mt-2 rounded-lg border border-[#F85149]/50 bg-[#F85149]/10 px-3 py-2 font-mono text-xs text-[#F85149]">
          ERR: Syntax Error (+0 pts)
        </div>
      )}
    </aside>
  );
}
