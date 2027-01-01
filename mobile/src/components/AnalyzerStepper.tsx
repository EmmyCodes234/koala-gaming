// Web-style analyzer transport controls: « ‹ › » + Done.
import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';

export function AnalyzerStepper({
  variant = 'card',
  curPly,
  totalMoves,
  onFirst,
  onPrev,
  onNext,
  onLast,
  onDone,
  atLiveTail,
}: {
  /** "card" = PostGameCard analyzing bar; "row" = live watch strip. */
  variant?: 'card' | 'row';
  curPly: number;
  totalMoves: number;
  onFirst: () => void;
  onPrev: () => void;
  onNext: () => void;
  onLast: () => void;
  onDone: () => void;
  /** Watch live mode: allows jumping back to live-tracking when at the end. */
  atLiveTail?: boolean;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const card = variant === 'card';
  const nextDisabled = atLiveTail !== undefined ? atLiveTail : curPly >= totalMoves;
  return (
    <View style={card ? styles.cardBar : styles.rowBar}>
      <View style={styles.group}>
        <Pressable
          disabled={curPly <= 0}
          onPress={onFirst}
          style={({ pressed }) => [styles.stepBtn, !card && styles.stepBtnRow, curPly <= 0 && styles.disabled, pressed && styles.pressed]}
          accessibilityLabel="First turn"
        >
          <Text style={[styles.stepText, !card && styles.stepTextRow]}>«</Text>
        </Pressable>
        <Pressable
          disabled={curPly <= 0}
          onPress={onPrev}
          style={({ pressed }) => [styles.stepBtn, !card && styles.stepBtnRow, curPly <= 0 && styles.disabled, pressed && styles.pressed]}
          accessibilityLabel="Previous turn"
        >
          <Text style={[styles.stepText, !card && styles.stepTextRow]}>‹</Text>
        </Pressable>
        <Pressable
          disabled={nextDisabled}
          onPress={onNext}
          style={({ pressed }) => [styles.stepBtn, !card && styles.stepBtnRow, nextDisabled && styles.disabled, pressed && styles.pressed]}
          accessibilityLabel="Next turn"
        >
          <Text style={[styles.stepText, !card && styles.stepTextRow]}>›</Text>
        </Pressable>
        <Pressable
          disabled={nextDisabled}
          onPress={onLast}
          style={({ pressed }) => [styles.stepBtn, !card && styles.stepBtnRow, nextDisabled && styles.disabled, pressed && styles.pressed]}
          accessibilityLabel="Final turn"
        >
          <Text style={[styles.stepText, !card && styles.stepTextRow]}>»</Text>
        </Pressable>
      </View>
      <Pressable
        onPress={onDone}
        style={({ pressed }) => [styles.doneBtn, pressed && styles.donePressed]}
      >
        <Text style={styles.doneText}>Done</Text>
      </Pressable>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    cardBar: {
      marginTop: 10,
      width: '100%',
      maxWidth: 540,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.surface,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    rowBar: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    group: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    stepBtn: {
      height: 36,
      minWidth: 38,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.rail,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 10,
    },
    stepBtnRow: {
      height: 40,
      minWidth: 44,
      borderRadius: 9,
      backgroundColor: colors.surface3,
      borderBottomWidth: 3,
      borderBottomColor: colors.surface4,
    },
    stepText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.extraBold },
    stepTextRow: { fontSize: 16 },
    doneBtn: {
      height: 40,
      borderRadius: 9,
      backgroundColor: colors.gold,
      borderBottomWidth: 4,
      borderBottomColor: colors.goldEdge,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 20,
    },
    doneText: { color: '#181715', fontSize: 13, fontFamily: fonts.extraBold },
    donePressed: { transform: [{ translateY: 2 }] },
    pressed: { opacity: 0.75 },
    disabled: { opacity: 0.35 },
  });
}
