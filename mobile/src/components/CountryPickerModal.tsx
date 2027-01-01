// Flagged country picker used by signup and profile flows.
import React, { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, Modal, TextInput, FlatList,
} from 'react-native';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { CountryFlag } from '@/components/CountryFlag';
import { CloseIcon, CheckIcon, ChevronDownIcon, GlobeIcon } from '@/components/UiIcons';
import { COUNTRIES, getCountryName } from '@/lib/countries';

export function CountryField({
  label = 'COUNTRY',
  value,
  onPress,
}: {
  label?: string;
  value: string;
  onPress: () => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeFieldStyles(colors), [colors]);
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <Pressable style={styles.row} onPress={onPress} accessibilityLabel="Choose country">
        <View style={styles.iconTile}><GlobeIcon size={18} /></View>
        <CountryFlag code={value} size={22} />
        <Text style={styles.value} numberOfLines={1}>{getCountryName(value)}</Text>
        <Text style={styles.code}>{value}</Text>
        <ChevronDownIcon size={16} color={colors.muted} />
      </Pressable>
    </View>
  );
}

export function CountryPickerModal({
  visible,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value: string;
  onSelect: (code: string) => void;
  onClose: () => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q));
  }, [search]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <View style={styles.head}>
            <Text style={styles.title}>Country</Text>
            <Pressable style={styles.close} onPress={onClose} accessibilityLabel="Close">
              <CloseIcon size={16} color={colors.ink} />
            </Pressable>
          </View>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search countries"
            placeholderTextColor={colors.faint}
            style={styles.search}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <FlatList
            data={filtered}
            keyExtractor={(c) => c.code}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={styles.list}
            renderItem={({ item }) => (
              <Pressable
                style={styles.row}
                onPress={() => { setSearch(''); onSelect(item.code); onClose(); }}
              >
                <CountryFlag code={item.code} size={20} />
                <Text style={styles.rowName}>{item.name}</Text>
                <Text style={styles.rowCode}>{item.code}</Text>
                {item.code === value ? <CheckIcon size={16} color={colors.goldInk} /> : null}
              </Pressable>
            )}
          />
        </View>
      </View>
    </Modal>
  );
}

function makeFieldStyles(colors: ThemeColors) {
  return StyleSheet.create({
    label: { color: colors.muted, fontSize: 12, fontFamily: fonts.extraBold, letterSpacing: 1.1, marginBottom: 8, marginTop: 14 },
    row: {
      flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56,
      borderRadius: 14, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.lineStrong,
      paddingHorizontal: 10,
    },
    iconTile: {
      width: 38, height: 38, borderRadius: 10, backgroundColor: colors.surface4,
      alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    },
    value: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 16, fontFamily: fonts.regular },
    code: { color: colors.muted, fontSize: 12, fontFamily: fonts.extraBold, letterSpacing: 0.6 },
  });
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.65)' },
    sheet: {
      backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.lineStrong,
      borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 12, maxHeight: '85%',
    },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold },
    close: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.wash, alignItems: 'center', justifyContent: 'center' },
    search: {
      marginTop: 12, minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
      paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, fontSize: 14, fontFamily: fonts.regular,
    },
    list: { marginTop: 8 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 12, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: colors.line },
    rowName: { color: colors.ink, fontSize: 14, fontFamily: fonts.regular, flex: 1 },
    rowCode: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.bold },
  });
}
