// OTA updates (EAS Update): silent check on launch, manual check from Settings.
// Only runs in standalone builds — Expo Go and dev clients manage JS themselves.
import * as Updates from 'expo-updates';

export type UpdateCheckResult =
  | { status: 'disabled' }
  | { status: 'none' }
  | { status: 'ready' }
  | { status: 'error'; message: string };

function updatesAvailable(): boolean {
  try {
    return Boolean(Updates.isEnabled);
  } catch {
    return false;
  }
}

/**
 * Check the update channel for a newer JS bundle. When one is available it is
 * downloaded and the app reloads into it. Safe to call at launch (before any
 * game state exists) and manually from Settings.
 */
export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  if (__DEV__ || !updatesAvailable()) return { status: 'disabled' };
  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) return { status: 'none' };
    await Updates.fetchUpdateAsync();
    await Updates.reloadAsync();
    return { status: 'ready' };
  } catch (error: any) {
    return { status: 'error', message: error?.message || 'Update check failed.' };
  }
}

export function currentUpdateInfo(): { channel: string | null; runtimeVersion: string | null; updateId: string | null } {
  try {
    return {
      channel: Updates.channel ?? null,
      runtimeVersion: Updates.runtimeVersion ?? null,
      updateId: Updates.updateId ?? null,
    };
  } catch {
    return { channel: null, runtimeVersion: null, updateId: null };
  }
}
