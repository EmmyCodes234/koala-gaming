import React from 'react';
import { View, Text, StyleSheet, Pressable, Image } from 'react-native';
import { useAuth } from '@/auth/AuthContext';
import { API_BASE } from '@/api/client';
import { colors, fonts } from '@/theme/tokens';
import { KoalaMark } from '@/components/KoalaMark';

/** Web AppShell top bar (mobile): Koala wordmark left, account avatar right. */
export function AppHeader({ navigation }: { navigation: any }) {
  const { user } = useAuth();
  const avatar = user?.avatarUrl
    ? user.avatarUrl.startsWith('/') ? `${API_BASE}${user.avatarUrl}` : user.avatarUrl
    : null;

  function openProfile() {
    try {
      navigation.navigate('Profile');
    } catch {
      navigation.getParent?.()?.navigate('Play', { screen: 'Profile' });
    }
  }

  return (
    <View style={styles.row}>
      <View style={styles.brandRow}>
        <View style={styles.badge}><KoalaMark size={24} color="#173d2f" inner="#f7eed6" /></View>
        <Text style={styles.brand}>Koala<Text style={{ color: colors.gold }}>.</Text></Text>
      </View>
      <Pressable onPress={openProfile} accessibilityLabel="Your profile" style={styles.avatarBtn}>
        {avatar ? (
          <Image source={{ uri: avatar }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.avatarText}>{(user?.handle || 'K').slice(0, 1).toUpperCase()}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingBottom: 10,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badge: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  brand: { fontSize: 26, fontFamily: fonts.extraBold, color: colors.ink, letterSpacing: -0.5 },
  avatarBtn: { borderRadius: 999 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface3 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface3 },
  avatarText: { color: colors.ink2, fontSize: 14, fontFamily: fonts.bold },
});
