import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Pressable } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { KoalaMark } from '@/components/KoalaMark';

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;
const ONBOARD_KEY = 'koala_seen_onboarding';

export function SplashScreen({ navigation }: Props) {
  const { user, loading } = useAuth();
  const badgeScale = useRef(new Animated.Value(0.5)).current;
  const badgeOpacity = useRef(new Animated.Value(0)).current;
  const chars = useRef('Koala.'.split('').map(() => new Animated.Value(0))).current;
  const charY = useRef('Koala.'.split('').map((_, i) => new Animated.Value(i === 5 ? -14 : 18))).current;
  const tagOpacity = useRef(new Animated.Value(0)).current;
  const done = useRef(false);

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.spring(badgeScale, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true }),
        Animated.timing(badgeOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      ]),
      Animated.stagger(55, chars.map((v, i) => Animated.parallel([
        Animated.timing(v, { toValue: 1, duration: 260, useNativeDriver: true }),
        Animated.spring(charY[i], { toValue: 0, friction: 7, tension: 90, useNativeDriver: true }),
      ]))),
      Animated.timing(tagOpacity, { toValue: 1, duration: 350, useNativeDriver: true }),
    ]).start();
  }, []);

  useEffect(() => {
    if (loading) return;
    const t = setTimeout(() => { void goNext(); }, 1700);
    return () => clearTimeout(t);
  }, [loading, user]);

  async function goNext() {
    if (done.current || loading) return;
    done.current = true;
    const seen = await SecureStore.getItemAsync(ONBOARD_KEY);
    if (user) {
      navigation.replace('BotSelect');
    } else if (seen === '1') {
      navigation.replace('Login');
    } else {
      navigation.replace('Onboarding');
    }
  }

  return (
    <Pressable style={styles.container} onPress={goNext}>
      <Animated.View style={[styles.badge, { opacity: badgeOpacity, transform: [{ scale: badgeScale }] }]}>
        <KoalaMark size={72} color="#173d2f" inner="#f7eed6" />
      </Animated.View>
      <View style={styles.wordmarkRow}>
        {'Koala.'.split('').map((ch, i) => (
          <Animated.Text
            key={i}
            style={[
              styles.wordmark,
              ch === '.' && styles.dot,
              { opacity: chars[i], transform: [{ translateY: charY[i] }] },
            ]}
          >
            {ch}
          </Animated.Text>
        ))}
      </View>
      <Animated.Text style={[styles.tag, { opacity: tagOpacity }]}>WORD GAMES, BUT COSY</Animated.Text>
      <Text style={styles.hint}>tap to continue</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.splashBg, alignItems: 'center', justifyContent: 'center' },
  badge: {
    width: 118, height: 118, borderRadius: 32, backgroundColor: colors.gold,
    alignItems: 'center', justifyContent: 'center', marginBottom: 24,
    shadowColor: colors.gold, shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 8,
  },
  wordmarkRow: { flexDirection: 'row', alignItems: 'flex-end' },
  wordmark: { fontSize: 48, fontFamily: fonts.extraBold, color: colors.ink, letterSpacing: -1 },
  dot: { color: colors.gold },
  tag: { marginTop: 14, fontSize: 13, fontFamily: fonts.bold, letterSpacing: 2.2, color: '#8fb5a3' },
  hint: { position: 'absolute', bottom: 56, fontSize: 13, color: '#6e9a88', fontFamily: fonts.medium },
});
