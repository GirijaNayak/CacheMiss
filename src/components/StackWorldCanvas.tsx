"use client";

import { useEffect, useRef } from "react";
import { formatHexAddress, type TierKey } from "@/lib/scoring";

export type WorldMode = "idle" | "prompt" | "diving" | "locked" | "dimmed";

interface StackWorldCanvasProps {
  cameraBytes: number;
  diveVelocity?: number;
  mode?: WorldMode;
  activeTier?: TierKey | null;
  typingPulseKey?: number;
  errorPulseKey?: number;
  lockBurstKey?: number;
  trapActive?: boolean;
}

const PIXEL_SCALE = 4;
const PX_PER_BYTE = 0.48;

interface LayerStamp {
  bytes: number;
  label: string;
  pointsLabel: string;
  color: string;
  bg: string;
}

const LAYER_STAMPS: LayerStamp[] = [
  {
    bytes: 256,
    label: "SURFACE // UI",
    pointsLabel: "+10",
    color: "#38BDF8",
    bg: "#091829",
  },
  {
    bytes: 384,
    label: "HN BAIT",
    pointsLabel: "+15",
    color: "#F59E0B",
    bg: "#1f1504",
  },
  {
    bytes: 1024,
    label: "MIDDLEWARE",
    pointsLabel: "+30",
    color: "#3B82F6",
    bg: "#08142b",
  },
  {
    bytes: 2048,
    label: "KERNEL",
    pointsLabel: "+60",
    color: "#22C55E",
    bg: "#051a0f",
  },
  {
    bytes: 3072,
    label: "ASSEMBLY",
    pointsLabel: "+85",
    color: "#A855F7",
    bg: "#150a26",
  },
  {
    bytes: 4096,
    label: "ROOT CAUSE",
    pointsLabel: "+100",
    color: "#F97316",
    bg: "#260d05",
  },
];

const RULER_MAJOR_BYTES = [0, 256, 384, 1024, 2048, 3072, 4096];

const TIER_COLORS: Record<TierKey, string> = {
  miss: "#EF4444",
  common: "#38BDF8",
  hn_bait: "#F59E0B",
  uncommon: "#3B82F6",
  rare: "#22C55E",
  deep_cut: "#A855F7",
  root_cause: "#F97316",
};

const SKY_HEX_TICKS = ["0", "1", "0x", "01", "10", "FF", "00"];
const UI_CODE_GLYPHS = ["< />", "{ }", "[ ]", "<div>", "CSS"];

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
  cameraBytes,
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

  const stateRef = useRef({
    cameraBytes,
    diveVelocity,
    mode,
    activeTier,
    trapActive,
  });
  stateRef.current = {
    cameraBytes,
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

  // Typing sparks from the logic probe collar
  useEffect(() => {
    if (typingPulseKey === 0 || reducedMotionRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.clientWidth || window.innerWidth;
    const py =
      probeScreenYRef.current ??
      (canvas.clientHeight || window.innerHeight) * 0.62;
    for (let i = 0; i < 4; i++) {
      particlesRef.current.push({
        x: w / 2 + (Math.random() - 0.5) * 10,
        y: py - 22,
        vx: (Math.random() - 0.5) * 60,
        vy: -35 - Math.random() * 55,
        life: 0,
        maxLife: 0.3,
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
    const py =
      probeScreenYRef.current ??
      (canvas.clientHeight || window.innerHeight) * 0.62;
    for (let i = 0; i < 12; i++) {
      particlesRef.current.push({
        x: w / 2 + (Math.random() - 0.5) * 14,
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
    const py =
      probeScreenYRef.current ??
      (canvas.clientHeight || window.innerHeight) * 0.35;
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
      camBytes: number,
      anchorScreenY: number
    ) => {
      const vw = offscreen.width;
      const vh = offscreen.height;
      const vPxPerByte = PX_PER_BYTE / PIXEL_SCALE;
      const anchorVy = anchorScreenY / PIXEL_SCALE;

      const bToVy = (b: number) => Math.floor(anchorVy + (b - camBytes) * vPxPerByte);

      octx.fillStyle = "#060b14";
      octx.fillRect(0, 0, vw, vh);

      const fillBand = (bTop: number, bBot: number, color: string) => {
        const y1 = bToVy(bTop);
        const y2 = bToVy(bBot);
        if (y2 < 0 || y1 > vh) return null;
        const cy1 = Math.max(0, y1);
        const cy2 = Math.min(vh, y2);
        octx.fillStyle = color;
        octx.fillRect(0, cy1, vw, cy2 - cy1);
        return { y1, y2 };
      };

      // -------------------------------------------------------------
      // 1. HARDWARE SURFACE HORIZON (-900 B to 120 B; 0x0000 PCB Bus Rail)
      // -------------------------------------------------------------
      const sky = fillBand(-900, 120, "#07101c");
      if (sky) {
        const y0 = bToVy(0);
        const bandH = Math.max(10, Math.floor((y0 - Math.max(-40, sky.y1)) / 4));
        const skyColors = ["#050912", "#060e1a", "#081424", "#0b1a2e"];
        skyColors.forEach((c, idx) => {
          const sy = y0 - (4 - idx) * bandH;
          if (sy + bandH >= 0 && sy <= vh) {
            octx.fillStyle = c;
            octx.fillRect(0, Math.max(0, sy), vw, bandH + 1);
          }
        });

        // Subtle drifting binary/hex pixel ticks in CRT backdrop (low contrast)
        for (let i = 0; i < 28; i++) {
          const tx = (i * 59 + 13) % vw;
          const drift = Math.floor((tSec * 2 + i * 11) % 66);
          const ty = y0 - 14 - drift;
          if (ty >= 0 && ty < y0 - 6) {
            const bright = Math.sin(tSec * 1.8 + i) > 0.45;
            octx.fillStyle = bright ? "#1e3a5f" : "#0f2238";
            octx.fillRect(tx, ty, 1, 2);
          }
        }

        // LEFT SURFACE PROP: Retro CRT Workstation / Dev Terminal sitting on 0x0000 Bus Rail
        if (y0 > -25 && y0 < vh + 30) {
          const crtX = Math.floor(vw * 0.18);
          const crtY = y0 - 14;
          // Desk stand / base
          octx.fillStyle = "#334155";
          octx.fillRect(crtX + 2, y0 - 2, 14, 2);
          // Monitor casing
          octx.fillStyle = "#475569";
          octx.fillRect(crtX + 1, crtY, 16, 12);
          octx.fillStyle = "#64748b";
          octx.fillRect(crtX + 2, crtY + 1, 14, 1);
          // Dark CRT screen glass
          octx.fillStyle = "#040c08";
          octx.fillRect(crtX + 3, crtY + 2, 12, 8);
          // Blinking emerald green `>_` cursor inside CRT screen
          octx.fillStyle = "#22C55E";
          octx.fillRect(crtX + 4, crtY + 4, 1, 1);
          octx.fillRect(crtX + 5, crtY + 5, 1, 1);
          octx.fillRect(crtX + 4, crtY + 6, 1, 1);
          if (Math.sin(tSec * 4.5) > -0.1) {
            octx.fillStyle = "#4ADE80";
            octx.fillRect(crtX + 7, crtY + 6, 2, 1);
          }
          // Tiny keyboard deck next to CRT
          octx.fillStyle = "#334155";
          octx.fillRect(crtX + 18, y0 - 2, 7, 2);
          octx.fillStyle = "#94A3B8";
          octx.fillRect(crtX + 19, y0 - 2, 1, 1);
          octx.fillRect(crtX + 21, y0 - 2, 1, 1);
          octx.fillRect(crtX + 23, y0 - 2, 1, 1);
        }

        // RIGHT SURFACE PROP: Network Switch / Server Rack sitting on 0x0000 Bus Rail
        if (y0 > -25 && y0 < vh + 30) {
          const rackX = Math.floor(vw * 0.75);
          const rackY = y0 - 15;
          // Rack chassis
          octx.fillStyle = "#1e293b";
          octx.fillRect(rackX, rackY, 14, 15);
          octx.fillStyle = "#334155";
          octx.fillRect(rackX, rackY, 14, 1);
          octx.fillRect(rackX, rackY, 1, 15);
          octx.fillRect(rackX + 13, rackY, 1, 15);
          // Port vents
          octx.fillStyle = "#090f1a";
          octx.fillRect(rackX + 2, rackY + 3, 10, 2);
          octx.fillRect(rackX + 2, rackY + 7, 10, 2);
          octx.fillRect(rackX + 2, rackY + 11, 10, 2);
          // 3 tiny blinking status LEDs (green / cyan / amber)
          octx.fillStyle = Math.sin(tSec * 5) > 0 ? "#22C55E" : "#14532d";
          octx.fillRect(rackX + 3, rackY + 3, 1, 1);
          octx.fillStyle = Math.cos(tSec * 4.2) > 0 ? "#38BDF8" : "#0c4a6e";
          octx.fillRect(rackX + 6, rackY + 7, 1, 1);
          octx.fillStyle = Math.sin(tSec * 7.5) > 0.2 ? "#F59E0B" : "#78350F";
          octx.fillRect(rackX + 9, rackY + 11, 1, 1);
        }

        // 0x0000 HARDWARE PCB BUS & DIGITAL SQUARE CLOCK RAIL
        if (y0 >= -6 && y0 <= vh + 8) {
          // Flat-topped digital square clock wave travelling left-to-right above rail
          const clockPeriod = 12;
          const clockShift = Math.floor(tSec * 14);
          let prevHigh: boolean | null = null;
          for (let x = 0; x < vw; x++) {
            const phase = (x + clockShift) % clockPeriod;
            const high = phase < clockPeriod / 2;
            const cy = high ? y0 - 4 : y0 - 1;
            octx.fillStyle = "#22D3EE";
            octx.fillRect(x, cy, 1, 1);
            // Vertical rising/falling edge connecting HIGH and LOW
            if (prevHigh !== null && prevHigh !== high) {
              octx.fillRect(x, y0 - 4, 1, 4);
            }
            prevHigh = high;
          }

          // Main PCB copper/cyan bus bar
          octx.fillStyle = "#083344";
          octx.fillRect(0, y0, vw, 3);
          octx.fillStyle = "#38BDF8";
          octx.fillRect(0, y0, vw, 1);
          octx.fillStyle = "#D97706";
          octx.fillRect(0, y0 + 2, vw, 1);

          // Occasional bright data pulses along the copper trace
          for (let p = 0; p < 3; p++) {
            const px = Math.floor((tSec * 55 + p * (vw / 3)) % vw);
            octx.fillStyle = "#FACC15";
            octx.fillRect(px, y0, 3, 1);
          }

          // Tiny gold edge-connector contact pins underneath the rail
          for (let x = 2; x < vw; x += 4) {
            octx.fillStyle = "#FACC15";
            octx.fillRect(x, y0 + 3, 2, 2);
            octx.fillStyle = "#B45309";
            octx.fillRect(x, y0 + 5, 2, 1);
          }
        }
      }

      // -------------------------------------------------------------
      // 2. #0 SURFACE // UI (120 B to 320 B) — DOM Trees & Wireframe UI
      // -------------------------------------------------------------
      const uiBand = fillBand(120, 320, "#0b1626");
      if (uiBand) {
        // Faint wireframe UI grid
        octx.fillStyle = "#112238";
        for (let y = uiBand.y1 + 6; y < uiBand.y2 - 2; y += 8) {
          if (y >= 0 && y <= vh) octx.fillRect(0, y, vw, 1);
        }
        for (let x = 0; x < vw; x += 16) {
          const top = Math.max(0, uiBand.y1);
          const hRect = Math.min(vh, uiBand.y2) - top;
          if (hRect > 0) octx.fillRect(x, top, 1, hRect);
        }

        // Pixel DOM Tree & miniature component frames
        const yMid = bToVy(220);
        if (yMid > -20 && yMid < vh + 20) {
          for (let i = 0; i < 4; i++) {
            const bx = Math.floor(30 + i * Math.max(58, vw / 4.3));
            if (bx > vw - 22) continue;
            // DOM tree connector lines above component frame
            octx.fillStyle = "#1d4ed8";
            octx.fillRect(bx + 7, yMid - 10, 1, 4);
            octx.fillRect(bx + 2, yMid - 6, 11, 1);
            octx.fillRect(bx + 2, yMid - 5, 1, 3);
            octx.fillRect(bx + 12, yMid - 5, 1, 3);

            // Component wireframe window
            octx.fillStyle = "#132945";
            octx.fillRect(bx, yMid - 2, 16, 10);
            octx.fillStyle = "#38BDF8";
            octx.fillRect(bx, yMid - 2, 16, 2);
            octx.fillStyle = "#EF4444";
            octx.fillRect(bx + 1, yMid - 2, 1, 1);
            octx.fillStyle = "#FACC15";
            octx.fillRect(bx + 3, yMid - 2, 1, 1);
            // Wireframe UI lines inside frame
            octx.fillStyle = "#38BDF8";
            octx.fillRect(bx + 2, yMid + 2, 6, 1);
            octx.fillStyle = "#475569";
            octx.fillRect(bx + 2, yMid + 4, 11, 1);
            octx.fillRect(bx + 2, yMid + 6, 8, 1);
          }
        }
      }

      // -------------------------------------------------------------
      // 3. #1 HN BAIT (320 B to 640 B)
      // -------------------------------------------------------------
      const baitBand = fillBand(320, 640, "#1c1406");
      if (baitBand) {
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

        const by = bToVy(460);
        if (by > -12 && by < vh + 12) {
          for (let x = 36; x < vw - 24; x += 58) {
            const blink = Math.sin(tSec * 6 + x) > 0;
            octx.fillStyle = blink ? "#FBBF24" : "#78350F";
            octx.fillRect(x, by - 4, 3, 3);
            octx.fillStyle = "#D97706";
            octx.fillRect(x + 16, by - 2, 5, 1);
            octx.fillRect(x + 17, by, 3, 1);
            octx.fillRect(x + 16, by + 2, 5, 1);
          }
        }
      }

      // -------------------------------------------------------------
      // 4. #2 MIDDLEWARE (640 B to 1480 B)
      // -------------------------------------------------------------
      const midBand = fillBand(640, 1480, "#081226");
      if (midBand) {
        const pipeBytes = [820, 1050, 1300];
        pipeBytes.forEach((pb, idx) => {
          const py = bToVy(pb);
          if (py >= -6 && py <= vh + 6) {
            octx.fillStyle = "#172554";
            octx.fillRect(0, py - 2, vw, 4);
            octx.fillStyle = "#1e3a8a";
            octx.fillRect(0, py - 1, vw, 1);
            const dir = idx % 2 === 0 ? 1 : -1;
            for (let p = 0; p < 5; p++) {
              const rawX = (p * 68 + tSec * 42 * dir) % vw;
              const px = rawX < 0 ? rawX + vw : rawX;
              octx.fillStyle = p % 2 === 0 ? "#38BDF8" : "#60A5FA";
              octx.fillRect(Math.floor(px), py - 1, 5, 2);
            }
          }
        });

        const ryTop = bToVy(720);
        const ryBot = bToVy(1400);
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
      // 5. #3 KERNEL (1480 B to 2560 B)
      // -------------------------------------------------------------
      const kernBand = fillBand(1480, 2560, "#05160e");
      if (kernBand) {
        const traceBytes = [1650, 1950, 2240, 2440];
        traceBytes.forEach((tb, idx) => {
          const ty = bToVy(tb);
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

        const my = bToVy(2080);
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
      // 6. #4 ASSEMBLY (2560 B to 3584 B)
      // -------------------------------------------------------------
      const asmBand = fillBand(2560, 3584, "#110921");
      if (asmBand) {
        const busBytes = [2740, 3050, 3360];
        busBytes.forEach((bb, idx) => {
          const by = bToVy(bb);
          if (by >= -10 && by <= vh + 10) {
            octx.fillStyle = "#2e1065";
            octx.fillRect(0, by, vw, 3);
            for (let x = 26 + idx * 19; x < vw - 20; x += 54) {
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
      // 7. #5 ROOT CAUSE (3584 B to 4800 B)
      // -------------------------------------------------------------
      const coreBand = fillBand(3584, 4800, "#1c0a04");
      if (coreBand) {
        const subBands = [
          { from: 3584, to: 3920, color: "#260d05" },
          { from: 3920, to: 4250, color: "#3b1406" },
          { from: 4250, to: 4800, color: "#541d07" },
        ];
        subBands.forEach((sb) => fillBand(sb.from, sb.to, sb.color));

        const cy = bToVy(4096);
        if (cy >= -30 && cy <= vh + 40) {
          for (let x = 12; x < vw - 12; x += 24) {
            const pulse = Math.sin(tSec * 3.8 + x * 0.15) > 0;
            octx.fillStyle = pulse ? "#FACC15" : "#F97316";
            octx.fillRect(x, cy + 6, 4, 4);
            octx.fillStyle = "#9A3412";
            octx.fillRect(x + 4, cy + 7, 16, 2);
          }
        }

        for (let i = 0; i < 20; i++) {
          const ex = (i * 37 + 11) % vw;
          const rise = (tSec * 22 + i * 19) % 45;
          const ey = bToVy(4380) - Math.floor(rise);
          if (ey >= Math.max(0, coreBand.y1) && ey < vh) {
            octx.fillStyle = i % 2 === 0 ? "#FACC15" : "#FB923C";
            octx.fillRect(ex, ey, 1, 1);
          }
        }
      }

      // Layer boundary crisp 1-vpx lines
      [120, 320, 640, 1480, 2560, 3584].forEach((boundaryB, idx) => {
        const by = bToVy(boundaryB);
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
        cameraBytes: camBytes,
        diveVelocity: vel,
        mode: curMode,
        activeTier: curTier,
        trapActive: isTrap,
      } = stateRef.current;

      const targetProbeY =
        curMode === "diving" || curMode === "locked" ? h * 0.35 : h * 0.64;
      if (probeScreenYRef.current === null) {
        probeScreenYRef.current = targetProbeY;
      } else {
        probeScreenYRef.current +=
          (targetProbeY - probeScreenYRef.current) * Math.min(1, dt * 10);
      }
      const probeY = probeScreenYRef.current;

      recoilOffsetRef.current *= Math.pow(0.001, dt);
      if (Math.abs(recoilOffsetRef.current) < 0.2) recoilOffsetRef.current = 0;

      const anchorScreenY =
        curMode === "diving" || curMode === "locked" ? probeY : h * 0.72;

      // 1. Render chunky pixel-art world & blit crisp
      drawPixelWorld(tSec, camBytes, anchorScreenY);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(offscreen, 0, 0, w, h);

      const bToScreenY = (b: number) => anchorScreenY + (b - camBytes) * PX_PER_BYTE;

      // 2. Subtle low-contrast binary/hex sky ticks & Layer #0 `< />` / `{ }` glyphs
      if (curMode !== "dimmed") {
        ctx.save();
        ctx.font = '700 10px var(--font-jetbrains-mono), monospace';
        ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
        for (let i = 0; i < 10; i++) {
          const sx = ((i * 137 + 40) % Math.max(200, w - 120));
          const sy = bToScreenY(-280 + (i % 5) * 48);
          if (sy > 58 && sy < bToScreenY(-25)) {
            ctx.fillText(SKY_HEX_TICKS[i % SKY_HEX_TICKS.length], sx, sy);
          }
        }
        ctx.fillStyle = "rgba(56, 189, 248, 0.16)";
        for (let i = 0; i < 5; i++) {
          const gx = Math.round(w * (0.16 + i * 0.17));
          const gy = bToScreenY(165 + (i % 2) * 88);
          if (gy > 64 && gy < h - 24) {
            ctx.fillText(UI_CODE_GLYPHS[i % UI_CODE_GLYPHS.length], gx, gy);
          }
        }
        ctx.restore();
      }

      // 3. Dim backdrop cleanly during Summary / Multiplayer / Modal
      if (curMode === "dimmed") {
        ctx.fillStyle = "rgba(7, 11, 20, 0.72)";
        ctx.fillRect(0, 0, w, h);
      } else if (curMode === "idle") {
        ctx.fillStyle = "rgba(7, 11, 20, 0.25)";
        ctx.fillRect(0, 0, w, h);
      }

      // 4. Left-edge bold pixel layer stamps
      if (curMode !== "dimmed") {
        ctx.save();
        ctx.font = '700 11px var(--font-silkscreen), "JetBrains Mono", monospace';
        ctx.textBaseline = "middle";
        LAYER_STAMPS.forEach((stamp) => {
          const sy = bToScreenY(stamp.bytes);
          if (sy < 48 || sy > h - 24) return;
          const labelText = `${stamp.label}  ${stamp.pointsLabel}`;
          const padX = 10;
          const boxW = ctx.measureText(labelText).width + padX * 2;
          const boxH = 24;
          const bx = w < 640 ? 12 : 24;
          const by = sy - boxH / 2;

          ctx.fillStyle = "#000000";
          ctx.fillRect(bx + 3, by + 3, boxW, boxH);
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

      // 5. Right-edge Vertical Memory Address Ruler (0x0000..0x1000)
      if (curMode !== "dimmed") {
        const rulerRight = w - 12;
        ctx.save();
        ctx.fillStyle = "rgba(7, 11, 20, 0.76)";
        ctx.fillRect(w - 78, 0, 78, h);
        ctx.strokeStyle = "rgba(51, 65, 85, 0.8)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(w - 78, 0);
        ctx.lineTo(w - 78, h);
        ctx.stroke();

        ctx.font = '700 10px var(--font-silkscreen), monospace';
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";

        // Minor 128B ticks
        for (let b = 0; b <= 4096; b += 128) {
          const ry = bToScreenY(b);
          if (ry < 56 || ry > h - 16) continue;
          ctx.fillStyle = "#334155";
          ctx.fillRect(rulerRight - 5, Math.round(ry), 5, 2);
        }

        // Major hex address markers
        RULER_MAJOR_BYTES.forEach((b) => {
          const ry = bToScreenY(b);
          if (ry < 56 || ry > h - 16) return;
          ctx.fillStyle = "#E2E8F0";
          ctx.fillRect(rulerRight - 10, Math.round(ry), 10, 2);
          ctx.fillStyle = b === 4096 ? "#F97316" : "#94A3B8";
          ctx.fillText(formatHexAddress(b), rulerRight - 13, ry);
        });

        // Active address pointer chevron
        const pointerY = Math.max(64, Math.min(h - 24, anchorScreenY));
        const pointerColor = curTier ? TIER_COLORS[curTier] : "#38BDF8";
        ctx.fillStyle = pointerColor;
        ctx.fillRect(w - 82, Math.round(pointerY) - 4, 8, 8);
        ctx.restore();
      }

      // 6. Speed lines along edges during fast trace
      const absVel = Math.abs(vel);
      if (!reducedMotionRef.current && absVel > 700 && curMode === "diving") {
        const alpha = Math.min(0.45, (absVel - 700) / 3000);
        ctx.save();
        ctx.fillStyle = `rgba(226, 232, 240, ${alpha})`;
        for (let i = 0; i < 8; i++) {
          const sideLeft = i % 2 === 0;
          const lx = sideLeft ? 18 + i * 16 : w - 102 - i * 14;
          const ly = (tSec * 900 + i * 137) % h;
          ctx.fillRect(lx, ly, 2, 36);
        }
        ctx.restore();
      }

      // 7. Hardware Logic Probe / Memory Pointer Needle Sprite
      if (curMode === "prompt" || curMode === "diving" || curMode === "locked") {
        const px = Math.round(w / 2);
        const hoverBob =
          curMode === "prompt" && !reducedMotionRef.current
            ? Math.sin(tSec * 3.5) * 3
            : 0;
        const py = Math.round(probeY + hoverBob + recoilOffsetRef.current);
        const probeColor = curTier ? TIER_COLORS[curTier] : "#38BDF8";

        // HN Bait amber tether pulling upward
        if (isTrap) {
          ctx.save();
          ctx.strokeStyle = "#F59E0B";
          ctx.lineWidth = 3;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(px, py - 24);
          ctx.lineTo(px, 0);
          ctx.stroke();
          ctx.restore();
        }

        // Velocity plasma trail
        if (curMode === "diving" && absVel > 160) {
          const trailLen = Math.min(72, Math.max(12, absVel * 0.02));
          const goingUp = vel < -160;
          const grad = ctx.createLinearGradient(
            px,
            goingUp ? py + 22 : py - 22,
            px,
            goingUp ? py + 22 + trailLen : py - 22 - trailLen
          );
          grad.addColorStop(0, probeColor);
          grad.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = grad;
          ctx.fillRect(
            px - 3,
            goingUp ? py + 20 : py - 20 - trailLen,
            6,
            trailLen
          );
        }

        // Crisp spark exhaust above collar during idle/diving
        if (curMode !== "locked") {
          const sparkH = 4 + Math.round(Math.abs(Math.sin(tSec * 20)) * 5);
          ctx.fillStyle = "#38BDF8";
          ctx.fillRect(px - 2, py - 24 - sparkH, 4, sparkH);
          ctx.fillStyle = "#FACC15";
          ctx.fillRect(px - 1, py - 22 - Math.floor(sparkH / 2), 2, Math.floor(sparkH / 2));
        }

        // Outer hard outline (sleek vertical hardware logic probe needle)
        ctx.fillStyle = "#000000";
        ctx.fillRect(px - 8, py - 24, 16, 4); // top cap outline
        ctx.fillRect(px - 7, py - 20, 14, 24); // barrel outline
        ctx.fillRect(px - 5, py + 4, 10, 8); // tapered collar
        ctx.fillRect(px - 2, py + 12, 4, 10); // needle tip outline

        // Top connector cap & collar
        ctx.fillStyle = "#475569";
        ctx.fillRect(px - 6, py - 22, 12, 2);
        // Dark-metallic barrel
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(px - 5, py - 18, 10, 20);
        // Metallic left highlight edge
        ctx.fillStyle = "#64748b";
        ctx.fillRect(px - 5, py - 18, 2, 20);

        // Two glowing cyan/tier LED indicator rings wrapping the barrel
        ctx.fillStyle = probeColor;
        ctx.fillRect(px - 6, py - 14, 12, 3);
        ctx.fillRect(px - 6, py - 6, 12, 3);
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(px - 2, py - 13, 3, 1);
        ctx.fillRect(px - 2, py - 5, 3, 1);

        // Tapered brass/gold collar + precision needle tip
        ctx.fillStyle = "#94A3B8";
        ctx.fillRect(px - 3, py + 4, 6, 6);
        ctx.fillStyle = "#FACC15";
        ctx.fillRect(px - 1, py + 10, 2, 8);
        ctx.fillStyle = curTier ? probeColor : "#FF4D6D";
        ctx.fillRect(px - 1, py + 18, 2, 3);
      }

      // 8. Shockwave ring on lock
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

      // 9. Pixel particles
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

      // 10. Brief HN Bait amber screen caution flash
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
