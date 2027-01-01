import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '@/auth/AuthContext';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { KoalaMark } from '@/components/KoalaMark';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { TrophyTileIcon, SettingsGearIcon } from '@/components/TileIcons';
import { FlameIcon } from '@/components/UiIcons';

// Koala's main app header: gold-koala emblem tile + wordmark, streak pill,
// quiet bordered action buttons and a ringed avatar. Matches the Play desk.
export function AppHeader({ navigation }: { navigation: any }) {
  const { user } = useAuth();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  function openHome() {
    let nav: any = navigation;
    for (let i = 0; i < 4 && nav; i++) {
      const names: string[] = nav.getState?.()?.routeNames ?? [];
      if (names.includes('PlayHub')) {
        nav.navigate?.('PlayHub');
        return;
      }
      if (names.includes('Play') && names.includes('Watch')) {
        nav.navigate?.('Play', { screen: 'PlayHub' });
        return;
      }
      nav = nav.getParent?.();
    }
    try { navigation.navigate?.('PlayHub'); } catch { /* noop */ }
  }

  function openProfile() {
    try { navigation.navigate('Profile'); } catch { /* noop */ }
  }
  function openSettings() {
    try { navigation.navigate('Settings'); } catch { /* noop */ }
  }
  function openTournaments() {
    try {
      navigation.navigate('Tournaments');
    } catch {
      try { navigation.getParent?.()?.navigate('Play', { screen: 'Tournaments' }); } catch { /* noop */ }
    }
  }
  function openLogin() {
    try { navigation.getParent?.()?.getParent?.()?.navigate?.('Login'); } catch { /* noop */ }
  }

  return (
    <View style={styles.row}>
      <Pressable
        onPress={openHome}
        style={({ pressed }) => [styles.brandRow, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel="Koala home"
        hitSlop={6}
      >
        <View style={styles.emblem}>
          <LinearGradient
            colors={['#2F604D', '#18392D'] as const}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.emblemFill}
          >
            <View style={styles.emblemHighlight} />
            <KoalaMark size={22} color="#F5C642" inner="#18392D" />
          </LinearGradient>
        </View>
        <Text style={styles.brand}>Koala<Text style={styles.brandDot}>.</Text></Text>
        {user && (user.dailyBestStreak ?? 0) > 0 ? (
          <View style={styles.streakChip} accessibilityLabel={`Daily streak ${user.dailyBestStreak}`}>
            <FlameIcon size={12} />
            <Text style={styles.streakText}>{user.dailyBestStreak}</Text>
          </View>
        ) : null}
      </Pressable>

      <View style={styles.actions}>
        <Pressable
          onPress={openTournaments}
          accessibilityLabel="Tournaments"
          style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
        >
          <TrophyTileIcon size={17} color={colors.goldInk} />
        </Pressable>
        <Pressable
          onPress={openSettings}
          accessibilityLabel="Settings"
          style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
        >
          <SettingsGearIcon size={17} color={colors.ink2} />
        </Pressable>
        {user ? (
          <Pressable
            onPress={openProfile}
            accessibilityLabel="Your profile"
            style={({ pressed }) => [styles.avatarWrap, pressed && styles.pressed]}
          >
            <PlayerAvatar src={user.avatarUrl} name={user.fullName} size={36} statusDot="online" />
          </Pressable>
        ) : (
          <Pressable
            onPress={openLogin}
            hitSlop={8}
            style={({ pressed }) => [styles.signInPill, pressed && styles.pressed]}
          >
            <Text style={styles.signIn}>Sign in</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    row: {
      height: 60,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      backgroundColor: colors.rail,
      borderBottomWidth: 1,
      borderBottomColor: colors.line,
    },
    pressed: { opacity: 0.78 },
    brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9, minWidth: 0 },
    emblem: {
      width: 34,
      height: 34,
      borderRadius: 11,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: 'rgba(245,198,66,0.24)',
      backgroundColor: '#12352b',
      shadowColor: '#000000',
      shadowOpacity: 0.22,
      shadowRadius: 5,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    },
    emblemFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    emblemHighlight: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      height: 1,
      backgroundColor: 'rgba(255,255,255,0.16)',
    },
    brand: { fontSize: 19, fontFamily: fonts.extraBold, color: colors.ink, letterSpacing: -0.5 },
    brandDot: { color: colors.gold },
    streakChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginLeft: 1,
      borderRadius: 999,
      backgroundColor: 'rgba(245,184,0,0.10)',
      borderWidth: 1,
      borderColor: 'rgba(245,184,0,0.26)',
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    streakText: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    iconBtn: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.lineStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconBtnPressed: { backgroundColor: colors.surface3 },
    avatarWrap: {
      padding: 2,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.lineStrong,
      backgroundColor: colors.surface,
    },
    signInPill: {
      minHeight: 36,
      borderRadius: 11,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.lineStrong,
      paddingHorizontal: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    signIn: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
  });
}
