import { Audio } from 'expo-av';
import type { SoundVolume } from './preferences';

// Tiny synthesized cues (assets/sounds/*.wav) played via expo-av, gated by Settings prefs.
export type SoundKind = 'tile' | 'move' | 'opp' | 'bingo';

const SOURCES: Record<SoundKind, any> = {
  tile: require('../../assets/sounds/tile.wav'),
  move: require('../../assets/sounds/move.wav'),
  opp: require('../../assets/sounds/opp.wav'),
  bingo: require('../../assets/sounds/bingo.wav'),
};

const VOLUMES: Record<SoundVolume, number> = { soft: 0.35, medium: 0.7, crisp: 1.0 };
const cache = new Map<SoundKind, Audio.Sound>();
let configured = false;

async function getSound(kind: SoundKind): Promise<Audio.Sound | null> {
  const existing = cache.get(kind);
  if (existing) return existing;
  try {
    if (!configured) {
      await Audio.setAudioModeAsync({ playsInSilentModeIOS: true, staysActiveInBackground: false });
      configured = true;
    }
    const { sound } = await Audio.Sound.createAsync(SOURCES[kind], { volume: 0.7 });
    cache.set(kind, sound);
    return sound;
  } catch {
    return null;
  }
}

export async function playSound(
  kind: SoundKind,
  opts: { enabled?: boolean; volume?: SoundVolume; force?: boolean } = {},
): Promise<void> {
  const { enabled = true, volume = 'medium', force = false } = opts;
  if (!force && !enabled) return;
  try {
    const sound = await getSound(kind);
    if (!sound) return;
    await sound.setVolumeAsync(VOLUMES[volume] ?? 0.7);
    const status = await sound.getStatusAsync();
    if (status.isLoaded) {
      if (status.isPlaying) await sound.stopAsync();
      await sound.setPositionAsync(0);
    }
    await sound.playAsync();
  } catch {
    // audio is best-effort on mobile
  }
}
