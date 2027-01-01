// Koala push notifications + live lock-screen scoreboard.
// Direct APNs / FCM tokens are registered against the user's install via
// /api/profile/devices. Remote push is unavailable in Expo Go, so every entry
// point safely no-ops there and on web.

import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import * as SecureStore from 'expo-secure-store';
import { apiFetch, getTokenSync, getCachedApi } from '@/api/client';
import { navigateFromNotification } from '@/navigation/RootNavigator';
import { LIVE_GAME_TASK } from '@/lib/liveGameTask';
import {
  addLiveActivityTokenListener,
  endAllLiveGames,
  endLiveGame,
  isLiveActivitySupported,
  startOrUpdateLiveGame,
  type LiveGameSnapshot,
} from '../../modules/koala-live-activity';

const DEVICE_ID_KEY = 'koala-device-id-v1';
const LIVE_START_TOKEN_KEY = 'koala-live-start-token-v1';

let initialized = false;
let responseListenerInstalled = false;
let tokenListenerInstalled = false;
let liveListenerInstalled = false;
let pushTokenRefreshInstalled = false;
let liveActivitiesEnabled = true;
let cachedDeviceId: string | null = null;
let cachedPushToken: string | null = null;
let cachedPushEnvironment: 'sandbox' | 'production' = 'production';
let cachedStartToken: string | null = null;
let lastHandledResponseKey: string | null = null;
let currentPresenceGame: string | null = null;
let liveActivitySyncQueue: Promise<void> = Promise.resolve();

export function setLiveActivitiesPreference(enabled: boolean) {
  liveActivitiesEnabled = Boolean(enabled);
  if (!enabled) {
    void endAllLiveGames().catch(() => {});
  }
}

function isStoreClient(): boolean {
  // 'storeClient' = Expo Go, where remote push is not supported (SDK 53+).
  return (Constants.executionEnvironment as string | undefined) === 'storeClient';
}

function isWeb(): boolean {
  return Platform.OS === 'web';
}

function ensureHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

function handleResponse(response: Notifications.NotificationResponse | null) {
  if (!response) return;
  const identifier = response.notification.request.identifier;
  const key = `${identifier}:${response.notification.date}`;
  if (key === lastHandledResponseKey) return;
  lastHandledResponseKey = key;
  const content = response.notification.request.content;
  const data = (content.data ?? {}) as Record<string, any>;
  let payload: Record<string, any> = {};
  if (typeof data.payload === 'string') {
    try {
      payload = JSON.parse(data.payload);
    } catch {
      payload = {};
    }
  }
  const url = typeof data.url === 'string' && data.url ? data.url : undefined;
  navigateFromNotification(url, { ...payload, ...data });
}

function ensureResponseListener() {
  if (responseListenerInstalled) return;
  responseListenerInstalled = true;
  Notifications.addNotificationResponseReceivedListener((response) => {
    handleResponse(response);
  });
  void Notifications.getLastNotificationResponseAsync()
    .then((response) => handleResponse(response))
    .catch(() => {});
}

async function ensureAndroidChannels() {
  if (Platform.OS !== 'android') return;
  const visibility = (Notifications as any).AndroidNotificationVisibility?.PUBLIC ?? 1;
  const channels: Notifications.NotificationChannelInput[] = [
    {
      name: 'Your turn',
      description: 'Alerts when it is your move or your table is ready.',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 180, 120, 180],
      lightColor: '#f5b800',
      lockscreenVisibility: visibility,
    },
    {
      name: 'Games & challenges',
      description: 'Challenges, match found, finished games, Vegas invites.',
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: '#f5b800',
      lockscreenVisibility: visibility,
    },
    {
      name: 'Tournaments',
      description: 'Pairings, table waiting and final standings.',
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: '#f5b800',
      lockscreenVisibility: visibility,
    },
    {
      name: 'Clubs',
      description: 'Club board notes, join requests and chat mentions.',
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: '#229968',
      lockscreenVisibility: visibility,
    },
    {
      name: 'Quiet notifications',
      description: 'Low-priority alerts delivered during quiet hours.',
      importance: Notifications.AndroidImportance.LOW,
      sound: null,
      enableVibrate: false,
      showBadge: false,
    },
    {
      name: 'Live game scoreboard',
      description: 'Ongoing lock-screen scoreboard for your live games.',
      importance: Notifications.AndroidImportance.LOW,
      sound: null,
      enableVibrate: false,
      showBadge: false,
      lockscreenVisibility: visibility,
    },
  ];
  for (const channel of channels) {
    try {
      await Notifications.setNotificationChannelAsync(
        channel.name === 'Your turn' ? 'your_turn'
          : channel.name === 'Games & challenges' ? 'games'
            : channel.name === 'Tournaments' ? 'tournaments'
              : channel.name === 'Clubs' ? 'clubs'
                : channel.name === 'Quiet notifications' ? 'quiet'
                  : 'live_game',
        channel,
      );
    } catch {
      // ignore channel errors
    }
  }
}

function ensurePushTokenRefreshListener() {
  if (pushTokenRefreshInstalled) return;
  pushTokenRefreshInstalled = true;
  try {
    Notifications.addPushTokenListener((token: any) => {
      const value = typeof token?.data === 'string' ? token.data : String(token?.data ?? token ?? '');
      if (!value) return;
      cachedPushToken = value;
      cachedPushEnvironment = pushEnvironment();
      void postDeviceRegistration().catch(() => {});
    });
  } catch {
    // ignore
  }
}

async function ensureLiveTokenListener() {
  if (liveListenerInstalled) return;
  liveListenerInstalled = true;
  addLiveActivityTokenListener((event) => {
    if (!event) return;
    if (event.startToken) {
      cachedStartToken = event.startToken;
      void SecureStore.setItemAsync(LIVE_START_TOKEN_KEY, event.startToken).catch(() => {});
      void postDeviceRegistration().catch(() => {});
      return;
    }
    if (event.activityId && event.pushToken && event.gameId) {
      void postLiveActivityRegistration({
        activityId: event.activityId,
        gameId: event.gameId,
        pushToken: event.pushToken,
        pushEnvironment: event.pushEnvironment,
      }).catch(() => {});
    }
  });
}

/** Install handlers/listeners. Safe to call repeatedly. */
export async function initPushNotifications(): Promise<void> {
  if (initialized || isWeb() || isStoreClient()) return;
  initialized = true;
  try {
    ensureHandler();
    ensureResponseListener();
    await ensureAndroidChannels();
    ensurePushTokenRefreshListener();
    await ensureLiveTokenListener();
    if (Platform.OS === 'android') {
      try {
        await Notifications.registerTaskAsync(LIVE_GAME_TASK);
      } catch {
        // Task may already be registered or unavailable.
      }
    }
  } catch {
    // ignore init errors
  }
}

export async function getNotificationPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
  try {
    const perms = await Notifications.getPermissionsAsync();
    if (perms.granted) return 'granted';
    if (perms.canAskAgain === false) return 'denied';
    return perms.status === 'denied' ? 'denied' : 'undetermined';
  } catch {
    return 'undetermined';
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    if (isWeb() || isStoreClient()) return false;
    await initPushNotifications();
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    if (existing.canAskAgain === false) return false;
    const requested = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: true, allowSound: true },
    });
    if (requested.granted) {
      await syncPushRegistration();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function getDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;
  try {
    const stored = await SecureStore.getItemAsync(DEVICE_ID_KEY);
    if (stored) {
      cachedDeviceId = stored;
      return stored;
    }
  } catch {
    // fall through
  }
  const generated = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  cachedDeviceId = generated;
  try {
    await SecureStore.setItemAsync(DEVICE_ID_KEY, generated);
  } catch {
    // ignore
  }
  return generated;
}

function pushEnvironment(): 'sandbox' | 'production' {
  if (Platform.OS !== 'ios') return 'production';
  return __DEV__ ? 'sandbox' : 'production';
}

function appVersion(): string {
  return String(Constants.expoConfig?.version ?? '0.1.0');
}

function timezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

async function postDeviceRegistration(extra: Record<string, unknown> = {}) {
  if (!getTokenSync()) return;
  const deviceId = await getDeviceId();
  const permission = await getNotificationPermissionStatus();
  await apiFetch('/api/profile/devices', {
    method: 'POST',
    body: JSON.stringify({
      deviceId,
      platform: Platform.OS,
      ...(cachedPushToken ? { token: cachedPushToken } : {}),
      pushEnvironment: cachedPushEnvironment,
      ...(cachedStartToken ? { liveActivityStartToken: cachedStartToken } : {}),
      appVersion: appVersion(),
      timezone: timezone(),
      locale: Intl.DateTimeFormat().resolvedOptions().locale || 'en',
      notificationsEnabled: permission === 'granted',
      liveActivitiesEnabled,
      ...extra,
    }),
  });
}

async function postLiveActivityRegistration(input: {
  activityId: string;
  gameId: string;
  pushToken?: string;
  pushEnvironment?: string;
  viewingAs?: 'playing' | 'watching';
}) {
  if (!getTokenSync()) return;
  const deviceId = await getDeviceId();
  await apiFetch('/api/profile/live-activity', {
    method: 'POST',
    body: JSON.stringify({
      deviceId,
      gameId: input.gameId,
      activityId: input.activityId,
      platform: Platform.OS,
      ...(input.pushToken ? { pushToken: input.pushToken } : {}),
      ...(input.pushEnvironment ? { pushEnvironment: input.pushEnvironment } : {}),
      ...(input.viewingAs ? { viewingAs: input.viewingAs } : {}),
    }),
  });
}

/** Fetch the native push token if permission is already granted, then register. */
export async function syncPushRegistration(): Promise<string | null> {
  try {
    if (isWeb() || isStoreClient()) return null;
    await initPushNotifications();
    const deviceId = await getDeviceId();
    try {
      const cachedMe = getCachedApi<any>('/api/auth/me?lite=1&players=0', { maxAgeMs: 7 * 24 * 60 * 60_000 });
      const cachedLive = cachedMe?.user?.preferences?.liveActivitiesEnabled;
      if (typeof cachedLive === 'boolean') liveActivitiesEnabled = cachedLive;
      const storedStart = await SecureStore.getItemAsync(LIVE_START_TOKEN_KEY);
      if (storedStart && !cachedStartToken) cachedStartToken = storedStart;
    } catch {
      // ignore
    }
    const status = await Notifications.getPermissionsAsync();
    if (!status.granted) {
      if (getTokenSync()) await postDeviceRegistration().catch(() => null);
      return null;
    }
    const tokenResponse = await Notifications.getDevicePushTokenAsync();
    const token = typeof tokenResponse?.data === 'string' ? tokenResponse.data : String(tokenResponse?.data ?? '');
    if (!token) return null;
    cachedPushToken = token;
    cachedPushEnvironment = pushEnvironment();
    await postDeviceRegistration();
    return token;
  } catch {
    // Expo Go, simulator without push, missing Google config, or offline.
    return null;
  }
}

/** Legacy alias used on sign-in. */
export const registerPushNotifications = syncPushRegistration;

/** Unregister this install (sign-out) and clear lock-screen activities. */
export async function unregisterPushNotifications(): Promise<void> {
  try {
    await endAllLiveGames();
  } catch {
    // ignore
  }
  try {
    if (!getTokenSync()) return;
    const deviceId = await getDeviceId();
    await apiFetch(`/api/profile/devices?deviceId=${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
  } catch {
    // best effort
  }
}

/** Tell the server which room is open so it can skip redundant turn pushes. */
export async function setActiveGamePresence(gameId: string | null): Promise<void> {
  try {
    if (isWeb() || isStoreClient() || !getTokenSync()) return;
    if (currentPresenceGame === gameId) return;
    currentPresenceGame = gameId;
    const deviceId = await getDeviceId();
    await apiFetch('/api/profile/presence', {
      method: 'POST',
      body: JSON.stringify({ deviceId, activeGameId: gameId || '' }),
    }).catch(() => {});
  } catch {
    // ignore
  }
}

/** Start/update the local lock-screen scoreboard and register it on the server. */
export async function syncLiveGameActivity(
  snapshot: LiveGameSnapshot,
  viewingAs: 'playing' | 'watching',
): Promise<void> {
  if (isWeb() || isStoreClient() || !getTokenSync() || !liveActivitiesEnabled) return;
  if (!isLiveActivitySupported()) return;
  if (snapshot.status !== 'live' && snapshot.status !== 'done') return;
  liveActivitySyncQueue = liveActivitySyncQueue
    .then(async () => {
      const activityId = await startOrUpdateLiveGame(snapshot);
      if (!activityId) return;
      if (snapshot.status === 'done') {
        await postLiveActivityRegistration({ activityId, gameId: snapshot.gameId, viewingAs }).catch(() => {});
        return;
      }
      await postLiveActivityRegistration({
        activityId,
        gameId: snapshot.gameId,
        pushEnvironment: cachedPushEnvironment,
        viewingAs,
      }).catch(() => {});
    })
    .catch(() => {});
  await liveActivitySyncQueue;
}

export async function clearLiveGameActivity(gameId?: string): Promise<void> {
  try {
    await endLiveGame(gameId);
  } catch {
    // ignore
  }
  try {
    if (!getTokenSync()) return;
    const deviceId = await getDeviceId();
    await apiFetch('/api/profile/live-activity', {
      method: 'DELETE',
      body: JSON.stringify({ deviceId, ...(gameId ? { gameId } : {}) }),
    }).catch(() => {});
  } catch {
    // ignore
  }
}

export async function sendTestNotification(): Promise<boolean> {
  try {
    const res = await apiFetch<{ ok?: boolean }>('/api/profile/notifications/test', {
      method: 'POST',
      body: '{}',
    });
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function getDevicePushToken(): Promise<string | null> {
  return cachedPushToken ?? (await syncPushRegistration());
}

export { isStoreClient, isWeb };
// Keep TaskManager import referenced for bundlers on platforms with no task module.
void TaskManager;
