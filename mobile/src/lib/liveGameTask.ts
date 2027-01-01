// Headless background task for Android live-scoreboard FCM data messages.
// Must be imported at app startup so TaskManager can restore it when the app
// boots in the background.
import * as TaskManager from 'expo-task-manager';
import { endLiveGame, startOrUpdateLiveGame, type LiveGameSnapshot } from '../../modules/koala-live-activity';

export const LIVE_GAME_TASK = 'koala-live-game-update';

function findPayload(input: unknown, depth = 0): Record<string, any> | null {
  if (!input || typeof input !== 'object' || depth > 6) return null;
  const obj = input as Record<string, any>;
  if (typeof obj.type === 'string' && obj.type === 'koala_live_game') return obj;
  if (typeof obj.snapshot === 'string' && typeof obj.action === 'string') return obj;
  for (const value of Object.values(obj)) {
    if (value && typeof value === 'object') {
      const found = findPayload(value, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

try {
  TaskManager.defineTask(LIVE_GAME_TASK, async ({ data, error }: any) => {
  if (error) return;
  try {
    const payload = findPayload(data);
    if (!payload) return;
    const action = String(payload.action ?? 'update');
    const gameId = typeof payload.gameId === 'string' ? payload.gameId : '';
    if (action === 'end') {
      await endLiveGame(gameId || undefined);
      return;
    }
    const snapshotRaw = payload.snapshot;
    if (typeof snapshotRaw !== 'string') return;
    const snapshot = JSON.parse(snapshotRaw) as LiveGameSnapshot;
    if (!snapshot || typeof snapshot.gameId !== 'string') return;
    if (snapshot.status === 'done') {
      await startOrUpdateLiveGame(snapshot);
      return;
    }
    await startOrUpdateLiveGame(snapshot);
  } catch {
    // Best effort: the next push or foreground sync will restore the state.
  }
});
} catch {
  // Task already defined or native task manager unavailable.
}
