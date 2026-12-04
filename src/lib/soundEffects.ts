const SOUND_STORAGE_KEY = "koala-sound-v1";
const PREFERENCES_STORAGE_KEY = "koala-preferences-v1";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) {
      audioCtx = new Ctor();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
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
      if (parsed.soundVolume === "crisp") return 1.5;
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

/** Plays a soft tactile wood-tile clack or light UI tick if sound is enabled. */
export function playTactileCue(kind: "tick" | "tile" | "start" = "tick"): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const vol = getVolumeMultiplier();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (kind === "tile") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.045);
      gain.gain.setValueAtTime(0.055 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
      return;
    }

    if (kind === "start") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.09);
      gain.gain.setValueAtTime(0.045 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
      return;
    }

    osc.type = "sine";
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.028);
    gain.gain.setValueAtTime(0.03 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  } catch {
    // ignore audio failures cleanly
  }
}
