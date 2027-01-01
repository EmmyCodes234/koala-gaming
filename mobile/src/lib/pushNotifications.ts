// Push notification groundwork (item 6): registers the Expo push token with
// the server after sign-in so a future dev-build can receive direct-challenge
// / match-ready pushes. Remote push is unavailable in Expo Go (SDK 53+), so
// every entry point safely no-ops there and in the simulator.

import { Platform, Linking } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { apiFetch } from '@/api/client';

let handlerInstalled = false;
let listenerInstalled = false;

function ensureHandler() {
  if (handlerInstalled) return;
  handlerInstalled = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

function ensureResponseListener() {
  if (listenerInstalled) return;
  listenerInstalled = true;
  Notifications.addNotificationResponseReceivedListener((response) => {
    const data = (response.notification.request.content.data ?? {}) as { url?: string };
    if (typeof data.url === 'string' && data.url) {
      void Linking.openURL(data.url).catch(() => {});
    }
  });
}

function isStoreClient(): boolean {
  // 'storeClient' = Expo Go, where remote push is not supported (SDK 53+).
  return (Constants.executionEnvironment as string | undefined) === 'storeClient';
}

/** Request permission (once signed in) and register the device token. Returns the token or null. */
export async function registerPushNotifications(): Promise<string | null> {
  try {
    if (Platform.OS === 'web' || isStoreClient()) return null;
    ensureHandler();
    ensureResponseListener();

    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested.status;
    }
    if (status !== 'granted') return null;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Koala',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId
      ?? (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig?.projectId;
    const tokenResponse = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    const token = tokenResponse.data;
    if (!token) return null;

    await apiFetch('/api/profile/push-token', {
      method: 'POST',
      body: JSON.stringify({ token, platform: Platform.OS }),
    });
    return token;
  } catch {
    return null;
  }
}

/** Clear the server-side token on the current device (sign-out). */
export async function unregisterPushNotifications(): Promise<void> {
  try {
    await apiFetch('/api/profile/push-token', { method: 'DELETE' });
  } catch {
    // best effort
  }
}
