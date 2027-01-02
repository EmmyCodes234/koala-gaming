import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/auth/AuthContext';
import { RootNavigator } from '@/navigation/RootNavigator';
import { ThemeProvider, useKoalaAppearance } from '@/theme/ThemeContext';
import { colors, fonts } from '@/theme/tokens';
import { hydrateApiCache } from '@/api/cache';
import { initPushNotifications } from '@/lib/pushNotifications';
import { checkForAppUpdate } from '@/lib/updates';
import '@/lib/liveGameTask';

function Shell() {
  const { resolvedMode } = useKoalaAppearance();
  useEffect(() => {
    void initPushNotifications();
    // Silent OTA check at launch (before any game state exists).
    void checkForAppUpdate();
  }, []);
  return (
    <>
      <StatusBar style={resolvedMode === 'light' ? 'dark' : 'light'} />
      <RootNavigator />
    </>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    [fonts.regular]: require('./assets/fonts/Allo-Regular.ttf'),
    [fonts.medium]: require('./assets/fonts/Allo-Medium.ttf'),
    [fonts.bold]: require('./assets/fonts/Allo-Bold.ttf'),
    [fonts.extraBold]: require('./assets/fonts/Allo-ExtraBold.ttf'),
  });
  const [cacheReady, setCacheReady] = useState(false);

  useEffect(() => {
    let alive = true;
    void hydrateApiCache().finally(() => { if (alive) setCacheReady(true); });
    return () => { alive = false; };
  }, []);

  if (!fontsLoaded || !cacheReady) {
    return <View style={{ flex: 1, backgroundColor: colors.splashBg }} />;
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <Shell />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
