// Shared chunky 3D buttons (Chess.com-grade hierarchy): gradient face, solid
// bottom edge that compresses on press, soft drop shadow, 56px min height.
import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';

type Variant = 'primary' | 'secondary' | 'ghost';

export function KoalaButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  compact = false,
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  style?: ViewStyle;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  if (variant === 'ghost') {
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled || loading}
        hitSlop={8}
        style={({ pressed }) => [styles.ghost, pressed && styles.pressedGhost]}
      >
        {loading ? <ActivityIndicator color={colors.muted} /> : <Text style={styles.ghostText}>{label}</Text>}
      </Pressable>
    );
  }
  const edge = variant === 'primary' ? colors.goldEdge : '#1B1915';
  // Calmer, slightly desaturated gradient with a soft premium lift.
  const gradient = variant === 'primary' ? (['#F4C84C', '#E1AB18'] as const) : (['#38352F', '#2C2A25'] as const);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.outer,
        compact && styles.outerCompact,
        { backgroundColor: edge },
        (disabled || loading) && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      <LinearGradient
        colors={[...gradient]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={[styles.face, compact && styles.faceCompact]}
      >
        {loading ? (
          <ActivityIndicator color={variant === 'primary' ? '#201806' : colors.ink} />
        ) : (
          <Text
            style={[styles.label, compact && styles.labelCompact, variant === 'secondary' && styles.labelSecondary]}
            numberOfLines={1}
          >
            {label}
          </Text>
        )}
      </LinearGradient>
    </Pressable>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    outer: {
      minHeight: 56,
      borderRadius: 16,
      shadowColor: '#000000',
      shadowOpacity: 0.35,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 4 },
      elevation: 4,
    },
    face: {
      flex: 1,
      minHeight: 52,
      marginBottom: 4,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 20,
    },
    outerCompact: { minHeight: 42, borderRadius: 12, shadowOpacity: 0.26, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } },
    faceCompact: { minHeight: 38, marginBottom: 3, borderRadius: 12, paddingHorizontal: 14 },
    pressed: { transform: [{ translateY: 2 }] },
    disabled: { opacity: 0.55 },
    label: { color: '#201806', fontSize: 16, fontFamily: fonts.extraBold, letterSpacing: 0.4, textAlign: 'center' },
    labelCompact: { fontSize: 12.5, letterSpacing: 0.2 },
    labelSecondary: { color: colors.ink },
    ghost: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    pressedGhost: { opacity: 0.7 },
    ghostText: { color: colors.muted, fontSize: 14, fontFamily: fonts.bold },
  });
}
