import React from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, Image } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { useAuth } from '@/auth/AuthContext';
import { BOTS } from '@/lib/bots';
import { colors, fonts } from '@/theme/tokens';
import { KoalaMark } from '@/components/KoalaMark';

type Props = NativeStackScreenProps<RootStackParamList, 'BotSelect'>;

export function BotSelectScreen({ navigation }: Props) {
  const { user, signOut } = useAuth();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.badge}><KoalaMark size={24} color="#173d2f" inner="#f7eed6" /></View>
          <Text style={styles.brand}>Koala<Text style={{ color: colors.gold }}>.</Text></Text>
        </View>
        <Pressable onPress={async () => { await signOut(); navigation.reset({ index: 0, routes: [{ name: 'Login' }] }); }}>
          <Text style={styles.signOut}>Sign out</Text>
        </Pressable>
      </View>

      <Text style={styles.title}>Choose your bot</Text>
      <Text style={styles.sub}>Pick an opponent, set the rules, then play a full game.</Text>
      {user ? <Text style={styles.signedIn}>Signed in as <Text style={{ color: colors.goldInk, fontFamily: fonts.bold }}>@{user.handle}</Text></Text> : null}

      <FlatList
        data={BOTS}
        keyExtractor={(b) => b.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40, paddingTop: 8 }}
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => navigation.navigate('GameSetup', { botId: item.id })}>
            <Image source={{ uri: item.avatarUrl }} style={styles.avatar} />
            <View style={{ flex: 1 }}>
              <View style={styles.nameRow}>
                <Text style={styles.name}>{item.name}</Text>
                <View style={[styles.tag, { backgroundColor: item.color + '22', borderColor: item.color + '55' }]}>
                  <Text style={[styles.tagText, { color: item.color }]}>{item.tag}</Text>
                </View>
              </View>
              <Text style={styles.rating}>{item.rating} rated</Text>
              <Text style={styles.blurb} numberOfLines={2}>{item.blurb}</Text>
            </View>
            <Text style={styles.chev}>›</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20, paddingTop: 62 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badge: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  brand: { fontSize: 28, fontFamily: fonts.extraBold, color: colors.ink, letterSpacing: -0.5 },
  signOut: { color: colors.muted, fontSize: 14, fontFamily: fonts.bold },
  title: { fontSize: 32, fontFamily: fonts.extraBold, color: colors.ink, letterSpacing: -0.5, marginBottom: 6 },
  sub: { fontSize: 16, lineHeight: 24, color: colors.ink2, marginBottom: 6 },
  signedIn: { fontSize: 14, color: colors.muted, marginBottom: 10 },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: colors.surface, borderRadius: 14, padding: 14, marginBottom: 10,
    borderWidth: 1, borderColor: colors.lineStrong,
  },
  avatar: { width: 58, height: 58, borderRadius: 12, backgroundColor: colors.surface3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  name: { fontSize: 18, fontFamily: fonts.extraBold, color: colors.ink },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  tagText: { fontSize: 11, fontFamily: fonts.extraBold },
  rating: { fontSize: 13, color: colors.muted, marginBottom: 4, fontFamily: fonts.medium },
  blurb: { fontSize: 13, lineHeight: 18, color: colors.ink3 },
  chev: { color: colors.faint, fontSize: 28, paddingLeft: 4, marginTop: -4 },
});
