import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, Image, Pressable, FlatList, Dimensions, Animated } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { colors, fonts } from '@/theme/tokens';
import { KoalaButton } from '@/components/KoalaButton';

type Props = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;
const { width } = Dimensions.get('window');
const ONBOARD_KEY = 'koala_seen_onboarding';

const slides = [
  {
    key: 'play',
    image: require('../../assets/onboarding/play-bots.webp'),
    title: 'Play real bots',
    body: 'Full games against Koala bots, from gentle to Santa-tier.',
    cta: 'GET STARTED',
  },
  {
    key: 'analyze',
    image: require('../../assets/onboarding/analyze.webp'),
    title: 'Analyze every game',
    body: 'See best plays, blunders, and accuracy after each game.',
    cta: 'NEXT',
  },
  {
    key: 'community',
    image: require('../../assets/onboarding/community.webp'),
    title: 'One Koala, everywhere',
    body: 'Log in once and your stats follow you. Clubs and tournaments live on the web.',
    cta: 'CONTINUE',
  },
];

export function OnboardingScreen({ navigation }: Props) {
  const [index, setIndex] = useState(0);
  const listRef = useRef<any>(null);
  const bob = useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: -7, duration: 1800, useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 1800, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  async function finish() {
    await SecureStore.setItemAsync(ONBOARD_KEY, '1');
    navigation.replace('Login');
  }

  function next() {
    if (index < slides.length - 1) {
      listRef.current?.scrollToIndex({ index: index + 1, animated: true });
    } else {
      finish();
    }
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <View style={styles.topRow}>
        <Pressable onPress={finish} hitSlop={10}><Text style={styles.skip}>Skip</Text></Pressable>
      </View>

      <FlatList
        ref={listRef}
        data={slides}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.key}
        showsVerticalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => (
          <View style={styles.slide}>
            <View style={styles.artWrap}>
              <Animated.Image source={item.image} style={[styles.art, { transform: [{ translateY: bob }] }]} resizeMode="contain" />
            </View>
            <View style={styles.copy}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.body}>{item.body}</Text>
            </View>
          </View>
        )}
      />

      <View style={styles.footer}>
        <View style={styles.dots}>
          {slides.map((s, i) => (
            <View key={s.key} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
        <KoalaButton label={slides[index].cta} onPress={next} />
        <Pressable onPress={finish} hitSlop={8}>
          <Text style={styles.secondary}>I ALREADY HAVE AN ACCOUNT</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.splashBg },
  topRow: { paddingTop: 62, paddingHorizontal: 28, alignItems: 'flex-end' },
  skip: { color: '#8fb5a3', fontSize: 16, fontFamily: fonts.bold },
  slide: { width, paddingHorizontal: 28, flex: 1 },
  artWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 10 },
  art: { width: width - 72, height: width - 72, maxHeight: 360 },
  copy: { paddingHorizontal: 8, paddingBottom: 8, alignItems: 'center' },
  title: { fontSize: 34, lineHeight: 38, fontFamily: fonts.extraBold, color: colors.ink, textAlign: 'center', marginBottom: 12, letterSpacing: -0.5 },
  body: { fontSize: 17, lineHeight: 27, color: '#b9cdc3', textAlign: 'center', fontFamily: fonts.medium, paddingHorizontal: 8 },
  footer: { paddingHorizontal: 28, paddingBottom: 36, paddingTop: 8 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 22 },
  dot: { width: 8, height: 8, borderRadius: 99, backgroundColor: 'rgba(245,243,238,0.22)' },
  dotActive: { width: 24, backgroundColor: colors.gold },
  cta: { backgroundColor: colors.gold, borderRadius: 12, paddingVertical: 14, borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', shadowColor: colors.gold, shadowOpacity: 0.22, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
  ctaText: { color: '#1a2a16', fontSize: 16, fontFamily: fonts.extraBold, letterSpacing: 0.5 },
  secondary: { marginTop: 18, textAlign: 'center', color: '#9bb8a9', fontSize: 13, fontFamily: fonts.extraBold, letterSpacing: 1.1 },
});
