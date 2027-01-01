import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Pressable } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { BadgeArt } from '@/components/BadgeArt';
import Svg, { Polygon } from 'react-native-svg';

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
      navigation.replace('Main');
    } else if (seen === '1') {
      navigation.replace('Login');
    } else {
      navigation.replace('Onboarding');
    }
  }

  return (
    <Pressable style={styles.container} onPress={goNext}>
      <StatusBar style="light" />
      {/* Perspective board floor (Chess.com splash pattern, Koala palette) */}
      <Svg style={styles.floor} width="100%" height="42%" viewBox="0 0 100 100" preserveAspectRatio="none" pointerEvents="none">
        <Polygon points="0,100 50,30 100,100" fill="#221F1A" />
        <Polygon points="0,100 50,30 0,55" fill="#2A2721" />
        <Polygon points="100,100 50,30 100,55" fill="#201D18" />
        <Polygon points="0,100 35,68 65,68 100,100" fill="#1B1915" />
      </Svg>
      <Animated.View style={[styles.badge, { opacity: badgeOpacity, transform: [{ scale: badgeScale }] }]}>
        <BadgeArt badgeId="first_win" size={168} />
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
  container: { flex: 1, backgroundColor: '#171512', alignItems: 'center', justifyContent: 'center' },
  floor: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  badge: {
    alignItems: 'center', justifyContent: 'center', marginBottom: 18,
    shadowColor: '#000000', shadowOpacity: 0.5, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 10,
  },
  wordmarkRow: { flexDirection: 'row', alignItems: 'flex-end' },
  wordmark: { fontSize: 48, fontFamily: fonts.extraBold, color: colors.ink, letterSpacing: -1 },
  dot: { color: colors.gold },
  tag: { marginTop: 14, fontSize: 13, fontFamily: fonts.bold, letterSpacing: 2.2, color: '#8fb5a3' },
  hint: { position: 'absolute', bottom: 56, fontSize: 13, color: '#6e9a88', fontFamily: fonts.medium },
});
