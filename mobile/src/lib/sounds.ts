import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import type { SoundVolume } from './preferences';

// Web cue set (src/lib/soundEffects.ts) using the same WAV files as web (public/sounds).
// expo-av was removed from Expo Go (SDK 58); expo-audio is the replacement.
export type SoundKind =
  | 'tile' | 'tick' | 'start' | 'gameStart' | 'endGame' | 'makeMove' | 'oppMove'
  | 'bingo' | 'challengeUpheld' | 'challengeDenied' | 'lowTime' | 'chat' | 'matchReq' | 'puzzleWrong';

const SOURCES: Record<SoundKind, any> = {
  tile: require('../../assets/sounds/tile.wav'),
  tick: require('../../assets/sounds/tick.wav'),
  start: require('../../assets/sounds/startgame.wav'),
  gameStart: require('../../assets/sounds/startgame.wav'),
  endGame: require('../../assets/sounds/endgame.wav'),
  makeMove: require('../../assets/sounds/makemove.wav'),
  oppMove: require('../../assets/sounds/oppmove.wav'),
  bingo: require('../../assets/sounds/bingo.wav'),
  challengeUpheld: require('../../assets/sounds/challenge_upheld.wav'),
  challengeDenied: require('../../assets/sounds/challenge_denied.wav'),
  lowTime: require('../../assets/sounds/low_time.wav'),
  chat: require('../../assets/sounds/chat.wav'),
  matchReq: require('../../assets/sounds/match_req.wav'),
  puzzleWrong: require('../../assets/sounds/puzzle_wrong.wav'),
};

// Web SOUND_BASE_GAINS.
const BASE_GAINS: Record<SoundKind, number> = {
  tile: 0.72, tick: 0.35, start: 0.65, gameStart: 0.72, endGame: 0.68,
  makeMove: 0.68, oppMove: 0.64, bingo: 0.82, challengeUpheld: 0.74,
  challengeDenied: 0.7, lowTime: 0.56, chat: 0.52, matchReq: 0.68, puzzleWrong: 0.6,
};

// Web getVolumeMultiplier: soft 0.5 / medium 0.9 / crisp 1.2.
const MULTIPLIERS: Record<SoundVolume, number> = { soft: 0.5, medium: 0.9, crisp: 1.2 };

const cache = new Map<SoundKind, AudioPlayer>();
let configured = false;

async function getPlayer(kind: SoundKind): Promise<AudioPlayer | null> {
  const existing = cache.get(kind);
  if (existing) return existing;
  try {
    if (!configured) {
      await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' });
      configured = true;
    }
    const player = createAudioPlayer(SOURCES[kind]);
    cache.set(kind, player);
    return player;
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
    const player = await getPlayer(kind);
    if (!player) return;
    player.volume = Math.min(1, (BASE_GAINS[kind] ?? 0.7) * (MULTIPLIERS[volume] ?? 0.9));
    // Slight organic pitch variation on rapid wood tile taps (web parity).
    player.playbackRate = kind === 'tile' || kind === 'tick' ? 0.965 + Math.random() * 0.07 : 1;
    await player.seekTo(0);
    player.play();
  } catch {
    // audio is best-effort on mobile
  }
}
