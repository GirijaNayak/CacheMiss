import type { TierKey } from "@/lib/scoring";

const MUTE_STORAGE_KEY = "cachemiss_muted";

let audioCtx: AudioContext | null = null;
let cachedMuted: boolean | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (isMuted()) return null;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (!audioCtx) {
    try {
      audioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

export function isMuted(): boolean {
  if (cachedMuted !== null) return cachedMuted;
  if (typeof window === "undefined") return false;
  try {
    cachedMuted = window.localStorage.getItem(MUTE_STORAGE_KEY) === "1";
  } catch {
    cachedMuted = false;
  }
  return cachedMuted;
}

export function setMuted(muted: boolean): void {
  cachedMuted = muted;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
    } catch {
      // Ignore storage errors
    }
  }
}

export function toggleMuted(): boolean {
  const next = !isMuted();
  setMuted(next);
  return next;
}

function playTone(params: {
  type: OscillatorType;
  startFreq: number;
  endFreq?: number;
  duration: number;
  gain?: number;
  delay?: number;
}) {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const startTime = ctx.currentTime + (params.delay ?? 0);
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc.type = params.type;
    osc.frequency.setValueAtTime(params.startFreq, startTime);
    if (params.endFreq !== undefined && params.endFreq !== params.startFreq) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, params.endFreq),
        startTime + params.duration
      );
    }

    const peak = params.gain ?? 0.08;
    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.linearRampToValueAtTime(peak, startTime + 0.008);
    gainNode.gain.exponentialRampToValueAtTime(
      0.0001,
      startTime + params.duration
    );

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + params.duration + 0.02);
  } catch {
    // Never throw on Web Audio failure
  }
}

/** Ultra-subtle mechanical tick when typing */
export function playKeyTick(): void {
  playTone({
    type: "triangle",
    startFreq: 680,
    endFreq: 420,
    duration: 0.025,
    gain: 0.02,
  });
}

/** Low square-wave double-blip on wrong or duplicate guess */
export function playErrorBuzz(): void {
  playTone({
    type: "square",
    startFreq: 170,
    endFreq: 130,
    duration: 0.075,
    gain: 0.06,
    delay: 0,
  });
  playTone({
    type: "square",
    startFreq: 140,
    endFreq: 95,
    duration: 0.11,
    gain: 0.06,
    delay: 0.085,
  });
}

/** Rising retro synth launch whoosh */
export function playDiveStart(): void {
  playTone({
    type: "sawtooth",
    startFreq: 160,
    endFreq: 540,
    duration: 0.18,
    gain: 0.055,
  });
}

/** Ascending crystalline chiptune ping as probe crosses tier index (0..5) */
export function playLayerPing(tierIndex: number): void {
  const scale = [330, 392, 493.88, 587.33, 740, 880];
  const freq = scale[Math.max(0, Math.min(scale.length - 1, tierIndex))];
  playTone({
    type: "triangle",
    startFreq: freq,
    endFreq: freq * 1.12,
    duration: 0.09,
    gain: 0.065,
  });
}

/** Springy retro buzz-boing when HN Bait trap yanks the probe back up */
export function playTrapBoing(): void {
  playTone({
    type: "sawtooth",
    startFreq: 520,
    endFreq: 190,
    duration: 0.14,
    gain: 0.07,
    delay: 0,
  });
  playTone({
    type: "square",
    startFreq: 210,
    endFreq: 420,
    duration: 0.16,
    gain: 0.065,
    delay: 0.13,
  });
  playTone({
    type: "triangle",
    startFreq: 380,
    endFreq: 290,
    duration: 0.12,
    gain: 0.055,
    delay: 0.27,
  });
}

/** Final lock-in tone tailored to the landed tier */
export function playLockChime(tier: TierKey): void {
  if (tier === "miss") {
    playTone({
      type: "sawtooth",
      startFreq: 210,
      endFreq: 75,
      duration: 0.26,
      gain: 0.065,
    });
    return;
  }

  if (tier === "deep_cut" || tier === "root_cause") {
    // Triumphant 3-note 8-bit arpeggio chord
    const notes =
      tier === "root_cause" ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      playTone({
        type: "triangle",
        startFreq: freq,
        duration: i === notes.length - 1 ? 0.26 : 0.1,
        gain: 0.075,
        delay: i * 0.075,
      });
    });
    return;
  }

  if (tier === "hn_bait") {
    playTone({
      type: "square",
      startFreq: 280,
      endFreq: 240,
      duration: 0.12,
      gain: 0.055,
    });
    return;
  }

  // Common / Middleware / Kernel clean confirmation
  const base = tier === "rare" ? 587.33 : tier === "uncommon" ? 493.88 : 392;
  playTone({
    type: "triangle",
    startFreq: base,
    duration: 0.09,
    gain: 0.065,
    delay: 0,
  });
  playTone({
    type: "triangle",
    startFreq: base * 1.25,
    duration: 0.16,
    gain: 0.07,
    delay: 0.07,
  });
}
