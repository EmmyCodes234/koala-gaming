import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, ActivityIndicator,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { saveAndShareTextFile } from '@/lib/shareFile';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch } from '@/api/client';
import { fonts } from '@/theme/tokens';
import { CloseIcon } from '@/components/UiIcons';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import {
  computeStandings, formatEventStateWord, formatSpread, formatStandingRank, formatTournamentSummaryLine,
  type TournamentRoomSnapshot,
} from '@/lib/tournaments';

type Props = NativeStackScreenProps<RootStackParamList, 'TournamentReport'>;

interface ExportPreflight {
  playerCount: number;
  roundCount: number;
  forfeitCount: number;
  voidCount: number;
  unrecordedTables: number;
  changedSinceLastExport: boolean;
  missingRealNames: Array<{ userId: string; handle: string; name: string }>;
  flaggedGames: Array<{ summary: string }>;
}
interface TshDivisionFile { divisionId: string; divisionName: string; filename: string; content: string }
interface ExportResponse {
  preflight: ExportPreflight;
  tsh: string;
  tshFiles?: TshDivisionFile[];
  tshArchive?: string;
  tou: string;
  csv: string;
}

export function TournamentReportScreen({ navigation, route }: Props) {
  const { slug } = route.params;
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [room, setRoom] = useState<TournamentRoomSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [sendOpen, setSendOpen] = useState(false);
  const [exportData, setExportData] = useState<ExportResponse | null>(null);
  const [realNames, setRealNames] = useState<Record<string, string>>({});
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRoom = useCallback(async () => {
    try {
      const data = await apiFetch<TournamentRoomSnapshot>(`/api/tournaments/${encodeURIComponent(slug)}`);
      setRoom(data);
    } catch {
      // keep last room
    } finally {
      setLoading(false);
    }
  }, [slug]);

  const loadExport = useCallback(async () => {
    setError(null);
    try {
      const data = await apiFetch<ExportResponse>(`/api/tournaments/${encodeURIComponent(slug)}/export`);
      setExportData(data);
      setRealNames((prev) => {
        const next = { ...prev };
        for (const m of data.preflight.missingRealNames) {
          if (next[m.userId] === undefined) next[m.userId] = m.name;
        }
        return next;
      });
    } catch (e: any) {
      setError(e?.message || 'Could not load export.');
    }
  }, [slug]);

  useEffect(() => {
    void loadRoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadRoom]);

  // Mark the export on the server BEFORE handing over the file contents,
  // so the revision bookkeeping is recorded even if saving/sharing fails.
  const markExportedAndRefetch = async (format: string): Promise<ExportResponse | null> => {
    try {
      await apiFetch(`/api/tournaments/${encodeURIComponent(slug)}/export`, {
        method: 'POST',
        body: JSON.stringify({ realNames, format }),
      });
    } catch (e: any) {
      setError(e?.message || 'Export failed.');
      return null;
    }
    await loadExport();
    try {
      return await apiFetch<ExportResponse>(`/api/tournaments/${encodeURIComponent(slug)}/export`);
    } catch {
      return exportData;
    }
  };

  async function saveContent(label: string, filename: string, content: string, mimeType = 'text/plain') {
    await saveAndShareTextFile(filename, content, mimeType);
    setCopiedLabel(label);
    setTimeout(() => setCopiedLabel((cur) => (cur === label ? null : cur)), 2000);
  }

  const sendDestination = async (format: 'tsh' | 'tou' | 'csv' | 'summary') => {
    if (!room) return;
    setBusy(true);
    setError(null);
    try {
      const bundle = await markExportedAndRefetch(format);
      if (!bundle) return;
      const baseName = room.tournament.slug;
      if (format === 'tsh') {
        const multi = (bundle.tshFiles?.length ?? 0) > 1;
        await saveContent('tsh', multi ? `${baseName}.tsh` : `${baseName}.t`, multi ? (bundle.tshArchive ?? bundle.tsh) : bundle.tsh);
      } else if (format === 'tou') {
        await saveContent('tou', `${baseName}.tou`, bundle.tou);
      } else if (format === 'csv') {
        await saveContent('csv', `${baseName}-standings.csv`, bundle.csv, 'text/csv');
      } else {
        const lines = room.standings
          .map((r) => `${formatStandingRank(r.rank, r.tied)}. @${r.entry.handle} ${r.entry.wins}-${r.entry.losses} ${formatSpread(r.entry.spread)}`)
          .join('\n');
        await Clipboard.setStringAsync(`${room.tournament.name}\n${lines}`);
        setCopiedSummary(true);
        setTimeout(() => setCopiedSummary(false), 2000);
      }
      await loadRoom();
    } catch {
      setError('Could not generate export.');
    } finally {
      setBusy(false);
    }
  };

  const sendTshDivision = async (file: TshDivisionFile) => {
    if (!room) return;
    setBusy(true);
    setError(null);
    try {
      const bundle = await markExportedAndRefetch('tsh');
      if (!bundle) return;
      const freshFile = bundle.tshFiles?.find((f) => f.divisionId === file.divisionId) ?? file;
      await saveContent(freshFile.filename, freshFile.filename, freshFile.content);
      await loadRoom();
    } catch {
      setError('Could not generate export.');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !room) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.gold} />
        <Text style={styles.muted}>Loading report…</Text>
      </View>
    );
  }

  if (!room) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.centerTitle}>Report not found</Text>
        <Pressable style={styles.amberBtn} onPress={() => navigation.navigate('Tournaments')}>
          <Text style={styles.amberBtnText}>Back to noticeboard</Text>
        </Pressable>
      </View>
    );
  }

  const t = room.tournament;
  const recordedTables = room.tables.filter((tbl) => tbl.scoreSlip);
  const canSendResults = room.isCrew && room.myRole !== 'steward';
  const divisions = t.divisions.length > 0 ? t.divisions : [{ id: 'div_1', name: 'Division 1 · Open' }];

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.column}>
          <View style={styles.topRow}>
            <Pressable onPress={() => navigation.goBack()} hitSlop={8}>
              <Text style={styles.backLink}>← Back to room</Text>
            </Pressable>
            <Pressable onPress={() => navigation.navigate('DirectorProfile', { handle: t.hostHandle })} hitSlop={8}>
              <Text style={styles.backLink}>Director record: @{t.hostHandle}</Text>
            </Pressable>
          </View>

          <Text style={styles.pageTitle}>{t.name}</Text>
          <Text style={styles.pageSub}>
            Report · {formatEventStateWord(t.status)} · {formatTournamentSummaryLine(t)}
          </Text>

          <View style={styles.headerBtns}>
            {canSendResults ? (
              <Pressable
                style={[styles.amberBtn, busy && styles.btnBusy]}
                disabled={busy}
                onPress={() => {
                  const next = !sendOpen;
                  setSendOpen(next);
                  if (next) void loadExport();
                }}
              >
                <Text style={styles.amberBtnText}>{sendOpen ? 'Close send results' : 'Send results'}</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={styles.outlineBtn}
              onPress={async () => {
                const lines = room.standings
                  .map((r) => `${formatStandingRank(r.rank, r.tied)}. @${r.entry.handle} ${r.entry.wins}-${r.entry.losses} ${formatSpread(r.entry.spread)}`)
                  .join('\n');
                await Clipboard.setStringAsync(`${t.name}\n${lines}`);
                setCopiedLabel('report');
                setTimeout(() => setCopiedLabel(null), 2000);
              }}
            >
              <Text style={styles.outlineBtnText}>{copiedLabel === 'report' ? 'Copied!' : 'Copy report'}</Text>
            </Pressable>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={() => setError(null)} hitSlop={6}><CloseIcon size={14} color={colors.muted} /></Pressable>
            </View>
          ) : null}

          {sendOpen && exportData ? (
            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Send results</Text>
              <Text style={styles.panelSub}>
                {exportData.preflight.playerCount} players · {exportData.preflight.roundCount} rounds
                {exportData.preflight.forfeitCount > 0 ? ` · ${exportData.preflight.forfeitCount} forfeit` : ''}
                {exportData.preflight.voidCount > 0 ? ` · ${exportData.preflight.voidCount} void` : ''}
                {exportData.preflight.missingRealNames.length > 0
                  ? ` · ${exportData.preflight.missingRealNames.length} players have no real name`
                  : ''}
              </Text>
              <Text style={styles.panelNote}>
                Files download with the same names as web — save them via the share sheet, or copy the club summary below.
              </Text>
              {exportData.preflight.changedSinceLastExport ? (
                <Text style={styles.changedWarn}>Results changed since your last export. Send again?</Text>
              ) : null}
              {exportData.preflight.unrecordedTables > 0 ? (
                <Text style={styles.unrecordedWarn}>
                  {exportData.preflight.unrecordedTables} table{exportData.preflight.unrecordedTables === 1 ? '' : 's'} have no result yet. The file will show 0/0 for them.
                </Text>
              ) : null}

              {exportData.preflight.missingRealNames.length > 0 ? (
                <View style={styles.realNamesBox}>
                  <Text style={styles.realNamesTitle}>Real names for official rating files</Text>
                  <View style={{ gap: 8, marginTop: 8 }}>
                    {exportData.preflight.missingRealNames.map((m) => (
                      <View key={m.userId} style={styles.realNameRow}>
                        <Text numberOfLines={1} style={styles.realNameHandle}>@{m.handle}</Text>
                        <TextInput
                          value={realNames[m.userId] ?? ''}
                          onChangeText={(v) => setRealNames((prev) => ({ ...prev, [m.userId]: v }))}
                          placeholder="Last, First"
                          placeholderTextColor={colors.muted2}
                          style={styles.realNameInput}
                        />
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              {exportData.preflight.flaggedGames.length > 0 ? (
                <View style={styles.flaggedBox}>
                  <Text style={styles.flaggedTitle}>Flagged forfeits and voids</Text>
                  {exportData.preflight.flaggedGames.map((fg, i) => (
                    <Text key={i} style={styles.flaggedItem}>{fg.summary}</Text>
                  ))}
                </View>
              ) : null}

              <View style={{ gap: 8 }}>
                <Pressable style={[styles.destBtn, busy && styles.btnBusy]} disabled={busy} onPress={() => void sendDestination('tsh')}>
                  <Text style={styles.destBtnText}>
                    {(exportData.tshFiles?.length ?? 0) > 1
                      ? `Download TSH archive (${exportData.tshFiles!.length} divisions)`
                      : 'Download TSH file'}
                    {copiedLabel === 'tsh' ? ' — saved!' : ''}
                  </Text>
                </Pressable>
                <Pressable style={[styles.destBtn, busy && styles.btnBusy]} disabled={busy} onPress={() => void sendDestination('tou')}>
                  <Text style={styles.destBtnText}>Download TOU file{copiedLabel === 'tou' ? ' — saved!' : ''}</Text>
                </Pressable>
                <Pressable style={[styles.destBtn, busy && styles.btnBusy]} disabled={busy} onPress={() => void sendDestination('csv')}>
                  <Text style={styles.destBtnText}>Download CSV{copiedLabel === 'csv' ? ' — saved!' : ''}</Text>
                </Pressable>
                <Pressable style={[styles.destBtn, busy && styles.btnBusy]} disabled={busy} onPress={() => void sendDestination('summary')}>
                  <Text style={styles.destBtnText}>{copiedSummary ? 'Summary copied!' : 'Copy club summary'}</Text>
                </Pressable>
              </View>

              {(exportData.tshFiles?.length ?? 0) > 1 ? (
                <View style={styles.realNamesBox}>
                  <Text style={styles.realNamesTitle}>Or one division at a time (.t files)</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                    {exportData.tshFiles!.map((file) => (
                      <Pressable
                        key={file.divisionId}
                        style={[styles.divFileBtn, busy && styles.btnBusy]}
                        disabled={busy}
                        onPress={() => void sendTshDivision(file)}
                      >
                        <Text style={styles.divFileText}>
                          {file.divisionName} · {file.filename}{copiedLabel === file.filename ? ' — saved!' : ''}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}

          {t.status === 'final' && t.provisionalUntil ? (
            <View style={styles.provisionalBox}>
              <Text style={styles.provisionalText}>
                Provisional results — 24-hour correction window closes{' '}
                {new Date(t.provisionalUntil).toLocaleString()}.
              </Text>
            </View>
          ) : null}

          <View style={{ marginTop: 20 }}>
            <Text style={styles.sectionLabel}>Final standings</Text>
            {divisions.map((div: any) => {
              const divRows = computeStandings(room.entries, div.id);
              return (
                <View key={div.id} style={{ marginTop: 10 }}>
                  {divisions.length > 1 ? <Text style={styles.divName}>{div.name}</Text> : null}
                  {divRows.length === 0 ? (
                    <View style={styles.simplePanel}><Text style={styles.simplePanelText}>No standings recorded yet.</Text></View>
                  ) : (
                    <View style={styles.rowsPanel}>
                      <View style={styles.rowsHead}>
                        <Text style={styles.rowsHeadText}>Player</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                          <Text style={styles.rowsHeadText}>W–L</Text>
                          <Text style={[styles.rowsHeadText, { width: 64, textAlign: 'right' }]}>Spread</Text>
                        </View>
                      </View>
                      {divRows.map((row) => (
                        <View key={row.entry.userId} style={styles.standingRow}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                            <Text style={styles.standingRank}>{formatStandingRank(row.rank, row.tied)}</Text>
                            <Text numberOfLines={1} style={styles.standingHandle}>@{row.entry.handle}</Text>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                            <Text style={styles.standingWL}>
                              {row.entry.wins}–{row.entry.losses}{row.entry.draws > 0 ? `–${row.entry.draws}` : ''}
                            </Text>
                            <Text style={[styles.standingSpread, { width: 64, textAlign: 'right' }]}>{formatSpread(row.entry.spread)}</Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </View>

          <View style={{ marginTop: 20 }}>
            <Text style={styles.sectionLabel}>Score slips</Text>
            {recordedTables.length === 0 ? (
              <View style={styles.simplePanel}><Text style={styles.simplePanelText}>No games recorded yet.</Text></View>
            ) : (
              <View style={[styles.rowsPanel, { marginTop: 10 }]}>
                {recordedTables.map((tbl) => {
                  const slip = tbl.scoreSlip!;
                  const s1 = tbl.seats[0];
                  const s2 = tbl.seats[1];
                  return (
                    <View key={tbl.id} style={styles.slipRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.slipTitle}>R{tbl.roundNumber} · Table {tbl.tableNumber}</Text>{' '}
                        <Text style={styles.slipText}>
                          {tbl.isBye
                            ? `@${s1?.handle ?? 'player'} (bye)`
                            : `@${s1?.handle ?? 'p1'} ${slip.p1Score}–${slip.p2Score} @${s2?.handle ?? 'p2'}`}
                        </Text>
                      </View>
                      <Text style={styles.slipMeta}>{slip.endReason}</Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          <View style={{ height: 20 }} />
        </View>
      </ScrollView>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    scrollContent: { paddingHorizontal: 12, paddingBottom: 32 },
    column: { width: '100%', maxWidth: 920, alignSelf: 'center' },
    center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
    muted: { color: colors.muted, fontSize: 14, fontFamily: fonts.regular },
    centerTitle: { color: colors.ink, fontSize: 18, fontFamily: fonts.bold },
    topRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 },
    backLink: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
    pageTitle: { color: colors.ink, fontSize: 28, fontFamily: fonts.extraBold, letterSpacing: -0.5, lineHeight: 32 },
    pageSub: { color: colors.muted, fontSize: 13.5, fontFamily: fonts.regular, marginTop: 4 },
    headerBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
    btnBusy: { opacity: 0.5 },
    amberBtn: {
      minHeight: 44, paddingHorizontal: 18, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 4, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center',
    },
    amberBtnText: { color: '#201806', fontSize: 13, fontFamily: fonts.extraBold },
    outlineBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    outlineBtnText: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    errorBox: {
      flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, borderRadius: 10, borderWidth: 1,
      borderColor: 'rgba(224,62,82,0.3)', backgroundColor: 'rgba(224,62,82,0.1)', paddingHorizontal: 12, paddingVertical: 10,
    },
    errorText: { color: colors.crimsonInk, fontSize: 12.5, fontFamily: fonts.bold, flex: 1 },
    errorDismiss: { color: colors.muted, fontSize: 13, fontFamily: fonts.bold, paddingHorizontal: 4 },
    panel: { marginTop: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 20, gap: 10 },
    panelTitle: { color: colors.ink, fontSize: 16, fontFamily: fonts.bold },
    panelSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 18 },
    panelNote: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 16 },
    changedWarn: { color: colors.goldInk, fontSize: 12.5, fontFamily: fonts.bold },
    unrecordedWarn: { color: colors.crimsonInk, fontSize: 12.5, fontFamily: fonts.bold },
    realNamesBox: { borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, padding: 16 },
    realNamesTitle: { color: colors.ink2, fontSize: 12.5, fontFamily: fonts.bold },
    realNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    realNameHandle: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, width: 96 },
    realNameInput: { flex: 1, minHeight: 38, borderRadius: 8, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, paddingHorizontal: 10, color: colors.ink, fontSize: 13, fontFamily: fonts.regular },
    flaggedBox: { borderRadius: 12, borderWidth: 1, borderColor: 'rgba(245,184,0,0.3)', backgroundColor: 'rgba(245,184,0,0.1)', padding: 14 },
    flaggedTitle: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
    flaggedItem: { color: colors.ink2, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 4, lineHeight: 17 },
    destBtn: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 16, justifyContent: 'center' },
    destBtnText: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    divFileBtn: { minHeight: 36, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    divFileText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold },
    provisionalBox: { marginTop: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(245,184,0,0.3)', backgroundColor: colors.surface, padding: 16 },
    provisionalText: { color: colors.ink2, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19 },
    sectionLabel: { color: colors.ink2, fontSize: 13, fontFamily: fonts.bold },
    divName: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold, marginBottom: 8 },
    simplePanel: { marginTop: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 20 },
    simplePanelText: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular },
    rowsPanel: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
    rowsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
    rowsHeadText: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold },
    standingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
    standingRank: { color: colors.ink2, fontSize: 13.5, fontFamily: fonts.extraBold, minWidth: 28, textAlign: 'center', fontVariant: ['tabular-nums'] },
    standingHandle: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.bold, flexShrink: 1 },
    standingWL: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.extraBold, fontVariant: ['tabular-nums'] },
    standingSpread: { color: colors.ink2, fontSize: 13.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    slipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
    slipTitle: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.bold },
    slipText: { color: colors.ink2, fontSize: 13.5, fontFamily: fonts.regular },
    slipMeta: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
  });
}
