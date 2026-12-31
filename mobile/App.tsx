import React from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/auth/AuthContext';
import { RootNavigator } from '@/navigation/RootNavigator';
import { ThemeProvider, useKoalaAppearance } from '@/theme/ThemeContext';
import { colors, fonts } from '@/theme/tokens';

function Shell() {
  const { resolvedMode } = useKoalaAppearance();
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

  if (!fontsLoaded) {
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
