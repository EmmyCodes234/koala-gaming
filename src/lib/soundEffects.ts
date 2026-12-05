const SOUND_STORAGE_KEY = "koala-sound-v1";
const PREFERENCES_STORAGE_KEY = "koala-preferences-v1";

export type GameSound = "gameStart" | "challengeUpheld" | "challengeDenied" | "bingo" | "lowTime";
type TactileCue = "tick" | "tile" | "start";

/**
 * Web Audio sound system.
 *
 * Browser quirks this file deliberately handles:
 * - Chrome/Safari/Firefox start an AudioContext "suspended" until a real user
 *   gesture. We install capture-phase gesture listeners and resume on the first
 *   pointer/touch/key/click.
 * - iOS Safari exposes `webkitAudioContext`, can put a context into the
 *   non-standard "interrupted" state (calls, Siri, another app) and suspends it
 *   when the tab is backgrounded. We retry `resume()` on every gesture and on
 *   visibilitychange, and recreate a closed context.
 * - Safari needs the first sound to be scheduled from inside the gesture. The
 *   unlock listeners run before React handlers and prime the graph with a silent
 *   one-sample buffer.
 * - iOS hardware mute/ringer switch gates Web Audio output and cannot be
 *   detected from the page; nothing can override that, so we simply never throw.
 * - Background tabs throttle timers and may suspend audio, so cues requested
 *   while `document.hidden` are skipped instead of firing late on return.
 * - Private-mode/storage-disabled browsers throw from localStorage; all reads
 *   and writes are guarded.
 * - Rapid overlapping cues are bounded: every node is short-lived and
 *   disconnected in `onended`, routed through one master gain to avoid clipping.
 */
let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let unlockInstalled = false;
let primed = false;

function getAudioContextCtor():
  | (new () => AudioContext)
  | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (audioCtx && audioCtx.state !== "closed") return audioCtx;
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    audioCtx = new Ctor();
    masterGain = null;
    primed = false;
    installUnlockListeners();
    return audioCtx;
  } catch {
    return null;
  }
}

/** Resume/prime the context. Safe to call from any gesture handler. */
export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const state = ctx.state as string;
  if (state === "running") {
    primeContext(ctx);
    return;
  }

  try {
    const result = ctx.resume();
    if (result && typeof result.then === "function") {
      void result.then(() => primeContext(ctx)).catch(() => {});
    } else {
      primeContext(ctx);
    }
  } catch {
    // Some browsers reject resume outside a gesture; the next gesture retries.
  }
}

function installUnlockListeners(): void {
  if (unlockInstalled || typeof window === "undefined" || typeof document === "undefined") {
    return;
  }
  unlockInstalled = true;

  const onGesture = () => unlockAudio();
  for (const evt of ["pointerdown", "touchstart", "touchend", "mousedown", "keydown", "click"]) {
    // Capture phase so this runs before component handlers steal the gesture.
    window.addEventListener(evt, onGesture, { capture: true, passive: true });
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) unlockAudio();
  });
}

function primeContext(ctx: AudioContext): void {
  if (primed) return;
  primed = true;
  try {
    const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // ignore
  }
}

export function isSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const rawPrefs = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (rawPrefs) {
      const parsed = JSON.parse(rawPrefs) as { soundEnabled?: unknown };
      if (typeof parsed.soundEnabled === "boolean") return parsed.soundEnabled;
    }
    return window.localStorage.getItem(SOUND_STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

function getVolumeMultiplier(): number {
  if (typeof window === "undefined") return 1;
  try {
    const rawPrefs = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (rawPrefs) {
      const parsed = JSON.parse(rawPrefs) as { soundVolume?: unknown };
      if (parsed.soundVolume === "soft") return 0.5;
      if (parsed.soundVolume === "crisp") return 1.35;
    }
  } catch {
    // ignore storage errors
  }
  return 1;
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, enabled ? "on" : "off");
    const rawPrefs = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    const parsed = rawPrefs ? (JSON.parse(rawPrefs) as Record<string, unknown>) : {};
    const nextPrefs = { ...parsed, soundEnabled: enabled };
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(nextPrefs));
    window.dispatchEvent(new CustomEvent("koala-preferences-changed", { detail: nextPrefs }));
  } catch {
    // ignore storage errors
  }
}

function getMaster(ctx: AudioContext): GainNode {
  if (!masterGain || masterGain.context !== ctx) {
    masterGain = ctx.createGain();
    masterGain.connect(ctx.destination);
  }
  const volume = Math.max(0, Math.min(1.4, 0.55 * getVolumeMultiplier()));
  masterGain.gain.setValueAtTime(volume, ctx.currentTime);
  return masterGain;
}

type ToneOptions = {
  freq: number;
  start: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
  endFreq?: number;
};

function tone(ctx: AudioContext, master: GainNode, opts: ToneOptions): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const attack = Math.min(0.02, Math.max(0.004, opts.duration * 0.25));
  const peak = Math.max(0.0002, opts.gain ?? 0.08);

  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(Math.max(1, opts.freq), opts.start);
  if (opts.endFreq) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(1, opts.endFreq),
      opts.start + opts.duration,
    );
  }

  gain.gain.setValueAtTime(0.0001, opts.start);
  gain.gain.exponentialRampToValueAtTime(peak, opts.start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.duration);

  osc.connect(gain);
  gain.connect(master);
  osc.start(opts.start);
  osc.stop(opts.start + opts.duration + 0.03);
  osc.onended = () => {
    try {
      osc.disconnect();
      gain.disconnect();
    } catch {
      // already disconnected
    }
  };
}

function withContext(run: (ctx: AudioContext, master: GainNode, now: number) => void): void {
  if (!isSoundEnabled()) return;
  if (typeof document !== "undefined" && document.hidden) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  const state = ctx.state as string;
  if (state !== "running") {
    // Never schedule on a suspended/interrupted context: AudioContext.currentTime
    // is frozen, so the nodes would all fire in a burst when the user finally
    // interacts. Resume for the next cue and drop this one instead.
    unlockAudio();
    return;
  }

  try {
    run(ctx, getMaster(ctx), ctx.currentTime + 0.012);
  } catch {
    // A blocked/closed audio graph must never break gameplay.
  }
}

/** Plays a soft tactile wood-tile clack or light UI tick if sound is enabled. */
export function playTactileCue(kind: TactileCue = "tick"): void {
  withContext((ctx, master, now) => {
    if (kind === "tile") {
      tone(ctx, master, {
        freq: 520,
        endFreq: 190,
        start: now,
        duration: 0.055,
        type: "triangle",
        gain: 0.06,
      });
      return;
    }

    if (kind === "start") {
      tone(ctx, master, { freq: 440, endFreq: 660, start: now, duration: 0.11, gain: 0.05 });
      return;
    }

    tone(ctx, master, {
      freq: 640,
      endFreq: 340,
      start: now,
      duration: 0.035,
      type: "sine",
      gain: 0.035,
    });
  });
}

/**
 * Gameplay cues.
 * - gameStart: a new match has begun.
 * - challengeUpheld: the challenge succeeded; the opponent's play is rejected.
 * - challengeDenied: the challenge failed; the opponent's word stands.
 * - bingo: a seven-tile play (50 point bonus).
 */
export function playGameSound(kind: GameSound): void {
  withContext((ctx, master, now) => {
    if (kind === "gameStart") {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        tone(ctx, master, {
          freq,
          start: now + i * 0.09,
          duration: 0.24,
          type: "triangle",
          gain: 0.07,
        });
      });
      tone(ctx, master, {
        freq: 130.81,
        start: now,
        duration: 0.5,
        type: "sine",
        gain: 0.045,
      });
      return;
    }

    if (kind === "challengeUpheld") {
      const notes = [523.25, 783.99, 1046.5, 1567.98];
      notes.forEach((freq, i) => {
        tone(ctx, master, {
          freq,
          start: now + i * 0.075,
          duration: 0.2,
          type: i % 2 === 0 ? "triangle" : "sine",
          gain: 0.07,
        });
      });
      return;
    }

    if (kind === "challengeDenied") {
      const notes = [392, 349.23, 261.63];
      notes.forEach((freq, i) => {
        tone(ctx, master, {
          freq,
          start: now + i * 0.095,
          duration: 0.22,
          type: "sawtooth",
          gain: 0.045,
        });
      });
      tone(ctx, master, {
        freq: 196,
        endFreq: 130.81,
        start: now + 0.02,
        duration: 0.38,
        type: "sine",
        gain: 0.04,
      });
      return;
    }

    if (kind === "lowTime") {
      tone(ctx, master, {
        freq: 880,
        endFreq: 660,
        start: now,
        duration: 0.08,
        type: "triangle",
        gain: 0.055,
      });
      return;
    }

    // bingo
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((freq, i) => {
      tone(ctx, master, {
        freq,
        start: now + i * 0.065,
        duration: 0.18,
        type: i % 2 === 0 ? "triangle" : "sine",
        gain: 0.07,
      });
    });
    tone(ctx, master, {
      freq: 2093,
      start: now + 0.1,
      duration: 0.4,
      type: "sine",
      gain: 0.03,
    });
    tone(ctx, master, {
      freq: 523.25,
      start: now + 0.12,
      duration: 0.45,
      type: "triangle",
      gain: 0.05,
    });
  });
}
