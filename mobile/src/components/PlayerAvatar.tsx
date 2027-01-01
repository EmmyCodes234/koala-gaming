import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { defaultAvatarUrl, resolveAvatarUrl, resolveImageUrl } from '@/lib/imageCache';

// Web-parity avatar: radius = size>=52 ? 14 : size>=34 ? 10 : 8; ring line-strong;
// seeded dicebear fallback. Initials render underneath immediately so there is
// never a blank box; expo-image memory+disk cache makes repeat loads instant.
const FALLBACK_TINTS = ['#2f3a35', '#2f3845', '#3b2f3c', '#3b3528', '#30344a'];

function tintFor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = ((h * 31) + name.charCodeAt(i)) | 0;
  return FALLBACK_TINTS[Math.abs(h) % FALLBACK_TINTS.length];
}

export function PlayerAvatar({
  src,
  name,
  size = 36,
  statusDot,
  onPress,
}: {
  src?: string | null;
  name: string;
  size?: number;
  statusDot?: 'online' | 'playing' | 'watching' | null;
  onPress?: () => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [primaryFailed, setPrimaryFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const hasCustom = Boolean(resolveImageUrl(src));
  const primary = resolveAvatarUrl(src, name);
  const fallback = defaultAvatarUrl(name);
  useEffect(() => {
    setPrimaryFailed(false);
    setFallbackFailed(false);
    setLoaded(false);
  }, [primary, fallback]);

  const usingFallback = primaryFailed && hasCustom;
  const uri = usingFallback ? fallback : primary;
  const hideImage = loaded === false && ((usingFallback && fallbackFailed) || (!usingFallback && primaryFailed && !hasCustom));

  const radius = size >= 52 ? 14 : size >= 34 ? 10 : 8;
  const initials = (name || '?').trim().slice(0, 2).toUpperCase() || '?';
  const initialSize = Math.max(9, Math.min(24, Math.round(size * 0.34)));

  const inner = (
    <View style={{ width: size, height: size }}>
      <View
        style={[
          styles.box,
          {
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: tintFor(name || '?'),
          },
        ]}
      >
        <View style={styles.fallbackLayer} pointerEvents="none">
          <Text style={[styles.initials, { fontSize: initialSize, lineHeight: initialSize + 2 }]}>
            {initials}
          </Text>
        </View>
        {!hideImage ? (
          <Image
            source={{ uri }}
            style={{ width: size, height: size, borderRadius: radius }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={120}
            recyclingKey={uri}
            onLoad={() => setLoaded(true)}
            onError={() => {
              if (usingFallback) setFallbackFailed(true);
              else setPrimaryFailed(true);
            }}
          />
        ) : null}
      </View>
      {statusDot ? (
        <View
          style={[
            styles.dot,
            {
              backgroundColor: statusDot === 'watching' ? colors.sky : colors.emerald,
            },
          ]}
        />
      ) : null}
    </View>
  );

  if (!onPress) return inner;
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button">
      {inner}
    </Pressable>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    box: {
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.lineStrong,
      overflow: 'hidden',
    },
    fallbackLayer: {
      position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    initials: { color: colors.ink, fontFamily: fonts.extraBold },
    dot: {
      position: 'absolute',
      right: -2,
      bottom: -2,
      width: 10,
      height: 10,
      borderRadius: 5,
      borderWidth: 2,
      borderColor: colors.surface,
    },
  });
}
