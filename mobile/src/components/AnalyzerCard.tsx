// React Native port of web AnalyzerCard: compact monospace candidate table
// rendered inline in the play/watch room while analyzing.
import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { sameCandidatePlay, type AnalysisCandidate, type AnalyzedMove } from '@/lib/analyzer';

export function AnalyzerCard({
  candidates,
  loading,
  error,
  pinnedIdx,
  playedMove,
  deepMode = false,
  simIterations,
  endgameSolved,
  onToggleDeep,
  onSelect,
}: {
  candidates: AnalysisCandidate[];
  loading: boolean;
  error?: string | null;
  pinnedIdx: number | null;
  playedMove?: AnalyzedMove | null;
  deepMode?: boolean;
  simIterations?: number;
  endgameSolved?: boolean;
  onToggleDeep?: () => void;
  onSelect: (idx: number) => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const matchedIdx = playedMove ? candidates.findIndex((c) => sameCandidatePlay(c, playedMove)) : -1;
  const entries = candidates
    .map((cand, origIdx) => ({ cand, origIdx }))
    .filter((e, i, arr) =>
      arr.findIndex(
        (x) => x.cand.coord === e.cand.coord &&
          x.cand.word.toUpperCase() === e.cand.word.toUpperCase() &&
          x.cand.score === e.cand.score,
      ) === i,
    );
  const isEmpty = !loading && entries.length === 0;

  return (
    <View style={[styles.card, { height: isEmpty ? 112 : 216 }]}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.title}>Analyzer</Text>
          {endgameSolved ? (
            <View style={styles.endgameBadge}>
              <Text style={styles.endgameBadgeText}>Endgame PV</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.headerRight}>
          {onToggleDeep ? (
            <Pressable
              onPress={onToggleDeep}
              disabled={loading}
              style={[styles.deepBtn, deepMode && styles.deepBtnOn, loading && { opacity: 0.45 }]}
            >
              <Text style={[styles.deepBtnText, deepMode && styles.deepBtnTextOn]}>
                {deepMode
                  ? simIterations
                    ? `Sim ${simIterations}×`
                    : 'Deep Sim'
                  : '5-Ply Sim'}
              </Text>
            </Pressable>
          ) : null}
          <Text style={styles.count}>
            {loading ? 'Analyzing…' : entries.length > 0 ? `Top ${entries.length}` : 'Ackee'}
          </Text>
        </View>
      </View>

      {playedMove && matchedIdx === -1 ? (
        <View style={styles.playedStrip}>
          <View style={styles.playedBar} />
          <View style={styles.playedLeft}>
            <Text style={styles.playedCoord}>{playedMove.coord}</Text>
            <Text numberOfLines={1} style={styles.playedWord}>{playedMove.hookedWord || playedMove.word}</Text>
            <Text style={styles.playedTag}>played</Text>
          </View>
          <Text style={styles.playedPts}>
            {playedMove.points >= 0 ? `+${playedMove.points}` : playedMove.points}
          </Text>
        </View>
      ) : null}

      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
      >
        {loading && entries.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>Finding best plays…</Text>
          </View>
        ) : entries.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>{error || 'No legal moves on this turn.'}</Text>
          </View>
        ) : (
          entries.map(({ cand, origIdx: idx }) => {
            const active = pinnedIdx === idx;
            const isPlayed = idx === matchedIdx;
            const hasSim = cand.winPct !== undefined || cand.endgameWdl !== undefined;
            const showDetail = hasSim && (pinnedIdx === idx || Boolean(cand.endgameLine?.length));
            const winTone = cand.endgameWdl === 'W' || (cand.winPct ?? 0) >= 55
              ? colors.emeraldInk
              : cand.endgameWdl === 'L' || (cand.winPct ?? 50) <= 40
                ? colors.crimsonInk
                : colors.ink2;
            return (
              <View key={`${cand.coord}-${cand.word}-${idx}`}>
                <Pressable
                  onPress={() => onSelect(idx)}
                  style={[
                    styles.row,
                    active ? styles.rowActive : isPlayed ? styles.rowPlayed : null,
                  ]}
                >
                  {isPlayed ? <View style={styles.rowPlayedBar} /> : null}
                  <Text style={[styles.colCoord, isPlayed && { color: colors.goldInk, fontFamily: fonts.bold }]}>
                    {cand.coord}
                  </Text>
                  <Text numberOfLines={1} style={styles.colWord}>{cand.hookedWord}</Text>
                  <Text style={styles.colScore}>{cand.score}</Text>
                  <Text numberOfLines={1} style={styles.colLeave}>{cand.leave || ''}</Text>
                  <Text style={styles.colEquity}>{cand.totalEquity.toFixed(1)}</Text>
                  {hasSim ? (
                    <Text style={[styles.colWin, { color: winTone }]}>
                      {cand.endgameWdl
                        ? `${cand.endgameWdl}${cand.endgameSpread !== undefined ? `${cand.endgameSpread >= 0 ? '+' : ''}${cand.endgameSpread}` : ''}`
                        : `${cand.winPct}%`}
                    </Text>
                  ) : null}
                </Pressable>
                {showDetail ? (
                  <View style={styles.detail}>
                    {cand.winPct !== undefined ? (
                      <Text style={styles.detailText}>Win <Text style={styles.detailStrong}>{cand.winPct}%</Text></Text>
                    ) : null}
                    {cand.simSpread !== undefined ? (
                      <Text style={styles.detailText}>
                        Spread <Text style={styles.detailStrong}>{cand.simSpread >= 0 ? `+${cand.simSpread}` : cand.simSpread}</Text>
                      </Text>
                    ) : null}
                    {cand.spreadStdev !== undefined ? (
                      <Text style={styles.detailText}>σ <Text style={styles.detailStrong}>{cand.spreadStdev}</Text></Text>
                    ) : null}
                    {cand.bingoPct !== undefined ? (
                      <Text style={styles.detailText}>
                        Bingo <Text style={[styles.detailStrong, { color: colors.goldInk }]}>{cand.bingoPct}%</Text>
                      </Text>
                    ) : null}
                    {cand.endgameLine && cand.endgameLine.length > 0 ? (
                      <Text style={styles.detailPv}>PV: {cand.endgameLine.join(' → ')}</Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      width: '100%',
      maxWidth: 540,
      alignSelf: 'center',
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    header: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      borderBottomWidth: 1, borderBottomColor: colors.line,
      paddingHorizontal: 16, paddingVertical: 12,
    },
    headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    endgameBadge: { borderRadius: 5, backgroundColor: 'rgba(34,153,104,0.2)', paddingHorizontal: 6, paddingVertical: 2 },
    endgameBadgeText: { color: colors.emeraldInk, fontSize: 9.5, fontFamily: fonts.bold },
    deepBtn: {
      borderRadius: 6, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
      paddingHorizontal: 8, paddingVertical: 2,
    },
    deepBtnOn: { borderColor: 'rgba(59,120,168,0.4)', backgroundColor: 'rgba(59,120,168,0.3)' },
    deepBtnText: { color: colors.muted, fontSize: 10, fontFamily: fonts.bold },
    deepBtnTextOn: { color: colors.skyInk },
    count: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },

    playedStrip: {
      position: 'relative', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      borderBottomWidth: 1, borderBottomColor: 'rgba(245,184,0,0.25)', backgroundColor: 'rgba(245,184,0,0.12)',
      paddingVertical: 6, paddingLeft: 16, paddingRight: 12, overflow: 'hidden',
    },
    playedBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: colors.gold },
    playedLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
    playedCoord: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    playedWord: { flexShrink: 1, color: colors.ink, fontSize: 11, fontFamily: fonts.bold },
    playedTag: { color: colors.muted, fontSize: 10, fontFamily: fonts.medium },
    playedPts: { color: colors.goldInk, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },

    list: { flex: 1 },
    listContent: { paddingHorizontal: 8, paddingVertical: 6 },
    emptyWrap: { paddingVertical: 32, alignItems: 'center' },
    emptyText: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.regular, textAlign: 'center' },

    row: {
      position: 'relative', flexDirection: 'row', alignItems: 'center', gap: 4,
      borderRadius: 7, paddingVertical: 4, paddingLeft: 14, paddingRight: 6,
    },
    rowActive: { backgroundColor: 'rgba(59,120,168,0.4)', borderWidth: 1, borderColor: 'rgba(59,120,168,0.5)' },
    rowPlayed: { backgroundColor: 'rgba(245,184,0,0.16)', borderWidth: 1, borderColor: 'rgba(245,184,0,0.65)' },
    rowPlayedBar: { position: 'absolute', left: 0, top: 4, bottom: 4, width: 3, borderRadius: 2, backgroundColor: colors.gold },
    colCoord: { width: 30, color: colors.muted, fontSize: 11, fontVariant: ['tabular-nums'] },
    colWord: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 11, fontFamily: fonts.bold },
    colScore: { width: 28, textAlign: 'right', color: colors.ink3, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    colLeave: { width: 46, textAlign: 'right', color: colors.muted, fontSize: 11 },
    colEquity: { width: 42, textAlign: 'right', color: colors.skyInk, fontSize: 11, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    colWin: { width: 34, textAlign: 'right', fontSize: 10.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },

    detail: {
      marginHorizontal: 4, marginTop: 2, marginBottom: 4, flexDirection: 'row', flexWrap: 'wrap',
      alignItems: 'center', columnGap: 10, rowGap: 2,
      borderRadius: 6, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail,
      paddingHorizontal: 10, paddingVertical: 4,
    },
    detailText: { color: colors.muted, fontSize: 10 },
    detailStrong: { color: colors.ink, fontFamily: fonts.bold },
    detailPv: { color: colors.emeraldInk, fontSize: 10 },
  });
}
