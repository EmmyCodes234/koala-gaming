import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { fonts } from '@/theme/tokens';
import { CloseIcon } from '@/components/UiIcons';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import {
  computePrizeAwards, prizePoolForPlayers, prizeTableForFieldSize,
  type PrizeConfig, type StandingRow,
} from '@/lib/tournaments';

function fmtMoney(n: number): string {
  return `₦${Math.round(n).toLocaleString('en-US')}`;
}
function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

export function PrizePoolCard({
  prizes, playerCount, capacity, standings, isFinal,
}: {
  prizes: PrizeConfig;
  playerCount: number;
  capacity: number;
  standings?: StandingRow[];
  isFinal?: boolean;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [open, setOpen] = useState(false);
  const pool = prizePoolForPlayers(prizes, playerCount);
  const table = prizeTableForFieldSize(prizes, playerCount);
  const awards = isFinal && standings ? computePrizeAwards(prizes, standings, playerCount) : null;

  const rows = awards && awards.length > 0
    ? awards.slice(0, 3).map((a) => ({ key: a.userId, place: a.rank, tied: a.tied, label: `@${a.handle}`, amount: a.amountNgn }))
    : table.slice(0, 3).map((r) => ({ key: `place-${r.place}`, place: r.place, tied: false, label: `${ordinal(r.place)} place`, amount: r.amountNgn }));

  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>{isFinal ? 'Final payouts' : 'Prize pool'}</Text>
      <View style={styles.poolRow}>
        <Text style={styles.poolValue}>{fmtMoney(pool)}{!isFinal && prizes.perPlayerAmountNgn > 0 && playerCount < capacity ? '+' : ''}</Text>
        <Text style={styles.poolNote}>
          {isFinal ? 'paid out' : playerCount === 0 ? 'starting pool' : `at ${playerCount} player${playerCount === 1 ? '' : 's'}`}
        </Text>
      </View>
      <Text style={styles.poolDesc}>
        {isFinal || (capacity > 0 && playerCount >= capacity)
          ? `${fmtMoney(prizes.baseAmountNgn)} + ${fmtMoney(prizes.perPlayerAmountNgn)} per player · paid to ${ordinal(prizes.places.length)}`
          : `Grows by ${fmtMoney(prizes.perPlayerAmountNgn)} for every player who enters${capacity > 0 ? ` — up to ${fmtMoney(prizePoolForPlayers(prizes, capacity))} at a full house of ${capacity}` : ''}. Paid to ${ordinal(prizes.places.length)}.`}
      </Text>

      <View style={{ marginTop: 12, gap: 6 }}>
        {rows.map((row) => (
          <View key={row.key} style={styles.prizeRow}>
            <View style={[styles.placeDot, placeDotStyle(row.place, colors)]}>
              <Text style={[styles.placeDotText, placeDotTextStyle(row.place, colors)]}>{row.place}{row.tied ? '=' : ''}</Text>
            </View>
            <Text numberOfLines={1} style={styles.prizeLabel}>{row.label}</Text>
            <Text style={styles.prizeAmountGold}>{fmtMoney(row.amount)}</Text>
          </View>
        ))}
      </View>

      <Pressable style={styles.breakdownBtn} onPress={() => setOpen(true)}>
        <Text style={styles.breakdownBtnText}>{isFinal ? 'See all payouts' : 'Full prize breakdown'}</Text>
      </Pressable>

      {open ? (
        <PrizeBreakdownSheet
          prizes={prizes}
          playerCount={playerCount}
          capacity={capacity}
          standings={standings}
          isFinal={isFinal}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
}

function PrizeBreakdownSheet({
  prizes, playerCount, capacity, standings, isFinal, onClose,
}: {
  prizes: PrizeConfig;
  playerCount: number;
  capacity: number;
  standings?: StandingRow[];
  isFinal?: boolean;
  onClose: () => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const cap = capacity > 0 ? capacity : Math.max(playerCount, 32);
  const presets = Array.from(new Set([playerCount, cap, 32, 24, 20, 16].filter((n) => n >= 2 && n <= cap))).sort((a, b) => b - a);
  const [selected, setSelected] = useState(playerCount >= 2 ? playerCount : presets[0] ?? 2);
  const finalAwards = isFinal && standings ? computePrizeAwards(prizes, standings, playerCount) : null;
  const pool = prizePoolForPlayers(prizes, selected);
  const table = prizeTableForFieldSize(prizes, selected);

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.sheetWrap}>
        <View style={styles.sheet}>
          <View style={styles.sheetHead}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.sheetTitle}>{finalAwards ? 'Final payouts' : 'Prize pool'}</Text>
              <Text style={styles.sheetSub}>
                {finalAwards
                  ? `Pool ${fmtMoney(prizePoolForPlayers(prizes, playerCount))} · ${fmtMoney(prizes.baseAmountNgn)} + ${fmtMoney(prizes.perPlayerAmountNgn)} per player`
                  : `${fmtMoney(prizes.baseAmountNgn)} + ${fmtMoney(prizes.perPlayerAmountNgn)} per player · paid to ${ordinal(prizes.places.length)}`}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={6}>
              <CloseIcon size={16} color={colors.muted} />
            </Pressable>
          </View>

          {finalAwards ? (
            <ScrollView style={{ paddingHorizontal: 20, paddingVertical: 16 }} showsVerticalScrollIndicator={false}>
              {finalAwards.length === 0 ? (
                <Text style={styles.emptyText}>No prizes paid for this event.</Text>
              ) : (
                finalAwards.map((a) => (
                  <View key={a.userId} style={styles.awardRow}>
                    <View style={[styles.placeDotLg, placeDotStyle(a.rank, colors)]}>
                      <Text style={[styles.placeDotText, placeDotTextStyle(a.rank, colors)]}>{a.rank}{a.tied ? '=' : ''}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={styles.awardHandle}>@{a.handle}</Text>
                      {a.placesCovered.length > 1 ? (
                        <Text style={styles.awardTie}>tied {ordinal(a.placesCovered[0])}–{ordinal(a.placesCovered[a.placesCovered.length - 1])} · split</Text>
                      ) : null}
                    </View>
                    <Text style={styles.awardAmount}>{fmtMoney(a.amountNgn)}</Text>
                  </View>
                ))
              )}
            </ScrollView>
          ) : (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetRow}>
                {presets.map((n) => {
                  const active = selected === n;
                  return (
                    <Pressable
                      key={n}
                      onPress={() => setSelected(n)}
                      style={[styles.presetChip, active && styles.presetChipActive]}
                      accessibilityState={active ? { selected: true } : {}}
                    >
                      <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                        {n === playerCount ? `Now (${n})` : `At ${n} players`}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <View style={styles.poolHero}>
                <Text style={styles.poolHeroLabel}>PRIZE POOL AT {selected} PLAYERS</Text>
                <Text style={styles.poolHeroValue}>{fmtMoney(pool)}{prizes.perPlayerAmountNgn > 0 && selected < cap ? '+' : ''}</Text>
                <Text style={styles.poolHeroSub}>{fmtMoney(prizes.baseAmountNgn)} + {fmtMoney(prizes.perPlayerAmountNgn)} × {selected}</Text>
              </View>
              <ScrollView style={{ paddingHorizontal: 20, paddingVertical: 12 }} showsVerticalScrollIndicator={false}>
                {table.map((r) => (
                  <View key={r.place} style={styles.awardRow}>
                    <View style={[styles.placeDotLg, placeDotStyle(r.place, colors)]}>
                      <Text style={[styles.placeDotText, placeDotTextStyle(r.place, colors)]}>{r.place}</Text>
                    </View>
                    <Text style={styles.awardHandle}>{ordinal(r.place)} place</Text>
                    <Text style={styles.awardPct}>{r.percent}%</Text>
                    <Text style={styles.awardAmountDark}>{fmtMoney(r.amountNgn)}</Text>
                  </View>
                ))}
              </ScrollView>
            </>
          )}

          <View style={styles.sheetFoot}>
            <Text style={styles.sheetFootText}>
              Pool locks when Round 1 is published. Tied places split their combined money equally
              {prizes.roundToNgn > 0 ? `, rounded to the nearest ${fmtMoney(prizes.roundToNgn)} (remainder to 1st).` : '.'}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

function placeDotStyle(place: number, colors: ThemeColors) {
  if (place === 1) return { backgroundColor: colors.gold };
  if (place === 2) return { backgroundColor: '#dcdcdc' };
  if (place === 3) return { backgroundColor: '#e3a76f' };
  return { backgroundColor: colors.wash };
}
function placeDotTextStyle(place: number, colors: ThemeColors) {
  if (place === 1) return { color: '#201806' };
  if (place === 2) return { color: '#333333' };
  if (place === 3) return { color: '#3a2110' };
  return { color: colors.muted };
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 18 },
    eyebrow: { color: colors.muted2, fontSize: 12, fontFamily: fonts.bold },
    poolRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 8, marginTop: 4 },
    poolValue: { color: colors.ink, fontSize: 26, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    poolNote: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium },
    poolDesc: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, marginTop: 6 },
    prizeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    placeDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
    placeDotLg: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
    placeDotText: { fontSize: 11, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    prizeLabel: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold, flex: 1 },
    prizeAmountGold: { color: colors.goldInk, fontSize: 13, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    breakdownBtn: {
      marginTop: 16, minHeight: 42, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 3, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center',
    },
    breakdownBtnText: { color: '#201806', fontSize: 13, fontFamily: fonts.extraBold },

    overlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 60, justifyContent: 'flex-end' },
    backdrop: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' },
    sheetWrap: { padding: 0 },
    sheet: {
      maxHeight: '92%', borderTopLeftRadius: 20, borderTopRightRadius: 20,
      borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, overflow: 'hidden',
    },
    sheetHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.line },
    sheetTitle: { color: colors.ink, fontSize: 19, fontFamily: fonts.extraBold },
    sheetSub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 2, lineHeight: 17 },
    closeBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center' },
    closeText: { color: colors.muted, fontSize: 14, fontFamily: fonts.bold },
    presetRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingVertical: 12 },
    presetChip: { minHeight: 38, paddingHorizontal: 16, borderRadius: 999, backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center' },
    presetChipActive: { backgroundColor: colors.gold },
    presetChipText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
    presetChipTextActive: { color: '#201806' },
    poolHero: { paddingHorizontal: 20, paddingVertical: 16, backgroundColor: colors.rail, alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.line, borderBottomWidth: 1, borderBottomColor: colors.line },
    poolHeroLabel: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.extraBold, letterSpacing: 1.2 },
    poolHeroValue: { color: colors.ink, fontSize: 32, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'], marginTop: 4 },
    poolHeroSub: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 4 },
    awardRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
    awardHandle: { color: colors.ink, fontSize: 14.5, fontFamily: fonts.bold, flex: 1 },
    awardTie: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 2 },
    awardAmount: { color: colors.goldInk, fontSize: 15, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    awardAmountDark: { color: colors.ink, fontSize: 15.5, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    awardPct: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium },
    emptyText: { color: colors.muted, fontSize: 13.5, fontFamily: fonts.regular },
    sheetFoot: { paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.line },
    sheetFootText: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 16 },
  });
}
