"use client";

import { useEffect, useRef } from "react";
import type { TierKey } from "@/lib/scoring";

export type WorldMode = "idle" | "prompt" | "diving" | "locked" | "dimmed";

interface StackWorldCanvasProps {
  cameraDepthMeters: number;
  diveVelocity?: number;
  mode?: WorldMode;
  activeTier?: TierKey | null;
  typingPulseKey?: number;
  errorPulseKey?: number;
  lockBurstKey?: number;
  trapActive?: boolean;
}

const PIXEL_SCALE = 4;
const PX_PER_M = 1.6;

interface LayerStamp {
  depth: number;
  label: string;
  pointsLabel: string;
  color: string;
  bg: string;
}

const LAYER_STAMPS: LayerStamp[] = [
  {
    depth: 75,
    label: "SURFACE // UI",
    pointsLabel: "+10",
    color: "#38BDF8",
    bg: "#091829",
  },
  {
    depth: 178,
    label: "HN BAIT",
    pointsLabel: "+15",
    color: "#F59E0B",
    bg: "#1f1504",
  },
  {
    depth: 335,
    label: "MIDDLEWARE",
    pointsLabel: "+30",
    color: "#3B82F6",
    bg: "#08142b",
  },
  {
    depth: 585,
    label: "KERNEL",
    pointsLabel: "+60",
    color: "#22C55E",
    bg: "#051a0f",
  },
  {
    depth: 822,
    label: "ASSEMBLY",
    pointsLabel: "+85",
    color: "#A855F7",
    bg: "#150a26",
  },
  {
    depth: 1020,
    label: "ROOT CAUSE",
    pointsLabel: "+100",
    color: "#F97316",
    bg: "#260d05",
  },
];

const RULER_MAJOR_MARKS = [0, 100, 150, 300, 600, 850, 1000];

const TIER_COLORS: Record<TierKey, string> = {
  miss: "#EF4444",
  common: "#38BDF8",
  hn_bait: "#F59E0B",
  uncommon: "#3B82F6",
  rare: "#22C55E",
  deep_cut: "#A855F7",
  root_cause: "#F97316",
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export function StackWorldCanvas({
  cameraDepthMeters,
  diveVelocity = 0,
  mode = "idle",
  activeTier = null,
  typingPulseKey = 0,
  errorPulseKey = 0,
  lockBurstKey = 0,
  trapActive = false,
}: StackWorldCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);

  // Store reactive props in refs so 60fps loop runs smoothly without re-binding
  const stateRef = useRef({
    cameraDepthMeters,
    diveVelocity,
    mode,
    activeTier,
    trapActive,
  });
  stateRef.current = {
    cameraDepthMeters,
    diveVelocity,
    mode,
    activeTier,
    trapActive,
  };

  const particlesRef = useRef<Particle[]>([]);
  const probeScreenYRef = useRef<number | null>(null);
  const recoilOffsetRef = useRef(0);
  const shockwaveRef = useRef<{ radius: number; alpha: number; color: string } | null>(
    null
  );
  const reducedMotionRef = useRef(false);

  // Typing sparks
  useEffect(() => {
    if (typingPulseKey === 0 || reducedMotionRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.clientWidth || window.innerWidth;
    const py = probeScreenYRef.current ?? (canvas.clientHeight || window.innerHeight) * 0.6;
    for (let i = 0; i < 4; i++) {
      particlesRef.current.push({
        x: w / 2 + (Math.random() - 0.5) * 14,
        y: py - 18,
        vx: (Math.random() - 0.5) * 65,
        vy: -30 - Math.random() * 55,
        life: 0,
        maxLife: 0.32,
        color: i % 2 === 0 ? "#38BDF8" : "#FACC15",
        size: 4,
      });
    }
  }, [typingPulseKey]);

  // Error sputter & recoil
  useEffect(() => {
    if (errorPulseKey === 0) return;
    recoilOffsetRef.current = -14;
    if (reducedMotionRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.clientWidth || window.innerWidth;
    const py = probeScreenYRef.current ?? (canvas.clientHeight || window.innerHeight) * 0.6;
    for (let i = 0; i < 12; i++) {
      particlesRef.current.push({
        x: w / 2 + (Math.random() - 0.5) * 18,
        y: py,
        vx: (Math.random() - 0.5) * 170,
        vy: (Math.random() - 0.5) * 130,
        life: 0,
        maxLife: 0.45,
        color: i % 2 === 0 ? "#EF4444" : "#F97316",
        size: 4,
      });
    }
  }, [errorPulseKey]);

  // Lock-in shockwave & particle burst
  useEffect(() => {
    if (lockBurstKey === 0 || reducedMotionRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.clientWidth || window.innerWidth;
    const py = probeScreenYRef.current ?? (canvas.clientHeight || window.innerHeight) * 0.35;
    const tierColor = stateRef.current.activeTier
      ? TIER_COLORS[stateRef.current.activeTier]
      : "#38BDF8";
    shockwaveRef.current = { radius: 8, alpha: 0.95, color: tierColor };
    const count =
      stateRef.current.activeTier === "root_cause" ||
      stateRef.current.activeTier === "deep_cut"
        ? 26
        : 14;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const speed = 70 + Math.random() * 190;
      particlesRef.current.push({
        x: w / 2,
        y: py,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 0.65,
        color: i % 3 === 0 ? "#FFFFFF" : tierColor,
        size: i % 2 === 0 ? 4 : 6,
      });
    }
  }, [lockBurstKey]);

  useEffect(() => {
    reducedMotionRef.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (!offscreenRef.current) {
      offscreenRef.current = document.createElement("canvas");
    }
    const offscreen = offscreenRef.current;
    const octx = offscreen.getContext("2d");
    if (!octx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      offscreen.width = Math.max(160, Math.ceil(w / PIXEL_SCALE));
      offscreen.height = Math.max(120, Math.ceil(h / PIXEL_SCALE));
    };

    resize();
    window.addEventListener("resize", resize);

    const drawPixelWorld = (
      tSec: number,
      w: number,
      h: number,
      camDepth: number,
      anchorScreenY: number
    ) => {
      const vw = offscreen.width;
      const vh = offscreen.height;
      const vPxPerM = PX_PER_M / PIXEL_SCALE;
      const anchorVy = anchorScreenY / PIXEL_SCALE;

      const mToVy = (m: number) => Math.floor(anchorVy + (m - camDepth) * vPxPerM);

      // Clear base void
      octx.fillStyle = "#060b14";
      octx.fillRect(0, 0, vw, vh);

      // Helper: draw stratum only if visible
      const fillBand = (mTop: number, mBot: number, color: string) => {
        const y1 = mToVy(mTop);
        const y2 = mToVy(mBot);
        if (y2 < 0 || y1 > vh) return null;
        const cy1 = Math.max(0, y1);
        const cy2 = Math.min(vh, y2);
        octx.fillStyle = color;
        octx.fillRect(0, cy1, vw, cy2 - cy1);
        return { y1, y2 };
      };

      // -------------------------------------------------------------
      // 1. SURFACE HORIZON (-120m to 30m)
      // -------------------------------------------------------------
      const sky = fillBand(-260, 30, "#071320");
      if (sky) {
        const y0 = mToVy(0);
        // Subtle twilight gradient steps
        const bandH = Math.max(8, Math.floor((y0 - Math.max(-40, sky.y1)) / 4));
        const skyColors = ["#050d17", "#071524", "#0a1d30", "#0e273d"];
        skyColors.forEach((c, idx) => {
          const sy = y0 - (4 - idx) * bandH;
          if (sy + bandH >= 0 && sy <= vh) {
            octx.fillStyle = c;
            octx.fillRect(0, Math.max(0, sy), vw, bandH + 1);
          }
        });

        // Twinkling pixel stars & bits in sky
        for (let i = 0; i < 36; i++) {
          const sx = (i * 53 + 17) % vw;
          const sy = y0 - 12 - ((i * 29 + 7) % 70);
          if (sy >= 0 && sy < y0 - 4) {
            const blink = Math.sin(tSec * 2.2 + i * 1.7) > 0.25;
            octx.fillStyle = blink
              ? i % 4 === 0
                ? "#38BDF8"
                : "#E2E8F0"
              : "#334155";
            octx.fillRect(sx, sy, 1, 1);
          }
        }

        // Bobbing pixel-art Server Ship / Cloud Beacon on the 0m signal wave
        if (y0 > -20 && y0 < vh + 30) {
          const shipX = Math.floor(vw * 0.22);
          const bob = Math.round(Math.sin(tSec * 2.1) * 1.2);
          const shipY = y0 - 10 + bob;
          // Hull
          octx.fillStyle = "#1e293b";
          octx.fillRect(shipX, shipY + 6, 18, 4);
          octx.fillStyle = "#334155";
          octx.fillRect(shipX + 2, shipY + 4, 14, 2);
          // Server rack cabin
          octx.fillStyle = "#0f172a";
          octx.fillRect(shipX + 5, shipY - 2, 8, 6);
          // Blinking rack LEDs
          octx.fillStyle = Math.sin(tSec * 5) > 0 ? "#22C55E" : "#38BDF8";
          octx.fillRect(shipX + 7, shipY, 1, 1);
          octx.fillStyle = Math.cos(tSec * 4) > 0 ? "#F59E0B" : "#38BDF8";
          octx.fillRect(shipX + 10, shipY, 1, 1);
          // Antenna mast
          octx.fillStyle = "#94A3B8";
          octx.fillRect(shipX + 8, shipY - 7, 1, 5);
          octx.fillStyle = Math.sin(tSec * 6) > 0 ? "#EF4444" : "#F97316";
          octx.fillRect(shipX + 8, shipY - 8, 1, 1);

          // Second small cloud packet raft on right side
          const raftX = Math.floor(vw * 0.76);
          const raftBob = Math.round(Math.cos(tSec * 1.8) * 1);
          octx.fillStyle = "#1e293b";
          octx.fillRect(raftX, y0 - 4 + raftBob, 12, 3);
          octx.fillStyle = "#38BDF8";
          octx.fillRect(raftX + 3, y0 - 6 + raftBob, 6, 2);
        }

        // Animated 0m pixel sine-wave signal crust
        if (y0 >= -4 && y0 <= vh + 4) {
          for (let x = 0; x < vw; x++) {
            const wave = Math.round(Math.sin(x * 0.18 + tSec * 3.2) * 1);
            octx.fillStyle = "#22D3EE";
            octx.fillRect(x, y0 + wave, 1, 2);
            octx.fillStyle = "#083344";
            octx.fillRect(x, y0 + wave + 2, 1, Math.max(2, mToVy(30) - (y0 + wave)));
          }
        }
      }

      // -------------------------------------------------------------
      // 2. #0 SURFACE // UI (30m to 135m)
      // -------------------------------------------------------------
      const uiBand = fillBand(30, 135, "#0d1b2a");
      if (uiBand) {
        // Subtle tiled pixel bricks
        octx.fillStyle = "#122438";
        for (let y = uiBand.y1 + 4; y < uiBand.y2 - 2; y += 8) {
          if (y < 0 || y > vh) continue;
          const offset = ((Math.floor(y / 8) % 2) * 8);
          for (let x = offset; x < vw; x += 16) {
            octx.fillRect(x, y, 12, 5);
          }
        }
        // Pixel DOM window cards & drifting cyan packets
        const yMid = mToVy(80);
        if (yMid > -16 && yMid < vh + 16) {
          for (let i = 0; i < 4; i++) {
            const bx = Math.floor(((i * 75 + tSec * 12) % (vw + 30)) - 20);
            const by = yMid - 8 + (i % 2) * 10;
            octx.fillStyle = "#1e3a5f";
            octx.fillRect(bx, by, 14, 9);
            octx.fillStyle = "#38BDF8";
            octx.fillRect(bx, by, 14, 2);
            octx.fillStyle = "#EF4444";
            octx.fillRect(bx + 1, by, 1, 1);
            octx.fillStyle = "#FACC15";
            octx.fillRect(bx + 3, by, 1, 1);
          }
        }
      }

      // -------------------------------------------------------------
      // 3. #1 HN BAIT (135m to 220m)
      // -------------------------------------------------------------
      const baitBand = fillBand(135, 220, "#1c1406");
      if (baitBand) {
        // Top & bottom diagonal hazard stripes
        const drawHazardStrip = (yStart: number) => {
          if (yStart < -4 || yStart > vh + 4) return;
          for (let x = 0; x < vw; x += 2) {
            const yellow = (Math.floor(x / 3) + Math.floor(tSec * 4)) % 2 === 0;
            octx.fillStyle = yellow ? "#F59E0B" : "#111827";
            octx.fillRect(x, yStart, 2, 3);
          }
        };
        drawHazardStrip(baitBand.y1);
        drawHazardStrip(baitBand.y2 - 3);

        // Blinking amber beacons & pixel spring coils
        const by = mToVy(176);
        if (by > -12 && by < vh + 12) {
          for (let x = 36; x < vw - 24; x += 58) {
            const blink = Math.sin(tSec * 6 + x) > 0;
            octx.fillStyle = blink ? "#FBBF24" : "#78350F";
            octx.fillRect(x, by - 4, 3, 3);
            // Pixel spring coil
            octx.fillStyle = "#D97706";
            octx.fillRect(x + 16, by - 2, 5, 1);
            octx.fillRect(x + 17, by, 3, 1);
            octx.fillRect(x + 16, by + 2, 5, 1);
          }
        }
      }

      // -------------------------------------------------------------
      // 4. #2 MIDDLEWARE (220m to 450m)
      // -------------------------------------------------------------
      const midBand = fillBand(220, 450, "#081226");
      if (midBand) {
        // Horizontal network conduits & zipping packets
        const pipeDepths = [265, 340, 405];
        pipeDepths.forEach((pd, idx) => {
          const py = mToVy(pd);
          if (py >= -6 && py <= vh + 6) {
            octx.fillStyle = "#172554";
            octx.fillRect(0, py - 2, vw, 4);
            octx.fillStyle = "#1e3a8a";
            octx.fillRect(0, py - 1, vw, 1);
            // Zipping data packets
            const dir = idx % 2 === 0 ? 1 : -1;
            for (let p = 0; p < 5; p++) {
              const rawX = (p * 68 + tSec * 42 * dir) % vw;
              const px = rawX < 0 ? rawX + vw : rawX;
              octx.fillStyle = p % 2 === 0 ? "#38BDF8" : "#60A5FA";
              octx.fillRect(Math.floor(px), py - 1, 5, 2);
            }
          }
        });

        // Server rack towers with blinking LEDs
        const ryTop = mToVy(245);
        const ryBot = mToVy(430);
        if (ryBot >= 0 && ryTop <= vh) {
          for (let rx = 44; rx < vw - 24; rx += 64) {
            const top = Math.max(0, ryTop);
            const hRect = Math.min(vh, ryBot) - top;
            if (hRect > 4) {
              octx.fillStyle = "#0f172a";
              octx.fillRect(rx, top, 12, hRect);
              for (let ly = ryTop + 6; ly < ryBot - 6; ly += 8) {
                if (ly >= 0 && ly < vh) {
                  const state = Math.floor(tSec * 4 + rx + ly) % 3;
                  octx.fillStyle =
                    state === 0 ? "#22C55E" : state === 1 ? "#3B82F6" : "#F59E0B";
                  octx.fillRect(rx + 2, ly, 2, 1);
                  octx.fillStyle = "#1e293b";
                  octx.fillRect(rx + 6, ly, 4, 1);
                }
              }
            }
          }
        }
      }

      // -------------------------------------------------------------
      // 5. #3 KERNEL (450m to 720m)
      // -------------------------------------------------------------
      const kernBand = fillBand(450, 720, "#05160e");
      if (kernBand) {
        // PCB circuit traces & pulsing green nodes
        const traceDepths = [490, 560, 630, 685];
        traceDepths.forEach((td, idx) => {
          const ty = mToVy(td);
          if (ty >= -8 && ty <= vh + 8) {
            octx.fillStyle = "#0b2e1c";
            octx.fillRect(0, ty, vw, 2);
            for (let x = 20 + idx * 13; x < vw - 16; x += 48) {
              octx.fillStyle = "#14532d";
              octx.fillRect(x, ty - 5, 2, 5);
              const pulse = Math.sin(tSec * 4.5 + x * 0.2) > 0.3;
              octx.fillStyle = pulse ? "#4ADE80" : "#166534";
              octx.fillRect(x - 1, ty - 6, 4, 3);
            }
          }
        });

        // Swapping pixel memory page blocks
        const my = mToVy(595);
        if (my >= -14 && my <= vh + 14) {
          for (let i = 0; i < 6; i++) {
            const mx = 28 + i * 44;
            if (mx < vw - 20) {
              const active = Math.floor(tSec * 2.5 + i) % 4 === 0;
              octx.fillStyle = active ? "#22C55E" : "#0d3321";
              octx.fillRect(mx, my, 10, 8);
            }
          }
        }
      }

      // -------------------------------------------------------------
      // 6. #4 ASSEMBLY (720m to 925m)
      // -------------------------------------------------------------
      const asmBand = fillBand(720, 925, "#110921");
      if (asmBand) {
        // Etched purple silicon bus lines & gold register banks
        const busDepths = [755, 815, 875];
        busDepths.forEach((bd, idx) => {
          const by = mToVy(bd);
          if (by >= -10 && by <= vh + 10) {
            octx.fillStyle = "#2e1065";
            octx.fillRect(0, by, vw, 3);
            for (let x = 26 + idx * 19; x < vw - 20; x += 54) {
              // Register block
              octx.fillStyle = "#3b0764";
              octx.fillRect(x, by - 7, 14, 6);
              const lit = Math.sin(tSec * 6 + x + idx) > 0;
              octx.fillStyle = lit ? "#C084FC" : "#FACC15";
              octx.fillRect(x + 2, by - 5, 3, 2);
              octx.fillStyle = "#7E22CE";
              octx.fillRect(x + 7, by - 5, 5, 2);
            }
          }
        });
      }

      // -------------------------------------------------------------
      // 7. #5 ROOT CAUSE (925m to 1120m)
      // -------------------------------------------------------------
      const coreBand = fillBand(925, 1180, "#1c0a04");
      if (coreBand) {
        // Molten gradient strata bands
        const subBands = [
          { from: 925, to: 985, color: "#260d05" },
          { from: 985, to: 1045, color: "#3b1406" },
          { from: 1045, to: 1180, color: "#541d07" },
        ];
        subBands.forEach((sb) => fillBand(sb.from, sb.to, sb.color));

        // Molten silicon wafer lattice + glowing crystal nodes
        const cy = mToVy(1020);
        if (cy >= -30 && cy <= vh + 40) {
          for (let x = 12; x < vw - 12; x += 24) {
            const pulse = Math.sin(tSec * 3.8 + x * 0.15) > 0;
            octx.fillStyle = pulse ? "#FACC15" : "#F97316";
            octx.fillRect(x, cy + 6, 4, 4);
            octx.fillStyle = "#9A3412";
            octx.fillRect(x + 4, cy + 7, 16, 2);
          }
        }

        // Rising molten ember pixels
        for (let i = 0; i < 20; i++) {
          const ex = (i * 37 + 11) % vw;
          const rise = (tSec * 22 + i * 19) % 45;
          const ey = mToVy(1080) - Math.floor(rise);
          if (ey >= Math.max(0, coreBand.y1) && ey < vh) {
            octx.fillStyle = i % 2 === 0 ? "#FACC15" : "#FB923C";
            octx.fillRect(ex, ey, 1, 1);
          }
        }
      }

      // Layer boundary crisp 1-vpx lines
      [30, 135, 220, 450, 720, 925].forEach((boundaryM, idx) => {
        const by = mToVy(boundaryM);
        if (by >= 0 && by <= vh) {
          const colors = [
            "#38BDF8",
            "#F59E0B",
            "#3B82F6",
            "#22C55E",
            "#A855F7",
            "#F97316",
          ];
          octx.fillStyle = colors[idx];
          octx.fillRect(0, by, vw, 1);
        }
      });
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const tSec = now / 1000;

      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      const {
        cameraDepthMeters: camDepth,
        diveVelocity: vel,
        mode: curMode,
        activeTier: curTier,
        trapActive: isTrap,
      } = stateRef.current;

      // Smoothly interpolate probe vertical position between prompt (0.64h) and dive/lock (0.35h)
      const targetProbeY =
        curMode === "diving" || curMode === "locked" ? h * 0.35 : h * 0.64;
      if (probeScreenYRef.current === null) {
        probeScreenYRef.current = targetProbeY;
      } else {
        probeScreenYRef.current +=
          (targetProbeY - probeScreenYRef.current) * Math.min(1, dt * 10);
      }
      const probeY = probeScreenYRef.current;

      // Decay error recoil
      recoilOffsetRef.current *= Math.pow(0.001, dt);
      if (Math.abs(recoilOffsetRef.current) < 0.2) recoilOffsetRef.current = 0;

      const anchorScreenY =
        curMode === "diving" || curMode === "locked" ? probeY : h * 0.72;

      // 1. Render chunky pixel-art strata to offscreen canvas & blit crisp
      drawPixelWorld(tSec, w, h, camDepth, anchorScreenY);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(offscreen, 0, 0, w, h);

      // 2. Dim backdrop cleanly during Summary / Multiplayer / Modal
      if (curMode === "dimmed") {
        ctx.fillStyle = "rgba(7, 11, 20, 0.72)";
        ctx.fillRect(0, 0, w, h);
      } else if (curMode === "idle") {
        ctx.fillStyle = "rgba(7, 11, 20, 0.28)";
        ctx.fillRect(0, 0, w, h);
      }

      // 3. Draw crisp native-res layer stamps pinned near left edge
      const mToScreenY = (m: number) => anchorScreenY + (m - camDepth) * PX_PER_M;
      if (curMode !== "dimmed") {
        ctx.save();
        ctx.font = '700 11px var(--font-silkscreen), "JetBrains Mono", monospace';
        ctx.textBaseline = "middle";
        LAYER_STAMPS.forEach((stamp) => {
          const sy = mToScreenY(stamp.depth);
          if (sy < 48 || sy > h - 24) return;
          const labelText = `${stamp.label}  ${stamp.pointsLabel}`;
          const padX = 10;
          const boxW = ctx.measureText(labelText).width + padX * 2;
          const boxH = 24;
          const bx = w < 640 ? 12 : 24;
          const by = sy - boxH / 2;

          // Hard pixel shadow
          ctx.fillStyle = "#000000";
          ctx.fillRect(bx + 3, by + 3, boxW, boxH);
          // Background + border
          ctx.fillStyle = stamp.bg;
          ctx.fillRect(bx, by, boxW, boxH);
          ctx.strokeStyle = stamp.color;
          ctx.lineWidth = 2;
          ctx.strokeRect(bx, by, boxW, boxH);

          ctx.fillStyle = stamp.color;
          ctx.fillText(labelText, bx + padX, sy + 1);
        });
        ctx.restore();
      }

      // 4. Right-edge vertical Depth Ruler (just like Krillion's gauge)
      if (curMode !== "dimmed") {
        const rulerX = w - 16;
        ctx.save();
        ctx.fillStyle = "rgba(7, 11, 20, 0.72)";
        ctx.fillRect(w - 68, 0, 68, h);
        ctx.strokeStyle = "rgba(51, 65, 85, 0.8)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(w - 68, 0);
        ctx.lineTo(w - 68, h);
        ctx.stroke();

        ctx.font = '700 10px var(--font-silkscreen), monospace';
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";

        for (let m = 0; m <= 1050; m += 50) {
          const ry = mToScreenY(m);
          if (ry < 56 || ry > h - 16) continue;
          const isMajor = RULER_MAJOR_MARKS.includes(m);
          ctx.fillStyle = isMajor ? "#E2E8F0" : "#475569";
          ctx.fillRect(rulerX - (isMajor ? 10 : 5), Math.round(ry), isMajor ? 10 : 5, 2);
          if (isMajor) {
            ctx.fillStyle = m === 1000 ? "#F97316" : "#94A3B8";
            ctx.fillText(`${m}m`, rulerX - 14, ry);
          }
        }

        // Active depth pointer chevron on ruler
        const pointerY = Math.max(64, Math.min(h - 24, anchorScreenY));
        const pointerColor = curTier ? TIER_COLORS[curTier] : "#38BDF8";
        ctx.fillStyle = pointerColor;
        ctx.fillRect(w - 72, Math.round(pointerY) - 4, 8, 8);
        ctx.restore();
      }

      // 5. Speed lines along screen edges during fast dive
      const absVel = Math.abs(vel);
      if (!reducedMotionRef.current && absVel > 180 && curMode === "diving") {
        const alpha = Math.min(0.45, (absVel - 180) / 800);
        ctx.save();
        ctx.fillStyle = `rgba(226, 232, 240, ${alpha})`;
        for (let i = 0; i < 8; i++) {
          const sideLeft = i % 2 === 0;
          const lx = sideLeft ? 18 + i * 16 : w - 92 - i * 14;
          const ly = ((tSec * 900 + i * 137) % h);
          ctx.fillRect(lx, ly, 2, 36);
        }
        ctx.restore();
      }

      // 6. Debugger Probe / Packet Drill
      if (curMode === "prompt" || curMode === "diving" || curMode === "locked") {
        const px = Math.round(w / 2);
        const hoverBob =
          curMode === "prompt" && !reducedMotionRef.current
            ? Math.sin(tSec * 3.5) * 4
            : 0;
        const py = Math.round(probeY + hoverBob + recoilOffsetRef.current);
        const probeColor = curTier ? TIER_COLORS[curTier] : "#38BDF8";

        // HN Bait amber tether line pulling upward
        if (isTrap) {
          ctx.save();
          ctx.strokeStyle = "#F59E0B";
          ctx.lineWidth = 3;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(px, py - 18);
          ctx.lineTo(px, 0);
          ctx.stroke();
          ctx.restore();
        }

        // Velocity plasma trail above (or below when yanking up)
        if (curMode === "diving" && absVel > 40) {
          const trailLen = Math.min(72, Math.max(12, absVel * 0.08));
          const goingUp = vel < -40;
          const grad = ctx.createLinearGradient(
            px,
            goingUp ? py + 16 : py - 16,
            px,
            goingUp ? py + 16 + trailLen : py - 16 - trailLen
          );
          grad.addColorStop(0, probeColor);
          grad.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = grad;
          ctx.fillRect(
            px - 4,
            goingUp ? py + 14 : py - 14 - trailLen,
            8,
            trailLen
          );
        }

        // Thruster flame cone
        if (curMode !== "locked") {
          const flameFlicker = 6 + Math.round(Math.abs(Math.sin(tSec * 22)) * 6);
          ctx.fillStyle = "#F97316";
          ctx.fillRect(px - 4, py - 20 - flameFlicker, 8, flameFlicker);
          ctx.fillStyle = "#FACC15";
          ctx.fillRect(px - 2, py - 18 - Math.floor(flameFlicker / 2), 4, Math.floor(flameFlicker / 2));
        }

        // Pixel-art Debugger Probe Sprite (chunky 4px blocks)
        // Outer hard outline
        ctx.fillStyle = "#000000";
        ctx.fillRect(px - 12, py - 18, 24, 24);
        ctx.fillRect(px - 8, py + 6, 16, 8);
        ctx.fillRect(px - 4, py + 14, 8, 6);

        // Main chassis
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(px - 10, py - 16, 20, 20);
        // Side fins
        ctx.fillStyle = probeColor;
        ctx.fillRect(px - 14, py - 12, 4, 12);
        ctx.fillRect(px + 10, py - 12, 4, 12);
        // Glowing visor core
        ctx.fillStyle = probeColor;
        ctx.fillRect(px - 6, py - 10, 12, 8);
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(px - 4, py - 8, 4, 4);
        // Drill tip
        ctx.fillStyle = "#E2E8F0";
        ctx.fillRect(px - 6, py + 4, 12, 6);
        ctx.fillStyle = probeColor;
        ctx.fillRect(px - 3, py + 10, 6, 6);
      }

      // 7. Shockwave ring on lock
      if (shockwaveRef.current) {
        const sw = shockwaveRef.current;
        ctx.save();
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = sw.alpha;
        ctx.lineWidth = 4;
        ctx.strokeRect(
          w / 2 - sw.radius,
          probeY - sw.radius * 0.45,
          sw.radius * 2,
          sw.radius * 0.9
        );
        ctx.restore();
        sw.radius += dt * 360;
        sw.alpha -= dt * 1.9;
        if (sw.alpha <= 0) shockwaveRef.current = null;
      }

      // 8. Pixel particles
      if (particlesRef.current.length > 0) {
        const nextParticles: Particle[] = [];
        for (const pt of particlesRef.current) {
          pt.life += dt;
          if (pt.life < pt.maxLife) {
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            ctx.save();
            ctx.globalAlpha = 1 - pt.life / pt.maxLife;
            ctx.fillStyle = pt.color;
            ctx.fillRect(
              Math.round(pt.x / PIXEL_SCALE) * PIXEL_SCALE,
              Math.round(pt.y / PIXEL_SCALE) * PIXEL_SCALE,
              pt.size,
              pt.size
            );
            ctx.restore();
            nextParticles.push(pt);
          }
        }
        particlesRef.current = nextParticles;
      }

      // 9. Brief HN Bait amber screen caution flash
      if (isTrap && !reducedMotionRef.current) {
        const flashAlpha = 0.08 + Math.abs(Math.sin(tSec * 14)) * 0.1;
        ctx.fillStyle = `rgba(245, 158, 11, ${flashAlpha})`;
        ctx.fillRect(0, 0, w, h);
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-screen w-screen"
      style={{ imageRendering: "pixelated" }}
    />
  );
}
