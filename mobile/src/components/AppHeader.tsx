import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { KoalaMark } from '@/components/KoalaMark';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { TrophyTileIcon, SettingsGearIcon } from '@/components/TileIcons';
import { FlameIcon } from '@/components/UiIcons';

// Web AppShell mobile top bar: 60px, bg-rail, border-b line, px-4;
// logo 26 + "Koala." 17px bold; right 40px icon buttons (bg-app, rounded-10).
export function AppHeader({ navigation }: { navigation: any }) {
  const { user } = useAuth();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);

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
      <View style={styles.brandRow}>
        <KoalaMark size={27} color="#173d2f" inner="#f7eed6" />
        <Text style={styles.brand}>Koala<Text style={{ color: colors.gold }}>.</Text></Text>
        {user && (user.dailyBestStreak ?? 0) > 0 ? (
          <View style={styles.streakChip} accessibilityLabel={`Daily streak ${user.dailyBestStreak}`}>
            <FlameIcon size={12} />
            <Text style={styles.streakText}>{user.dailyBestStreak}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.actions}>
        <Pressable onPress={openTournaments} accessibilityLabel="Tournaments" style={styles.iconBtn}>
          <TrophyTileIcon size={16} color={colors.ink} />
        </Pressable>
        <Pressable onPress={openSettings} accessibilityLabel="Settings" style={styles.iconBtn}>
          <SettingsGearIcon size={16} color={colors.ink} />
        </Pressable>
        {user ? (
          <Pressable onPress={openProfile} accessibilityLabel="Your profile">
            <PlayerAvatar src={user.avatarUrl} name={user.fullName} size={36} statusDot="online" />
          </Pressable>
        ) : (
          <Pressable onPress={openLogin} hitSlop={8}>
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
    marginBottom: 4,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  brand: { fontSize: 17, fontFamily: fonts.bold, color: colors.ink, letterSpacing: -0.5 },
  streakChip: {
    flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 2,
    borderRadius: 999, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  streakText: { color: colors.ink, fontSize: 11, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.app,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signIn: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.bold, paddingHorizontal: 4 },
  });
}
