export type TierKey =
  | "miss"
  | "common"
  | "hn_bait"
  | "uncommon"
  | "rare"
  | "deep_cut"
  | "root_cause";

export type ValidTierKey = Exclude<TierKey, "miss">;

export interface TierMeta {
  key: TierKey;
  displayName: string;
  points: number;
  addressBytes: number;
  hexAddress: string;
  color: string;
  bgTint: string;
  borderTint: string;
  emoji: string;
  description: string;
  stackDepth: number; // 0 = top/miss, 6 = deepest root cause
  shortLabel: string;
}

export const TIER_CONFIG: Record<TierKey, TierMeta> = {
  miss: {
    key: "miss",
    displayName: "Syntax Error",
    points: 0,
    addressBytes: 0,
    hexAddress: "0x0000",
    color: "#F85149",
    bgTint: "rgba(248, 81, 73, 0.12)",
    borderTint: "rgba(248, 81, 73, 0.4)",
    emoji: "🟥",
    description: "Time expired or skipped",
    stackDepth: 0,
    shortLabel: "ERR",
  },
  common: {
    key: "common",
    displayName: "Surface / UI",
    points: 10,
    addressBytes: 256,
    hexAddress: "0x0100",
    color: "#8B949E",
    bgTint: "rgba(139, 148, 158, 0.12)",
    borderTint: "rgba(139, 148, 158, 0.4)",
    emoji: "⬜",
    description: "Obvious, most common answer",
    stackDepth: 1,
    shortLabel: "UI",
  },
  hn_bait: {
    key: "hn_bait",
    displayName: "HN Bait",
    points: 15,
    addressBytes: 384,
    hexAddress: "0x0180",
    color: "#D29922",
    bgTint: "rgba(210, 153, 34, 0.14)",
    borderTint: "rgba(210, 153, 34, 0.45)",
    emoji: "🟨",
    description: 'Cliché "obscure" answer devs use to flex',
    stackDepth: 2,
    shortLabel: "BAIT",
  },
  uncommon: {
    key: "uncommon",
    displayName: "Middleware",
    points: 30,
    addressBytes: 1024,
    hexAddress: "0x0400",
    color: "#58A6FF",
    bgTint: "rgba(88, 166, 255, 0.12)",
    borderTint: "rgba(88, 166, 255, 0.4)",
    emoji: "🟦",
    description: "Solid working-engineer answer",
    stackDepth: 3,
    shortLabel: "MID",
  },
  rare: {
    key: "rare",
    displayName: "Kernel",
    points: 60,
    addressBytes: 2048,
    hexAddress: "0x0800",
    color: "#3FB950",
    bgTint: "rgba(63, 185, 80, 0.12)",
    borderTint: "rgba(63, 185, 80, 0.4)",
    emoji: "🟩",
    description: "Deeper CS / systems knowledge",
    stackDepth: 4,
    shortLabel: "KERN",
  },
  deep_cut: {
    key: "deep_cut",
    displayName: "Assembly",
    points: 85,
    addressBytes: 3072,
    hexAddress: "0x0C00",
    color: "#A371F7",
    bgTint: "rgba(163, 113, 247, 0.14)",
    borderTint: "rgba(163, 113, 247, 0.45)",
    emoji: "🟪",
    description: "Specialist or historical pull",
    stackDepth: 5,
    shortLabel: "ASM",
  },
  root_cause: {
    key: "root_cause",
    displayName: "Root Cause",
    points: 100,
    addressBytes: 4096,
    hexAddress: "0x1000",
    color: "#FF7B72",
    bgTint: "rgba(240, 136, 62, 0.16)",
    borderTint: "rgba(240, 136, 62, 0.5)",
    emoji: "🟧",
    description: "Ultra-rare valid answer",
    stackDepth: 6,
    shortLabel: "ROOT",
  },
};

export const ORDERED_TIERS: TierMeta[] = [
  TIER_CONFIG.common,
  TIER_CONFIG.hn_bait,
  TIER_CONFIG.uncommon,
  TIER_CONFIG.rare,
  TIER_CONFIG.deep_cut,
  TIER_CONFIG.root_cause,
];

export const ALL_TIERS_WITH_MISS: TierMeta[] = [
  TIER_CONFIG.miss,
  ...ORDERED_TIERS,
];

export function getTierMeta(tier: TierKey): TierMeta {
  return TIER_CONFIG[tier] ?? TIER_CONFIG.miss;
}

export function formatHexAddress(bytes: number): string {
  const clamped = Math.max(0, Math.min(0xffff, Math.round(bytes)));
  return `0x${clamped.toString(16).toUpperCase().padStart(4, "0")}`;
}

export function formatStackBytes(bytes: number): string {
  const safe = Math.max(0, Math.round(bytes));
  if (safe >= 1024) {
    return `${(safe / 1024).toFixed(1)} KB`;
  }
  return `${safe.toLocaleString()} B`;
}

export function getTotalStackBytes(tiers: TierKey[]): number {
  return tiers.reduce((sum, t) => sum + getTierMeta(t).addressBytes, 0);
}

export function getMaxHexAddress(tiers: TierKey[]): string {
  if (tiers.length === 0) return "0x0000";
  const maxBytes = Math.max(...tiers.map((t) => getTierMeta(t).addressBytes));
  return formatHexAddress(maxBytes);
}

export interface DepthRank {
  title: string;
  subtitle: string;
  color: string;
}

export function getDepthRank(totalScore: number): DepthRank {
  if (totalScore >= 600) {
    return {
      title: "Ring-0 Legend",
      subtitle: "You read RFCs and errata for fun.",
      color: "#F0883E",
    };
  }
  if (totalScore >= 480) {
    return {
      title: "Staff Kernel Architect",
      subtitle: "Deep trace mastery across the stack.",
      color: "#A371F7",
    };
  }
  if (totalScore >= 350) {
    return {
      title: "Principal Incident Lead",
      subtitle: "You debugged straight past the middleware.",
      color: "#3FB950",
    };
  }
  if (totalScore >= 210) {
    return {
      title: "Senior Systems Engineer",
      subtitle: "Solid production instincts with room to dig deeper.",
      color: "#58A6FF",
    };
  }
  if (totalScore >= 90) {
    return {
      title: "Surface Debugger",
      subtitle: "Hanging out near the top of the call stack.",
      color: "#D29922",
    };
  }
  return {
    title: "Segmentation Fault",
    subtitle: "Core dumped. Better luck on tomorrow's run.",
    color: "#F85149",
  };
}

const LAUNCH_UTC_MS = Date.UTC(2026, 11, 9); // 2026-12-09 => Day #14 on 2026-12-22

export function getDayNumber(utcDate: string): number {
  const [y, m, d] = utcDate.split("-").map(Number);
  if (!y || !m || !d) return 1;
  const targetMs = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((targetMs - LAUNCH_UTC_MS) / 86_400_000) + 1;
  return Math.max(1, diffDays);
}

export type TrackKey = "all" | "web" | "systems" | "general";

export const TRACK_LABELS: Record<TrackKey, string> = {
  all: "All SWE",
  web: "Web & Frontend",
  systems: "Systems & Infra",
  general: "General CS",
};

export function formatShareText(params: {
  utcDate: string;
  track: TrackKey;
  totalScore: number;
  tiers: TierKey[];
  url?: string;
}): string {
  const dayNum = getDayNumber(params.utcDate);
  const grid = params.tiers.map((t) => getTierMeta(t).emoji).join("");
  const trackSuffix =
    params.track === "all" ? "" : ` (${TRACK_LABELS[params.track]})`;
  const lines = [
    `CacheMiss #${dayNum}${trackSuffix} | ${params.totalScore}/700`,
    grid,
    params.url || "https://cachemiss.dev",
  ];
  return lines.join("\n");
}
