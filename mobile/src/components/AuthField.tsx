// Auth form field (Chess.com welcome-screen quality): 56px tall, icon tile,
// soft surface fill, gold focus ring, optional password visibility toggle.
import React, { useMemo, useState, type ReactNode } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, type TextInputProps } from 'react-native';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { EyeIcon, EyeOffIcon } from '@/components/UiIcons';

export function AuthField({
  label,
  icon,
  secure,
  ...props
}: {
  label: string;
  icon: ReactNode;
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
        <View style={styles.iconTile}>{icon}</View>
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
            {visible ? <EyeOffIcon size={19} /> : <EyeIcon size={19} />}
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
    input: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 16, fontFamily: fonts.regular, paddingVertical: 14 },
    eyeBtn: { paddingHorizontal: 6, paddingVertical: 8 },
  });
}
