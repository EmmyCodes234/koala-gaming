// Auth form field (Chess.com welcome-screen quality): 56px tall, icon tile,
// soft surface fill, gold focus ring, optional password visibility toggle.
import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, type TextInputProps } from 'react-native';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';

export function AuthField({
  label,
  icon,
  secure,
  ...props
}: {
  label: string;
  icon: string;
  secure?: boolean;
} & TextInputProps) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.row, focused && styles.rowFocused]}>
        <View style={styles.iconTile}>
          <Text style={styles.iconText}>{icon}</Text>
        </View>
        <TextInput
          style={styles.input}
          placeholderTextColor={colors.faint}
          secureTextEntry={secure && !visible}
          onFocus={(e) => { setFocused(true); props.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
          {...props}
        />
        {secure ? (
          <Pressable onPress={() => setVisible((v) => !v)} hitSlop={8} style={styles.eyeBtn} accessibilityLabel={visible ? 'Hide password' : 'Show password'}>
            <Text style={styles.eyeText}>{visible ? '🙈' : '👁'}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    label: { color: colors.muted, fontSize: 12, fontFamily: fonts.extraBold, letterSpacing: 1.1, marginBottom: 8, marginTop: 14 },
    row: {
      flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56,
      borderRadius: 14, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.lineStrong,
      paddingHorizontal: 10,
    },
    rowFocused: { borderColor: colors.gold },
    iconTile: {
      width: 38, height: 38, borderRadius: 10, backgroundColor: colors.surface4,
      alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    },
    iconText: { fontSize: 16 },
    input: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 16, fontFamily: fonts.regular, paddingVertical: 14 },
    eyeBtn: { paddingHorizontal: 6, paddingVertical: 8 },
    eyeText: { fontSize: 16 },
  });
}
