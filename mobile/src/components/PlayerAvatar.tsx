import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Image, Pressable } from 'react-native';
import { API_BASE } from '@/api/client';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';

// Ported from web src/components/PlayerAvatar.tsx:
// radius = size>=52 ? 14 : size>=34 ? 10 : 8; bg surface-4; ring line-strong;
// default avatar = dicebear thumbs seeded by name; status dot bottom-right.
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
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [src]);

  const radius = size >= 52 ? 14 : size >= 34 ? 10 : 8;
  // RN Image can't render SVG: dicebear avatars (web default + server-seeded) must load as PNG.
  const toPng = (u: string) => (u.includes('dicebear.com') ? u.replace('/svg?', '/png?').replace('/svg&', '/png&').replace(/\/svg$/, '/png') : u);
  const resolved = src
    ? toPng(src.startsWith('/') ? `${API_BASE}${src}` : src)
    : `https://api.dicebear.com/9.x/thumbs/png?seed=${encodeURIComponent(name.trim() || 'koala')}&backgroundColor=f5b800,229968,3b78a8,e03e52`;

  const inner = (
    <View style={{ width: size, height: size }}>
      <View
        style={[
          styles.box,
          { width: size, height: size, borderRadius: radius, backgroundColor: colors.surface4 },
        ]}
      >
        {!failed ? (
          <Image
            source={{ uri: resolved }}
            style={{ width: size, height: size, borderRadius: radius }}
            resizeMode="cover"
            onError={() => setFailed(true)}
          />
        ) : (
          <Text style={styles.initials}>{name.slice(0, 2).toUpperCase()}</Text>
        )}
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
  initials: { color: colors.ink, fontSize: 11, fontFamily: fonts.extraBold },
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
