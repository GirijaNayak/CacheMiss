"use client";

import { getTierMeta, ORDERED_TIERS, type TierKey } from "@/lib/scoring";

interface StackMeterProps {
  activeTier?: TierKey | null;
  activeDescentTier?: TierKey | null;
  isDescending?: boolean;
  landedTier?: TierKey | null;
  roundTiers?: TierKey[];
}

export function StackMeter({
  activeTier,
  activeDescentTier,
  isDescending = false,
  landedTier,
  roundTiers = [],
}: StackMeterProps) {
  const currentHighlightTier =
    activeDescentTier ?? landedTier ?? activeTier ?? null;
  const highlightIndex = currentHighlightTier
    ? ORDERED_TIERS.findIndex((t) => t.key === currentHighlightTier)
    : -1;
  const highlightMeta = currentHighlightTier
    ? getTierMeta(currentHighlightTier)
    : null;

  return (
    <aside className="rounded-xl border border-[#30363D] bg-[#161B22] p-4">
      <div className="mb-3 flex items-center justify-between border-b border-[#30363D] pb-2.5">
        <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#8B949E]">
          Call Stack Depth
        </span>
        <span className="font-mono text-[11px] text-[#8B949E]">
          {isDescending ? "Diving..." : "Surface → Root"}
        </span>
      </div>

      <div className="relative space-y-1.5">
        {ORDERED_TIERS.map((tier, index) => {
          const isActive = currentHighlightTier === tier.key;
          const isPassed =
            highlightIndex > 0 && index < highlightIndex && currentHighlightTier !== "miss";
          const isLandedPulse = landedTier === tier.key && !isDescending;
          const hitCount = roundTiers.filter((t) => t === tier.key).length;

          return (
            <div
              key={tier.key}
              className={`relative flex items-center justify-between overflow-hidden rounded-lg border px-3 py-2 transition-all duration-150 ${
                isActive ? "scale-[1.02]" : ""
              } ${isLandedPulse ? "animate-lock-ring" : ""}`}
              style={
                {
                  borderColor: isActive
                    ? tier.color
                    : isPassed && highlightMeta
                    ? `${highlightMeta.color}55`
                    : "rgba(48, 54, 61, 0.7)",
                  backgroundColor: isActive
                    ? tier.bgTint
                    : isPassed
                    ? "rgba(255, 255, 255, 0.025)"
                    : "#0D1117",
                  "--lock-color": `${tier.color}88`,
                } as React.CSSProperties
              }
            >
              {/* Left-edge glowing vertical trail on passed & active rungs */}
              {(isPassed || isActive) && highlightMeta && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-1 transition-all duration-150"
                  style={{
                    backgroundColor: isActive ? tier.color : highlightMeta.color,
                    opacity: isActive ? 1 : 0.55,
                    boxShadow: isActive ? `0 0 10px ${tier.color}` : undefined,
                  }}
                />
              )}

              <div className="flex items-center gap-2.5 pl-0.5">
                <span className="font-mono text-[11px] text-[#8B949E]">
                  #{index}
                </span>
                <span
                  className={`h-2 w-2 rounded-full transition-transform duration-150 ${
                    isActive ? "scale-125" : ""
                  }`}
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

      {currentHighlightTier === "miss" && (
        <div className="animate-miss-glitch mt-2 rounded-lg border border-[#F85149]/50 bg-[#F85149]/10 px-3 py-2 font-mono text-xs text-[#F85149]">
          ERR: Syntax Error (+0 pts)
        </div>
      )}
    </aside>
  );
}
