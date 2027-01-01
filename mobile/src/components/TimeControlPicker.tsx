import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput } from 'react-native';
import { colors, fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';

// RN port of web src/components/lobby/TimeControlPicker.tsx.
const QUICK_PICKS = [3, 5, 10, 20, 25] as const;
const INCREMENTS = [0, 3, 5, 10, 15] as const;
const OVERTIMES = [3, 5, 10] as const;

function Pill({ active, onPress, label }: { active: boolean; onPress: () => void; label: string }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <Pressable
      onPress={onPress}
      style={[styles.pill, active && styles.pillActive]}
      accessibilityState={active ? { selected: true } : {}}
    >
      <Text style={[styles.pillText, active ? styles.pillTextActive : styles.pillTextMuted]}>{label}</Text>
    </Pressable>
  );
}

export function TimeControlPicker({
  minutes,
  incrementSec = 0,
  maxOvertimeMin,
  onChangeMinutes,
  onChangeIncrementSec,
  onChangeMaxOvertimeMin,
  showIncrement = false,
  showOvertime = false,
}: {
  minutes: number;
  incrementSec?: number;
  maxOvertimeMin: number;
  onChangeMinutes: (m: number) => void;
  onChangeIncrementSec?: (s: number) => void;
  onChangeMaxOvertimeMin: (m: number) => void;
  showIncrement?: boolean;
  showOvertime?: boolean;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [customInput, setCustomInput] = useState('');
  const [customFocused, setCustomFocused] = useState(false);
  const [overtimeInput, setOvertimeInput] = useState('');
  const [overtimeFocused, setOvertimeFocused] = useState(false);

  const isQuick = (QUICK_PICKS as readonly number[]).includes(minutes);
  const isStdOt = (OVERTIMES as readonly number[]).includes(maxOvertimeMin);

  useEffect(() => {
    if (!customFocused) setCustomInput(isQuick ? '' : String(minutes));
  }, [minutes, isQuick, customFocused]);

  useEffect(() => {
    if (!overtimeFocused) setOvertimeInput(String(maxOvertimeMin));
  }, [maxOvertimeMin, overtimeFocused]);

  function commitCustom(raw: string) {
    const n = parseInt(raw, 10);
    if (!Number.isNaN(n) && n >= 1 && n <= 180) onChangeMinutes(n);
  }
  function commitOvertime(raw: string) {
    const n = parseInt(raw, 10);
    if (!Number.isNaN(n) && n >= 1 && n <= 30) onChangeMaxOvertimeMin(n);
  }

  return (
    <View style={styles.stack}>
      <View>
        <Text style={styles.label}>Time control</Text>
        <View style={styles.pillRow}>
          {QUICK_PICKS.map((m) => (
            <Pill
              key={m}
              active={minutes === m && !customFocused}
              label={`${m}m`}
              onPress={() => { setCustomInput(''); onChangeMinutes(m); }}
            />
          ))}
          <TextInput
            value={customInput}
            onChangeText={(v) => {
              setCustomInput(v);
              const n = parseInt(v, 10);
              if (!Number.isNaN(n) && n >= 1 && n <= 180) onChangeMinutes(n);
            }}
            onFocus={() => { setCustomFocused(true); if (!isQuick) setCustomInput(String(minutes)); }}
            onBlur={() => { setCustomFocused(false); commitCustom(customInput); }}
            placeholder="Custom"
            placeholderTextColor={colors.faint}
            keyboardType="number-pad"
            style={[
              styles.customInput,
              (!isQuick && !customFocused) || customFocused ? styles.customInputGold : styles.customInputPlain,
            ]}
          />
        </View>
        <Text style={styles.caption}>1-180 minutes per side</Text>
      </View>

      {showIncrement && onChangeIncrementSec ? (
        <View>
          <Text style={styles.label}>Increment per turn</Text>
          <View style={styles.pillRow}>
            {INCREMENTS.map((s) => (
              <Pill key={s} active={incrementSec === s} label={`+${s}s`} onPress={() => onChangeIncrementSec(s)} />
            ))}
          </View>
          <Text style={styles.caption}>Seconds added after each completed turn</Text>
        </View>
      ) : null}

      {showOvertime ? (
        <View>
          <Text style={styles.label}>Overtime cap</Text>
          <View style={styles.pillRow}>
            {OVERTIMES.map((m) => (
              <Pill
                key={m}
                active={maxOvertimeMin === m && !overtimeFocused}
                label={`${m}m`}
                onPress={() => { setOvertimeInput(''); onChangeMaxOvertimeMin(m); }}
              />
            ))}
            <TextInput
              value={overtimeInput}
              onChangeText={(v) => {
                setOvertimeInput(v);
                const n = parseInt(v, 10);
                if (!Number.isNaN(n) && n >= 1 && n <= 30) onChangeMaxOvertimeMin(n);
              }}
              onFocus={() => { setOvertimeFocused(true); if (!isStdOt) setOvertimeInput(String(maxOvertimeMin)); }}
              onBlur={() => { setOvertimeFocused(false); commitOvertime(overtimeInput); }}
              placeholder="Custom"
              placeholderTextColor={colors.faint}
              keyboardType="number-pad"
              style={[styles.customInput, overtimeFocused ? styles.customInputGold : styles.customInputPlain]}
            />
          </View>
          <Text style={styles.caption}>1-30 minutes · −10 pts per overtime minute</Text>
        </View>
      ) : null}
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  stack: { gap: 10 },
  label: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium },
  pillRow: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 2,
    borderRadius: 10, backgroundColor: colors.rail, padding: 4, marginTop: 6, alignSelf: 'flex-start',
  },
  pill: {
    minHeight: 36, minWidth: 40, borderRadius: 8, paddingHorizontal: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  pillActive: { backgroundColor: colors.wash },
  pillText: { fontSize: 11.5, fontFamily: fonts.bold },
  pillTextActive: { color: colors.ink },
  pillTextMuted: { color: colors.muted },
  customInput: {
    height: 34, width: 72, borderRadius: 8, borderWidth: 1, backgroundColor: colors.rail,
    paddingHorizontal: 8, textAlign: 'center', color: colors.ink, fontSize: 12, fontFamily: fonts.bold,
  },
  customInputGold: { borderColor: colors.gold },
  customInputPlain: { borderColor: 'transparent', color: colors.muted2 },
  caption: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.regular, marginTop: 4 },
  });
}
