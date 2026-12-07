const SOUND_STORAGE_KEY = "koala-sound-v1";
const PREFERENCES_STORAGE_KEY = "koala-preferences-v1";

export type GameSound =
  | "gameStart"
  | "endGame"
  | "makeMove"
  | "oppMove"
  | "bingo"
  | "challengeUpheld"
  | "challengeDenied"
  | "lowTime"
  | "chat"
  | "matchReq"
  | "puzzleWrong";

export type TactileCue = "tick" | "tile" | "start";

const SOUND_FILES: Record<GameSound | TactileCue, string> = {
  tile: "/sounds/tile.wav",
  tick: "/sounds/tick.wav",
  start: "/sounds/startgame.wav",
  gameStart: "/sounds/startgame.wav",
  endGame: "/sounds/endgame.wav",
  makeMove: "/sounds/makemove.wav",
  oppMove: "/sounds/oppmove.wav",
  bingo: "/sounds/bingo.wav",
  challengeUpheld: "/sounds/challenge_upheld.wav",
  challengeDenied: "/sounds/challenge_denied.wav",
  lowTime: "/sounds/low_time.wav",
  chat: "/sounds/chat.wav",
  matchReq: "/sounds/match_req.wav",
  puzzleWrong: "/sounds/puzzle_wrong.wav",
};

const SOUND_BASE_GAINS: Record<GameSound | TactileCue, number> = {
  tile: 0.72,
  tick: 0.35,
  start: 0.65,
  gameStart: 0.72,
  endGame: 0.68,
  makeMove: 0.68,
  oppMove: 0.64,
  bingo: 0.82,
  challengeUpheld: 0.74,
  challengeDenied: 0.7,
  lowTime: 0.56,
  chat: 0.52,
  matchReq: 0.68,
  puzzleWrong: 0.6,
};

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let unlockInstalled = false;
let audioSessionSet = false;
let unlocked = false;
let unlockingPromise: Promise<boolean> | null = null;
let preloadStarted = false;
let silentWavUrl: string | null = null;

const bufferCache = new Map<string, AudioBuffer>();
const pendingDecode = new Map<string, Promise<AudioBuffer | null>>();
const pendingQueue: Array<{ key: GameSound | TactileCue; ts: number }> = [];

function isAutomatedBrowser(): boolean {
  if (typeof navigator === "undefined") return true;
  return Boolean(navigator.webdriver);
}

/**
 * iOS Safari (16.4+) defaults AudioSession to interrupting music/podcasts.
 * Match Woogles (`boop.ts`) by opting into `"ambient"` so SFX mixes nicely
 * and obeys the device mute switch. No-op where Audio Session API is absent.
 */
function configureAmbientAudioSession(): void {
  if (audioSessionSet || typeof navigator === "undefined") return;
  audioSessionSet = true;
  try {
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== "ambient") {
      session.type = "ambient";
    }
  } catch {
    // Ignore on browsers without AudioSession API
  }
}

/**
 * 50ms of pure PCM silence (Woogles silent WAV unlock trick):
 * safely unlocks mobile Safari media playback inside a user gesture without
 * ever leaking an audible burst from muted sample elements.
 */
function getSilentWavUrl(): string | null {
  if (silentWavUrl) return silentWavUrl;
  if (typeof URL === "undefined" || typeof Blob === "undefined") return null;
  try {
    const sampleRate = 8000;
    const sampleCount = 400;
    const dataSize = sampleCount * 2;
    const buf = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buf);
    const ascii = (offset: number, text: string) => {
      for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
    };
    ascii(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    ascii(8, "WAVE");
    ascii(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    ascii(36, "data");
    view.setUint32(40, dataSize, true);
    silentWavUrl = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
    return silentWavUrl;
  } catch {
    return null;
  }
}

function getAudioContextCtor(): (new () => AudioContext) | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined" || isAutomatedBrowser()) return null;
  try {
    if (audioCtx && audioCtx.state !== "closed") return audioCtx;
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    configureAmbientAudioSession();
    audioCtx = new Ctor();
    masterGain = null;
    installUnlockListeners();
    return audioCtx;
  } catch {
    return null;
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
  if (typeof window === "undefined") return 0.9;
  try {
    const rawPrefs = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (rawPrefs) {
      const parsed = JSON.parse(rawPrefs) as { soundVolume?: unknown };
      if (parsed.soundVolume === "soft") return 0.5;
      if (parsed.soundVolume === "crisp") return 1.2;
    }
  } catch {
    // ignore storage errors
  }
  return 0.9;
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
  const volume = Math.max(0, Math.min(1.3, getVolumeMultiplier()));
  masterGain.gain.setValueAtTime(volume, ctx.currentTime);
  return masterGain;
}

async function loadSoundBuffer(ctx: AudioContext, src: string): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(src);
  if (cached) return cached;
  const existing = pendingDecode.get(src);
  if (existing) return existing;

  const task = (async () => {
    try {
      const res = await fetch(src, { cache: "force-cache" });
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      bufferCache.set(src, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      pendingDecode.delete(src);
    }
  })();
  pendingDecode.set(src, task);
  return task;
}

function preloadCoreSounds(ctx: AudioContext): void {
  if (preloadStarted || !isSoundEnabled() || isAutomatedBrowser()) return;
  preloadStarted = true;
  // Preload core gameplay cues cleanly in the background once unlocked
  for (const key of ["tile", "makeMove", "oppMove", "gameStart", "endGame", "bingo"] as const) {
    void loadSoundBuffer(ctx, SOUND_FILES[key]);
  }
}

function playDecoded(
  ctx: AudioContext,
  buffer: AudioBuffer,
  key: GameSound | TactileCue,
): void {
  try {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    // Slight organic pitch variation on rapid wood tile taps
    if (key === "tile" || key === "tick") {
      src.playbackRate.value = 0.965 + Math.random() * 0.07;
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(SOUND_BASE_GAINS[key] ?? 0.7, ctx.currentTime);
    src.connect(g);
    g.connect(getMaster(ctx));
    src.start(0);
    src.onended = () => {
      try {
        src.disconnect();
        g.disconnect();
      } catch {
        // already disconnected
      }
    };
  } catch {
    // ignore transient audio graph failure
  }
}

function flushPendingQueue(ctx: AudioContext): void {
  const cutoff = Date.now() - 2500;
  const items = pendingQueue.splice(0, pendingQueue.length);
  for (const item of items) {
    if (item.ts < cutoff) continue;
    if (!isSoundEnabled()) continue;
    const srcUrl = SOUND_FILES[item.key];
    const cached = bufferCache.get(srcUrl);
    if (cached) {
      playDecoded(ctx, cached, item.key);
    } else {
      void loadSoundBuffer(ctx, srcUrl).then((buf) => {
        if (buf && (ctx.state as string) === "running") {
          playDecoded(ctx, buf, item.key);
        }
      });
    }
  }
}

/** Resume/prime audio context & iOS ambient session safely inside a gesture. */
export function unlockAudio(): void {
  if (!isSoundEnabled() || isAutomatedBrowser()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (unlocked && (ctx.state as string) === "running") {
    preloadCoreSounds(ctx);
    flushPendingQueue(ctx);
    return;
  }

  if (!unlockingPromise) {
    unlockingPromise = (async () => {
      try {
        configureAmbientAudioSession();
        if ((ctx.state as string) !== "running") {
          await ctx.resume();
        }
        // Prime WebAudio graph with a zero-sample node
        const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);

        // Silent WAV element prime for iOS Safari 16+ audio element unlock parity
        const wavUrl = getSilentWavUrl();
        if (wavUrl && typeof Audio !== "undefined") {
          const el = new Audio(wavUrl);
          el.volume = 0;
          await el.play().catch(() => {});
          el.pause();
        }
        unlocked = (ctx.state as string) === "running";
        if (unlocked) {
          preloadCoreSounds(ctx);
          flushPendingQueue(ctx);
        }
        return unlocked;
      } catch {
        return false;
      } finally {
        unlockingPromise = null;
      }
    })();
  }
}

function installUnlockListeners(): void {
  if (unlockInstalled || typeof window === "undefined" || typeof document === "undefined") {
    return;
  }
  unlockInstalled = true;

  const onGesture = () => {
    if (isSoundEnabled()) unlockAudio();
  };
  for (const evt of ["pointerdown", "touchstart", "touchend", "keydown", "click"]) {
    window.addEventListener(evt, onGesture, { capture: true, passive: true });
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && isSoundEnabled()) unlockAudio();
  });
}

function triggerCue(key: GameSound | TactileCue): void {
  if (!isSoundEnabled() || isAutomatedBrowser()) return;
  if (typeof document !== "undefined" && document.hidden) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  if ((ctx.state as string) !== "running") {
    // Queue the sound cleanly for immediate playback once gesture unlock resolves
    if (pendingQueue.length < 4) {
      pendingQueue.push({ key, ts: Date.now() });
    }
    unlockAudio();
    return;
  }

  unlocked = true;
  preloadCoreSounds(ctx);
  const srcUrl = SOUND_FILES[key];
  const cached = bufferCache.get(srcUrl);
  if (cached) {
    playDecoded(ctx, cached, key);
    return;
  }

  void loadSoundBuffer(ctx, srcUrl).then((buf) => {
    if (buf && (ctx.state as string) === "running" && isSoundEnabled()) {
      playDecoded(ctx, buf, key);
    }
  });
}

/** Tactile board/rack wood-tile clack or light UI tap. */
export function playTactileCue(kind: TactileCue = "tick"): void {
  triggerCue(kind);
}

/** Gameplay & clubroom audio events (modeled on Woogles' warm acoustic cues). */
export function playGameSound(kind: GameSound): void {
  triggerCue(kind);
}
