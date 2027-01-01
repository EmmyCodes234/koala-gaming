import React, { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, ActivityIndicator,
} from 'react-native';
import { apiFetch } from '@/api/client';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CloseIcon } from '@/components/UiIcons';
import type { TableDispute, TournamentTable } from '@/lib/tournaments';

const REASON_PRESETS = ['Score correction', 'Wrong table', 'Mis-entered first'] as const;
const DISPUTE_CATEGORIES: Array<{ id: TableDispute['category']; label: string }> = [
  { id: 'score', label: 'Score' },
  { id: 'first_player', label: 'First player' },
  { id: 'wrong_opponent', label: 'Wrong opponent' },
  { id: 'other', label: 'Other' },
];

export function ResultSheetModal({
  slug, table, viewerUserId, viewerRole, onClose, onSaved,
}: {
  slug: string;
  table: TournamentTable;
  viewerUserId: string;
  viewerRole: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const s1 = table.seats[0];
  const s2 = table.seats[1];
  const isEdit = Boolean(table.scoreSlip);
  const selfLocked =
    (table.playerOneUserId === viewerUserId || table.playerTwoUserId === viewerUserId) &&
    viewerRole !== 'host';
  const canForfeitOrVoid = viewerRole === 'host' || viewerRole === 'director';

  const [p1Score, setP1Score] = useState(table.scoreSlip ? String(table.scoreSlip.p1Score) : '');
  const [p2Score, setP2Score] = useState(table.scoreSlip ? String(table.scoreSlip.p2Score) : '');
  const [firstSeat, setFirstSeat] = useState<0 | 1>(table.scoreSlip?.firstSeat ?? 0);
  const [reason, setReason] = useState(table.status === 'disputed' ? 'Dispute resolved' : 'Score correction');
  const [otherOpen, setOtherOpen] = useState(false);
  const [otherReason, setOtherReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(payload: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/tournaments/${encodeURIComponent(slug)}/tables/${table.tableNumber}/result`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onSaved();
    } catch (e: any) {
      if (e?.status === 401) {
        setError('Your session expired. Sign in again, then reopen this sheet.');
      } else {
        setError(e?.message || 'Could not save result.');
      }
    } finally {
      setBusy(false);
    }
  }

  function submitScores() {
    if (p1Score.trim() === '' || p2Score.trim() === '') {
      setError('Enter both scores before posting the result.');
      return;
    }
    const n1 = Number(p1Score);
    const n2 = Number(p2Score);
    if (!Number.isFinite(n1) || !Number.isFinite(n2) || n1 < 0 || n2 < 0) {
      setError('Scores must be zero or a positive number.');
      return;
    }
    void submit({
      action: table.status === 'disputed' ? 'resolve_dispute' : isEdit ? 'amend_result' : 'post_result',
      p1Score: n1,
      p2Score: n2,
      firstSeat,
      reason,
    });
  }

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.cardWrap}>
        <View style={styles.card}>
          <View style={styles.headRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>
                {isEdit ? 'Editing a posted result' : `Table ${table.tableNumber} · Score sheet`}
              </Text>
              <Text style={styles.sub}>@{s1?.handle ?? 'player 1'} vs @{s2?.handle ?? 'player 2'}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={6}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={() => setError(null)} hitSlop={6}><CloseIcon size={14} color={colors.muted} /></Pressable>
            </View>
          ) : null}

          {selfLocked ? (
            <View style={styles.lockBox}>
              <Text style={styles.lockText}>
                You are playing at this table. Ask another crew member or an official to adjust or
                record a manual result here.
              </Text>
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false}>
              {table.dispute ? (
                <View style={styles.disputeBox}>
                  <Text style={styles.disputeText}>
                    Flagged by @{table.dispute.byHandle}: {String(table.dispute.category).replace('_', ' ')}
                    {table.dispute.note ? ` — "${table.dispute.note}"` : ''}
                  </Text>
                </View>
              ) : null}

              <View style={styles.scoresRow}>
                {[
                  { seat: s1, label: s1?.handle ?? 'Player 1', value: p1Score, set: setP1Score, was: table.scoreSlip?.p1Score },
                  { seat: s2, label: s2?.handle ?? 'Player 2', value: p2Score, set: setP2Score, was: table.scoreSlip?.p2Score },
                ].map((col, idx) => (
                  <View key={idx} style={{ flex: 1 }}>
                    <View style={styles.scoreLabelRow}>
                      {col.seat ? <PlayerAvatar src={col.seat.avatarUrl} name={col.seat.name} size={22} /> : null}
                      <Text numberOfLines={1} style={styles.scoreLabel}>
                        @{col.label}
                        {isEdit && table.scoreSlip ? <Text style={{ color: colors.muted }}> (was {col.was})</Text> : null}
                      </Text>
                    </View>
                    <TextInput
                      value={col.value}
                      onChangeText={col.set}
                      keyboardType="number-pad"
                      style={styles.scoreInput}
                      accessibilityLabel={`Score for player ${idx + 1}`}
                    />
                  </View>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Who went first</Text>
              <View style={styles.firstRow}>
                {[
                  { seat: 0 as const, label: `@${s1?.handle ?? 'P1'}` },
                  { seat: 1 as const, label: `@${s2?.handle ?? 'P2'}` },
                ].map((opt) => {
                  const active = firstSeat === opt.seat;
                  return (
                    <Pressable
                      key={opt.seat}
                      onPress={() => setFirstSeat(opt.seat)}
                      style={[styles.firstBtn, active && styles.firstBtnActive]}
                      accessibilityState={active ? { selected: true } : {}}
                    >
                      <Text style={[styles.firstBtnText, active ? styles.firstBtnTextActive : styles.firstBtnTextMuted]}>{opt.label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {isEdit ? (
                <View>
                  <Text style={styles.fieldLabel}>Reason</Text>
                  <View style={styles.reasonChips}>
                    {REASON_PRESETS.map((preset) => {
                      const active = reason === preset;
                      return (
                        <Pressable
                          key={preset}
                          onPress={() => setReason(preset)}
                          style={[styles.reasonChip, active && styles.reasonChipActive]}
                          accessibilityState={active ? { selected: true } : {}}
                        >
                          <Text style={[styles.reasonChipText, active && styles.reasonChipTextActive]}>{preset}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <TextInput
                    value={reason}
                    onChangeText={setReason}
                    placeholder="One-line reason..."
                    placeholderTextColor={colors.muted2}
                    style={styles.reasonInput}
                  />
                </View>
              ) : null}

              <Pressable
                style={[styles.saveBtn, busy && styles.btnBusy]}
                disabled={busy}
                onPress={submitScores}
              >
                {busy ? (
                  <ActivityIndicator color="#181715" />
                ) : (
                  <Text style={styles.saveBtnText}>
                    {table.status === 'disputed' ? 'Resolve & save' : isEdit ? 'Save edit' : 'Post result'}
                  </Text>
                )}
              </Pressable>

              {canForfeitOrVoid ? (
                <View style={styles.otherSection}>
                  <Pressable onPress={() => setOtherOpen((v) => !v)} hitSlop={6}>
                    <Text style={styles.otherToggle}>{otherOpen ? 'Hide other outcomes' : 'Something else (forfeit or void)'}</Text>
                  </Pressable>
                  {otherOpen ? (
                    <View style={styles.otherBox}>
                      <TextInput
                        value={otherReason}
                        onChangeText={setOtherReason}
                        placeholder="Reason (required for void)..."
                        placeholderTextColor={colors.muted2}
                        style={styles.otherReasonInput}
                      />
                      <Pressable
                        style={[styles.otherBtn, busy && styles.btnBusy]}
                        disabled={busy}
                        onPress={() => void submit({ action: 'forfeit', winnerSeat: 0, reason: otherReason || 'No-show forfeit' })}
                      >
                        <Text style={styles.otherBtnText}>@{s1?.handle ?? 'P1'} wins by forfeit</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.otherBtn, busy && styles.btnBusy]}
                        disabled={busy}
                        onPress={() => void submit({ action: 'forfeit', winnerSeat: 1, reason: otherReason || 'No-show forfeit' })}
                      >
                        <Text style={styles.otherBtnText}>@{s2?.handle ?? 'P2'} wins by forfeit</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.voidBtn, busy && styles.btnBusy]}
                        disabled={busy}
                        onPress={() => void submit({ action: 'void', reason: otherReason })}
                      >
                        <Text style={styles.voidBtnText}>Void game</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </ScrollView>
          )}
        </View>
      </View>
    </View>
  );
}

export function DisputeModal({
  slug, table, onClose, onSaved,
}: {
  slug: string;
  table: TournamentTable;
  onClose: () => void;
  onSaved: () => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [category, setCategory] = useState<TableDispute['category']>('score');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function flag() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/tournaments/${encodeURIComponent(slug)}/tables/${table.tableNumber}/result`, {
        method: 'POST',
        body: JSON.stringify({ action: 'dispute', category, note }),
      });
      onSaved();
    } catch (e: any) {
      setError(e?.message || 'Could not flag table.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.cardWrap}>
        <View style={styles.card}>
          <Text style={styles.title}>Something&rsquo;s wrong · Table {table.tableNumber}</Text>
          <Text style={styles.sub}>
            Flag this result for a director. Scores are only changed by crew after review.
          </Text>
          {error ? <Text style={[styles.errorText, { marginTop: 8 }]}>{error}</Text> : null}
          <View style={styles.reasonChips}>
            {DISPUTE_CATEGORIES.map((c) => {
              const active = category === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setCategory(c.id)}
                  style={[styles.reasonChip, active && styles.reasonChipActive]}
                  accessibilityState={active ? { selected: true } : {}}
                >
                  <Text style={[styles.reasonChipText, active && styles.reasonChipTextActive]}>{c.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Optional note for the director..."
            placeholderTextColor={colors.muted2}
            multiline
            textAlignVertical="top"
            style={[styles.reasonInput, { minHeight: 72 }]}
          />
          <View style={styles.disputeActions}>
            <Pressable style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable style={[styles.saveBtnInline, busy && styles.btnBusy]} disabled={busy} onPress={() => void flag()}>
              {busy ? <ActivityIndicator color="#181715" /> : <Text style={styles.saveBtnText}>Flag for director</Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    overlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 60, justifyContent: 'flex-end' },
    backdrop: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)' },
    cardWrap: { padding: 12 },
    card: {
      maxHeight: '92%', borderRadius: 16, borderWidth: 1, borderColor: colors.lineStrong,
      backgroundColor: colors.surface, padding: 20,
    },
    headRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
    title: { color: colors.ink, fontSize: 17, fontFamily: fonts.bold, lineHeight: 22 },
    sub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, marginTop: 2 },
    closeBtn: { minHeight: 38, paddingHorizontal: 12, borderRadius: 8, justifyContent: 'center' },
    closeText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
    errorBox: {
      flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12,
      borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 10,
    },
    errorText: { color: colors.crimsonInk, fontSize: 12.5, fontFamily: fonts.bold, flex: 1 },
    errorDismiss: { color: colors.muted, fontSize: 13, fontFamily: fonts.bold, paddingHorizontal: 4 },
    lockBox: {
      marginTop: 14, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(245,184,0,0.4)',
      backgroundColor: 'rgba(245,184,0,0.1)', padding: 14,
    },
    lockText: { color: colors.ink2, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19 },
    disputeBox: {
      marginTop: 14, borderRadius: 10, borderWidth: 1,
      borderColor: 'rgba(224,62,82,0.35)', backgroundColor: 'rgba(224,62,82,0.1)', padding: 12,
    },
    disputeText: { color: colors.crimsonInk, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18 },
    scoresRow: { flexDirection: 'row', gap: 12, marginTop: 16 },
    scoreLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    scoreLabel: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold, flexShrink: 1 },
    scoreInput: {
      marginTop: 6, minHeight: 44, width: '100%', borderRadius: 10, borderWidth: 1,
      borderColor: colors.lineStrong, backgroundColor: colors.rail, paddingHorizontal: 12,
      color: colors.ink, fontSize: 16, fontFamily: fonts.extraBold,
    },
    fieldLabel: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold, marginTop: 16 },
    firstRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
    firstBtn: {
      flex: 1, minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: colors.line,
      backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
    },
    firstBtnActive: { borderColor: colors.gold, backgroundColor: colors.surface3 },
    firstBtnText: { fontSize: 12.5, fontFamily: fonts.bold },
    firstBtnTextActive: { color: colors.ink },
    firstBtnTextMuted: { color: colors.muted },
    reasonChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
    reasonChip: {
      minHeight: 36, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1,
      borderColor: colors.line, backgroundColor: colors.rail, justifyContent: 'center',
    },
    reasonChipActive: { borderColor: colors.gold, backgroundColor: colors.surface3 },
    reasonChipText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
    reasonChipTextActive: { color: colors.ink },
    reasonInput: {
      marginTop: 8, minHeight: 42, width: '100%', borderRadius: 10, borderWidth: 1,
      borderColor: colors.lineStrong, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 10,
      color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
    },
    saveBtn: {
      marginTop: 18, minHeight: 44, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 3, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center',
    },
    saveBtnInline: {
      minHeight: 42, paddingHorizontal: 16, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 3, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center',
    },
    saveBtnText: { color: '#181715', fontSize: 13.5, fontFamily: fonts.extraBold },
    btnBusy: { opacity: 0.5 },
    otherSection: { marginTop: 14, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
    otherToggle: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
    otherBox: {
      marginTop: 10, gap: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
      backgroundColor: colors.rail, padding: 14,
    },
    otherReasonInput: {
      minHeight: 40, width: '100%', borderRadius: 8, borderWidth: 1, borderColor: colors.lineStrong,
      backgroundColor: colors.surface, paddingHorizontal: 10, color: colors.ink, fontSize: 12.5, fontFamily: fonts.regular,
    },
    otherBtn: {
      minHeight: 40, borderRadius: 8, borderWidth: 1, borderColor: colors.line,
      backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
    },
    otherBtnText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
    voidBtn: {
      minHeight: 40, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(224,62,82,0.4)',
      backgroundColor: 'rgba(224,62,82,0.1)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
    },
    voidBtnText: { color: colors.crimsonInk, fontSize: 12, fontFamily: fonts.bold },
    disputeActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 16, alignItems: 'center' },
    cancelBtn: { minHeight: 42, paddingHorizontal: 14, justifyContent: 'center' },
    cancelBtnText: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.bold },
  });
}
