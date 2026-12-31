import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';

// Ported from web src/components/CountryFlag.tsx: flagcdn w40 image,
// width=size, height=size*0.72, radius 2.5, ring line-strong; fallback code chip.
export function CountryFlag({ code, size = 16 }: { code?: string; size?: number }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [imgErr, setImgErr] = useState(false);
  const cc = (code ?? 'NG').toUpperCase();
  useEffect(() => { setImgErr(false); }, [cc]);
  const h = Math.round(size * 0.72);

  if (imgErr) {
    return (
      <View style={[styles.fallback, { height: Math.max(h, 11) }]}>
        <Text style={styles.fallbackText}>{cc}</Text>
      </View>
    );
  }
  return (
    <Image
      source={{ uri: `https://flagcdn.com/w40/${cc.toLowerCase()}.png` }}
      style={{ width: size, height: h, borderRadius: 2.5 }}
      resizeMode="cover"
      onError={() => setImgErr(true)}
      accessibilityLabel={cc}
    />
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 3,
    backgroundColor: colors.surface3,
    paddingHorizontal: 4,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  fallbackText: { color: colors.ink, fontSize: 8, fontFamily: fonts.extraBold },
  });
}
