import { Platform } from 'react-native';
import { EventEmitter, requireNativeModule } from 'expo-modules-core';

export type LiveGameSnapshot = {
  gameId: string;
  status: 'live' | 'done' | string;
  dictionary: string;
  p1Name: string;
  p1Handle: string;
  p1Score: number;
  p2Name: string;
  p2Handle: string;
  p2Score: number;
  turn: number;
  p1Clock: number;
  p2Clock: number;
  turnStartedAt: number | null;
  turnEndsAt: number | null;
  lastWord: string;
  lastWordPoints: number;
  lastWordBy: number;
  winner: string | null;
  endReason: string;
  pendingOutplay: boolean;
  updatedAt: number;
  url: string;
};

type TokenEvent = {
  activityId?: string;
  gameId?: string;
  pushToken?: string;
  pushEnvironment?: string;
  startToken?: string;
};

let Native: any = null;
try {
  if (Platform.OS === 'ios' || Platform.OS === 'android') {
    Native = requireNativeModule('KoalaLiveActivity');
  }
} catch {
  Native = null;
}

const emitter: any = Native ? new EventEmitter(Native) : null;

export function isLiveActivitySupported(): boolean {
  if (!Native) return false;
  try {
    if (typeof Native.isSupported === 'function') return Boolean(Native.isSupported());
  } catch {
    // ignore
  }
  return true;
}

export async function startOrUpdateLiveGame(snapshot: LiveGameSnapshot): Promise<string | null> {
  if (!Native) return null;
  try {
    const id = await Native.startOrUpdate(snapshot);
    return typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
}

export async function endLiveGame(gameId?: string): Promise<void> {
  if (!Native) return;
  try {
    await Native.end(gameId ?? null);
  } catch {
    // ignore
  }
}

export async function endAllLiveGames(): Promise<void> {
  if (!Native) return;
  try {
    await Native.endAll();
  } catch {
    // ignore
  }
}

export function addLiveActivityTokenListener(callback: (event: TokenEvent) => void): { remove: () => void } {
  if (!emitter) return { remove: () => {} };
  const subscription = emitter.addListener('onActivityTokens', callback);
  return {
    remove: () => {
      try {
        subscription.remove();
      } catch {
        // ignore
      }
    },
  };
}
