import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, ActivityIndicator,
} from 'react-native';
import { apiFetch } from '@/api/client';
import { fonts } from '@/theme/tokens';
import { CheckIcon, CloseIcon } from '@/components/UiIcons';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { CountryFlag } from '@/components/CountryFlag';
import {
  CREW_ROLE_CARDS, PAIRING_METHODS, formatRelativeAge,
  type CrewRole, type PairingIntent, type PairingMethod, type PairingPreviewResult,
  type PublishChecklistItem, type RoundChooserOption, type TournamentAuditEntry,
  type TournamentEntry, type TournamentRoomSnapshot, type TournamentTable,
} from '@/lib/tournaments';

interface DirectorBundle {
  checklist: PublishChecklistItem[];
  locks?: unknown;
  pairing: {
    roundNumber: number;
    pendingTablesCount: number;
    chooserOptions: RoundChooserOption[];
    preview: PairingPreviewResult;
    activeEntries: TournamentEntry[];
  } | null;
  audit: TournamentAuditEntry[];
}

type Tool = 'add_player' | 'crew' | 'door' | 'announce' | 'audit' | null;

function HandleAutocomplete({
  value, onChange, placeholder, disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Array<{ handle: string; name: string; avatarUrl?: string; countryCode?: string }>>([]);
  const q = value.trim().replace(/^@/, '');

  useEffect(() => {
    if (q.length < 2) { setItems([]); setOpen(false); return; }
    let alive = true;
    const t = setTimeout(() => {
      apiFetch<{ players: Array<{ handle: string; name: string; avatarUrl?: string; countryCode?: string }> }>(
        `/api/players?q=${encodeURIComponent(q)}`,
      )
        .then((data) => {
          if (!alive) return;
          const list = (data.players ?? []).filter((u) => !/^qa(smoke|test)/i.test(u.handle));
          setItems(list);
          setOpen(list.length > 0);
        })
        .catch(() => { if (alive) { setItems([]); setOpen(false); } });
    }, 220);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);

  return (
    <View style={{ flex: 1, position: 'relative' }}>
      <TextInput
        value={value}
        onChangeText={(v) => { onChange(v); setOpen(true); }}
        onFocus={() => { if (items.length > 0) setOpen(true); }}
        placeholder={placeholder}
        placeholderTextColor={colors.muted2}
        editable={!disabled}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.handleInput}
        accessibilityLabel="Player handle"
      />
      {open && items.length > 0 ? (
        <View style={styles.suggestBox}>
          {items.map((u) => (
            <Pressable
              key={u.handle}
              style={styles.suggestRow}
              onPress={() => { onChange(`@${u.handle}`); setOpen(false); }}
            >
              <PlayerAvatar src={u.avatarUrl} name={u.name} size={26} />
              <Text numberOfLines={1} style={styles.suggestHandle}>@{u.handle}</Text>
              {u.countryCode ? <CountryFlag code={u.countryCode} size={10} /> : null}
              <Text numberOfLines={1} style={styles.suggestName}>{u.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function DirectorPanel({
  room, myRole, onRefresh, onOpenScoreSheet, onFinish, onPublish, navigation,
}: {
  room: TournamentRoomSnapshot;
  myRole: CrewRole;
  onRefresh: () => Promise<void> | void;
  onOpenScoreSheet: (table: TournamentTable) => void;
  onFinish: () => void;
  onPublish: () => void;
  navigation: any;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = room.tournament;
  const slug = t.slug;
  const canPairOrManage = myRole === 'host' || myRole === 'director';

  const [bundle, setBundle] = useState<DirectorBundle | null>(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [selectedIntent, setSelectedIntent] = useState<PairingIntent>(t.intent);
  const [allowRepeat, setAllowRepeat] = useState(false);
  const [byePlacement, setByePlacement] = useState<'lowest_no_bye' | 'top_down'>('lowest_no_bye');
  const [gibsonize, setGibsonize] = useState(true);
  const [methodOverride, setMethodOverride] = useState<'' | PairingMethod>('');
  const [factorValue, setFactorValue] = useState('2');
  const [fontesSize, setFontesSize] = useState('6');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [earlyPair, setEarlyPair] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const [now, setNow] = useState(() => Date.now());
  const [manualMode, setManualMode] = useState(false);
  const [manualPairs, setManualPairs] = useState<Array<{ p1UserId: string; p2UserId: string }>>([]);
  const [manualByeUserIds, setManualByeUserIds] = useState<string[]>([]);
  const [pickedUserId, setPickedUserId] = useState<string | null>(null);
  const [finishArmed, setFinishArmed] = useState(false);

  const [activeTool, setActiveTool] = useState<Tool>(null);
  const toggleTool = (tool: Exclude<Tool, null>) =>
    setActiveTool((cur) => (cur === tool ? null : tool));

  const [addHandle, setAddHandle] = useState('');
  const [crewHandle, setCrewHandle] = useState('');
  const [crewRole, setCrewRole] = useState<CrewRole>('steward');
  const [doorSearch, setDoorSearch] = useState('');
  const [walkInInput, setWalkInInput] = useState('');
  const [removeConfirmUserId, setRemoveConfirmUserId] = useState<string | null>(null);
  const [removeReason, setRemoveReason] = useState('');
  const [announceText, setAnnounceText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDirectorData = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        intent: selectedIntent,
        allowRepeat: allowRepeat ? '1' : '0',
        byePlacement,
        gibsonize: gibsonize ? '1' : '0',
        ...(methodOverride ? { method: methodOverride } : {}),
        ...(methodOverride === 'factor' ? { factor: String(Number(factorValue) || 2) } : {}),
        ...(methodOverride === 'initial_fontes' ? { fontesSize: String(Number(fontesSize) || 6) } : {}),
      });
      const data = await apiFetch<DirectorBundle>(`/api/tournaments/${encodeURIComponent(slug)}/director?${params.toString()}`);
      setBundle(data);
    } catch {
      // Ignore transient errors.
    }
  }, [allowRepeat, byePlacement, factorValue, fontesSize, gibsonize, methodOverride, selectedIntent, slug]);

  useEffect(() => {
    void loadDirectorData();
  }, [loadDirectorData, room.tournament.revision]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  const callDirector = async (body: Record<string, unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/tournaments/${encodeURIComponent(slug)}/director`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      await onRefresh();
      await loadDirectorData();
      return true;
    } catch (e: any) {
      setError(e?.message || 'Director action failed.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const seatPlayer = async (tableNumber: number, targetUserId?: string) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/tournaments/${encodeURIComponent(slug)}/tables/${tableNumber}/result`, {
        method: 'POST',
        body: JSON.stringify({ action: 'seat_player', targetUserId }),
      });
      await onRefresh();
    } catch (e: any) {
      setError(e?.message || 'Could not seat player.');
    } finally {
      setBusy(false);
    }
  };

  const openManualFromPreview = () => {
    const preview = bundle?.pairing?.preview;
    if (preview) {
      setManualPairs(preview.tables.map((tbl) => ({ p1UserId: tbl.p1UserId, p2UserId: tbl.p2UserId })));
      setManualByeUserIds(
        preview.byeUsers?.length
          ? preview.byeUsers.map((b) => b.userId)
          : preview.byeUser
            ? [preview.byeUser.userId]
            : [],
      );
    }
    setPickedUserId(null);
    setManualMode(true);
  };

  const currentRoundTables = room.tables.filter((tbl) => tbl.roundNumber === t.currentRound);
  const graceMs = t.where === 'online' ? 180_000 : 300_000;
  const currentRoundPublishedAt =
    room.rounds.find((r) => r.roundNumber === t.currentRound)?.publishedAt;
  const attentionTables = currentRoundTables.filter((tbl) => {
    if (tbl.status === 'disputed' || Boolean(tbl.escalatedAt)) return true;
    if (tbl.status === 'waiting' || tbl.status === 'half_seated') {
      const startAt = currentRoundPublishedAt ?? tbl.updatedAt;
      return now - startAt >= graceMs;
    }
    return false;
  });
  const completedInRound = currentRoundTables.filter((tbl) => tbl.status === 'recorded').length;
  const activeCount = room.entries.filter(
    (e) => e.status === 'registered' || e.status === 'checked_in' || e.status === 'active',
  ).length;
  const previousRound =
    t.currentRound > 1
      ? room.rounds.find((r) => r.roundNumber === t.currentRound - 1)
      : null;

  const placedIds = new Set<string>();
  for (const p of manualPairs) {
    placedIds.add(p.p1UserId);
    placedIds.add(p.p2UserId);
  }
  for (const id of manualByeUserIds) placedIds.add(id);
  const unplacedEntries = (bundle?.pairing?.activeEntries ?? []).filter(
    (e) => !placedIds.has(e.userId),
  );
  const entryById = useMemo(() => new Map(room.entries.map((e) => [e.userId, e])), [room.entries]);

  const handleManualPick = (userId: string) => {
    if (!pickedUserId) {
      setPickedUserId(userId);
      return;
    }
    if (pickedUserId === userId) {
      setPickedUserId(null);
      return;
    }
    setManualPairs((prev) => [...prev, { p1UserId: pickedUserId, p2UserId: userId }]);
    setPickedUserId(null);
  };

  const checkboxRow = (label: string, checked: boolean, onToggle: () => void) => (
    <Pressable style={styles.checkboxRow} onPress={onToggle} accessibilityRole="checkbox" accessibilityState={{ checked }}>
      <View style={[styles.checkbox, checked && styles.checkboxOn]}>
        {checked ? <CheckIcon size={14} color="#181715" /> : null}
      </View>
      <Text style={styles.checkboxLabel}>{label}</Text>
    </Pressable>
  );

  const toolBtn = (label: string, active: boolean, onPress: () => void, opts?: { danger?: boolean; disabled?: boolean }) => (
    <Pressable
      key={label}
      onPress={onPress}
      disabled={opts?.disabled}
      style={({ pressed }) => [
        styles.toolBtn,
        active && styles.toolBtnActive,
        opts?.danger && styles.toolBtnDanger,
        (opts?.disabled || pressed) && styles.btnBusy,
      ]}
      accessibilityState={active ? { selected: true } : {}}
    >
      <Text style={[styles.toolBtnText, active && styles.toolBtnTextActive, opts?.danger && styles.toolBtnDangerText]}>{label}</Text>
    </Pressable>
  );

  const chipPick = (label: string, active: boolean, onPress: () => void) => (
    <Pressable key={label} onPress={onPress} style={[styles.optChip, active && styles.optChipActive]} accessibilityState={active ? { selected: true } : {}}>
      <Text style={[styles.optChipText, active ? styles.optChipTextActive : styles.optChipTextMuted]}>{label}</Text>
    </Pressable>
  );

  const previewByes = bundle?.pairing?.preview
    ? bundle.pairing.preview.byeUsers?.length
      ? bundle.pairing.preview.byeUsers
      : bundle.pairing.preview.byeUser
        ? [bundle.pairing.preview.byeUser]
        : []
    : [];

  return (
    <View style={styles.root}>
      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={() => setError(null)} hitSlop={6}><CloseIcon size={14} color={colors.muted} /></Pressable>
        </View>
      ) : null}

      {attentionTables.length > 0 ? (
        <View style={styles.panel}>
          <View style={styles.panelHeroHead}>
            <View style={styles.attentionDot} />
            <Text style={styles.panelHeadTitle}>Needs attention</Text>
            <View style={styles.attentionCount}><Text style={styles.attentionCountText}>{attentionTables.length}</Text></View>
          </View>
          {attentionTables.map((tbl) => {
            const roundStartAt =
              room.rounds.find((r) => r.roundNumber === tbl.roundNumber)?.publishedAt ?? tbl.updatedAt;
            const graceExpired =
              (tbl.status === 'waiting' || tbl.status === 'half_seated') && now - roundStartAt >= graceMs;
            const detail = tbl.status === 'disputed'
              ? `Flagged: ${String(tbl.dispute?.category ?? '').replace('_', ' ')}`
              : tbl.escalatedAt
                ? `Director asked ${formatRelativeAge(tbl.escalatedAt, now)}${graceExpired ? ' · Grace expired' : ''}`
                : graceExpired
                  ? 'Grace expired · ready to assign or forfeit'
                  : tbl.status === 'half_seated' ? '1 seated · waiting' : 'Waiting for seats';
            return (
              <View key={tbl.id} style={styles.attentionRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.attentionTitle}>Table {tbl.tableNumber} · @{tbl.seats[0]?.handle} vs @{tbl.seats[1]?.handle}</Text>
                  <Text style={styles.attentionSub}>{detail}</Text>
                </View>
                <View style={styles.attentionBtns}>
                  {canPairOrManage && (tbl.status === 'waiting' || tbl.status === 'half_seated') ? (
                    <Pressable style={[styles.outlineBtn, busy && styles.btnBusy]} disabled={busy} onPress={() => void seatPlayer(tbl.tableNumber)}>
                      <Text style={styles.outlineBtnText}>Seat both</Text>
                    </Pressable>
                  ) : null}
                  {myRole !== 'steward' ? (
                    <Pressable style={styles.outlineBtn} onPress={() => onOpenScoreSheet(tbl)}>
                      <Text style={styles.outlineBtnText}>Resolve</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {t.status === 'draft' && bundle ? (
        <View style={styles.panelPad}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionHead}>Readiness checklist</Text>
            {canPairOrManage ? (
              <Pressable style={styles.amberBtnSm} onPress={onPublish}>
                <Text style={styles.amberBtnSmText}>Ready to publish</Text>
              </Pressable>
            ) : null}
          </View>
          <View style={{ marginTop: 10, gap: 6 }}>
            {bundle.checklist.map((item) => (
              <Pressable
                key={item.id}
                style={styles.checklistRow}
                onPress={() => navigation.navigate('TournamentSettings', { slug })}
              >
                <Text style={styles.checklistLabel}>{item.label}</Text>
                <Text style={[styles.checklistState, item.ok ? { color: colors.emeraldInk } : { color: colors.goldInk }]}>
                  {item.ok ? 'Ready' : 'Fix'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.panel}>
        {t.divisions.map((div) => {
          const members = room.entries.filter(
            (e) => e.divisionId === div.id && e.status !== 'withdrawn' && e.status !== 'removed',
          );
          return (
            <View key={div.id}>
              <View style={styles.divHeadRow}>
                <Text style={styles.divHeadName}>{div.name}</Text>
                <Text style={styles.divHeadCount}>{members.length} entrants</Text>
              </View>
              {members.length === 0 ? (
                <Text style={styles.mutedPad}>No players yet.</Text>
              ) : (
                <View style={{ paddingVertical: 6 }}>
                  {members.map((e) => (
                    <Text key={e.id} style={styles.entrantLine}>
                      {e.name}{' '}
                      <Text style={{ color: colors.muted }}>({e.wins}–{e.losses})</Text>
                    </Text>
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </View>

      <View style={styles.panel}>
        <View style={styles.runSheetHead}>
          <Text style={styles.sectionHead}>Run sheet</Text>
          <View style={styles.rolePill}><Text style={styles.rolePillText}>{myRole}</Text></View>
        </View>

        <View style={styles.runRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.runRowText}>
              <Text style={styles.runRowStrong}>Entries</Text>{' '}
              <Text style={{ color: colors.muted }}>{activeCount} of {t.capacity} entered</Text>
            </Text>
          </View>
          {canPairOrManage && t.status !== 'archived' ? (
            toolBtn(activeTool === 'add_player' ? 'Close' : 'Add player', activeTool === 'add_player', () => toggleTool('add_player'))
          ) : null}
        </View>

        {previousRound ? (
          <View style={styles.runRow}>
            <Text style={styles.runRowText}>
              <Text style={styles.runRowStrong}>Round {previousRound.roundNumber}</Text>{' '}
              <Text style={{ color: colors.muted }}>{previousRound.completedTables} of {previousRound.totalTables} complete</Text>
            </Text>
            <Text style={styles.runRowMuted}>{previousRound.status === 'complete' ? 'Complete' : 'Pending'}</Text>
          </View>
        ) : null}

        <View style={[styles.runRow, styles.runRowCurrent]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.runRowText}>
              <Text style={styles.runRowStrong}>{t.currentRound > 0 ? `Round ${t.currentRound}` : 'Round 1'}</Text>{' '}
              <Text style={{ color: colors.muted }}>
                {t.currentRound > 0 ? `${completedInRound} of ${currentRoundTables.length} tables finished` : 'Not paired'}
              </Text>
            </Text>
            {currentRoundTables.length > 0 ? (
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.round((completedInRound / Math.max(1, currentRoundTables.length)) * 100)}%` }]} />
              </View>
            ) : null}
          </View>
          {canPairOrManage ? (
            t.currentRound === 0 && t.status === 'registration' ? (
              <Pressable style={styles.amberBtnSm} onPress={() => setChooserOpen((v) => !v)}>
                <Text style={styles.amberBtnSmText}>Pair round 1</Text>
              </Pressable>
            ) : currentRoundTables.length > 0 ? (
              toolBtn('Post result', false, () => {
                const target =
                  attentionTables[0] ??
                  currentRoundTables.find((tbl) => !tbl.isBye) ??
                  currentRoundTables[0];
                if (target) onOpenScoreSheet(target);
              })
            ) : null
          ) : null}
        </View>

        {t.currentRound > 0 && t.currentRound < t.totalRounds ? (
          <View style={styles.runRow}>
            <Text style={styles.runRowText}>
              <Text style={styles.runRowStrong}>Round {t.currentRound + 1}</Text>{' '}
              <Text style={{ color: colors.muted }}>Not paired</Text>
            </Text>
            {canPairOrManage && t.status === 'live' ? (
              <Pressable style={styles.amberBtnSm} onPress={() => setChooserOpen((v) => !v)}>
                <Text style={styles.amberBtnSmText}>Pair</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View style={styles.runRowLast}>
          <View style={styles.rowBetween}>
            <Text style={styles.runRowText}>
              <Text style={styles.runRowStrong}>Finish</Text>{' '}
              <Text style={{ color: colors.muted }}>
                {t.status === 'final'
                  ? 'Provisional (24h)'
                  : t.status === 'archived'
                    ? 'Archived'
                    : t.status === 'paused'
                      ? 'Paused'
                      : `${t.currentRound} of ${t.totalRounds} rounds`}
              </Text>
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {canPairOrManage && (t.status === 'live' || t.status === 'paused') ? (
                <Pressable
                  style={[styles.outlineBtn, finishArmed && styles.finishArmedBtn]}
                  onPress={() => {
                    if (!finishArmed) { setFinishArmed(true); return; }
                    setFinishArmed(false);
                    onFinish();
                  }}
                >
                  <Text style={[styles.outlineBtnText, finishArmed && { color: colors.crimsonInk }]}>
                    {finishArmed ? 'Confirm finish' : 'Finish event'}
                  </Text>
                </Pressable>
              ) : null}
              {canPairOrManage && t.status === 'final' ? (
                toolBtn(reopenOpen ? 'Close' : 'Reopen event', reopenOpen, () => setReopenOpen((v) => !v))
              ) : null}
            </View>
          </View>
          {reopenOpen && canPairOrManage && t.status === 'final' ? (
            <View style={styles.inlineForm}>
              <TextInput
                value={reopenReason}
                onChangeText={setReopenReason}
                placeholder="Reason for reopening..."
                placeholderTextColor={colors.muted2}
                style={[styles.inlineInput, { flex: 1 }]}
              />
              <Pressable
                style={[styles.outlineBtn, (busy || !reopenReason.trim()) && styles.btnBusy]}
                disabled={busy || !reopenReason.trim()}
                onPress={async () => {
                  const ok = await callDirector({ action: 'reopen', reason: reopenReason.trim() });
                  if (ok) { setReopenReason(''); setReopenOpen(false); }
                }}
              >
                <Text style={styles.outlineBtnText}>Confirm reopen</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>

      {activeTool === 'add_player' ? (
        <View style={styles.panelPad}>
          <Text style={styles.sectionHead}>Add player by handle</Text>
          <View style={styles.inlineForm}>
            <HandleAutocomplete
              value={addHandle}
              onChange={setAddHandle}
              placeholder="@handle"
              disabled={busy}
            />
            <Pressable
              style={[styles.amberBtnSm, busy && styles.btnBusy]}
              disabled={busy}
              onPress={async () => {
                const ok = await callDirector({ action: 'add_player', handle: addHandle });
                if (ok) { setAddHandle(''); setActiveTool(null); }
              }}
            >
              <Text style={styles.amberBtnSmText}>Add</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {chooserOpen && bundle?.pairing ? (
        <View style={styles.panel}>
          <View style={styles.panelHeroHead}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.sectionHead}>Pair round {bundle.pairing.roundNumber}</Text>
              {bundle.pairing.pendingTablesCount > 0 ? (
                <Text style={styles.mutedSmall}>
                  {bundle.pairing.pendingTablesCount} table{bundle.pairing.pendingTablesCount === 1 ? '' : 's'} still playing. Their results will count when posted.
                </Text>
              ) : null}
            </View>
            <Pressable style={styles.closeToolBtn} onPress={() => setChooserOpen(false)}>
              <Text style={styles.closeToolText}>Close</Text>
            </Pressable>
          </View>

          <View style={{ padding: 16 }}>
            {!manualMode ? (
              <>
                <View style={{ gap: 10 }}>
                  {bundle.pairing.chooserOptions.map((opt) => {
                    const active = selectedIntent === opt.intent;
                    return (
                      <Pressable
                        key={opt.intent}
                        disabled={opt.disabled}
                        onPress={() => { setSelectedIntent(opt.intent); setAllowRepeat(false); }}
                        style={[styles.intentCard, active && styles.intentCardActive, opt.disabled && styles.btnBusy]}
                        accessibilityState={active ? { selected: true } : {}}
                      >
                        <View style={styles.rowBetween}>
                          <Text style={styles.intentTitle}>{opt.title}</Text>
                          {opt.recommended ? <Text style={styles.recommendedPill}>Recommended</Text> : null}
                        </View>
                        <Text style={styles.intentSub}>{opt.disabledReason ?? opt.tradeoff}</Text>
                        {opt.twoRoundLines.map((line, idx) => (
                          <Text key={idx} style={styles.intentLine}>{line}</Text>
                        ))}
                      </Pressable>
                    );
                  })}
                  <Pressable style={styles.intentCard} onPress={openManualFromPreview}>
                    <Text style={styles.intentTitle}>I&rsquo;ll set the pairings</Text>
                    <Text style={styles.intentSub}>Tap players to pair tables manually or assign the bye.</Text>
                  </Pressable>
                </View>

                <View style={styles.previewBox}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.previewTitle}>
                      Preview: {bundle.pairing.preview.tables.length} tables
                      {previewByes.length > 0 ? ` · ${previewByes.length} ${previewByes.length === 1 ? 'bye' : 'byes'}` : ''}
                      {bundle.pairing.preview.repeats.length > 0 ? ` · ${bundle.pairing.preview.repeats.length} repeat${bundle.pairing.preview.repeats.length === 1 ? '' : 's'}` : ''}
                    </Text>
                    <Pressable style={styles.outlineBtnSm} onPress={openManualFromPreview}>
                      <Text style={styles.outlineBtnSmText}>Edit tables</Text>
                    </Pressable>
                  </View>
                  <View style={{ gap: 6, marginTop: 8 }}>
                    {bundle.pairing.preview.tables.map((tbl) => (
                      <View key={tbl.tableNumber} style={styles.previewTableRow}>
                        <Text style={styles.previewTableText}>
                          Table {tbl.tableNumber}
                          {t.divisions.length > 1 && tbl.divisionId
                            ? ` · ${t.divisions.find((d) => d.id === tbl.divisionId)?.name ?? ''}`
                            : ''}{' '}
                          · @{tbl.p1Handle} ({tbl.p1Firsts} 1st) vs @{tbl.p2Handle} ({tbl.p2Firsts} 1st)
                        </Text>
                        {tbl.isRepeat ? <Text style={styles.rematchText}>Rematch · round {tbl.repeatRound}</Text> : null}
                      </View>
                    ))}
                    {previewByes.map((bye) => (
                      <View key={bye.userId} style={styles.previewTableRow}>
                        <Text style={[styles.previewTableText, { color: colors.muted }]}>Sitting out: @{bye.handle} (+1 pt)</Text>
                      </View>
                    ))}
                  </View>

                  {bundle.pairing.preview.scheduleRounds.length > 1 && bundle.pairing.preview.scheduleMatrix.length > 0 ? (
                    <View style={{ marginTop: 14 }}>
                      <Text style={styles.previewTitle}>Round-by-round schedule</Text>
                      <Text style={styles.mutedSmall}>
                        Simulated with the higher-rated player winning each game — a planning view, not a promise.
                      </Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                        <View>
                          <View style={styles.matrixRow}>
                            <Text style={[styles.matrixHead, { width: 28 }]}>#</Text>
                            <Text style={[styles.matrixHead, { width: 120 }]}>Player</Text>
                            {bundle.pairing.preview.scheduleRounds.map((rn) => (
                              <Text key={rn} style={[styles.matrixHead, { width: 92, textAlign: 'center' }]}>R{rn}</Text>
                            ))}
                          </View>
                          {bundle.pairing.preview.scheduleMatrix.map((row) => (
                            <View key={row.userId} style={styles.matrixRow}>
                              <Text style={[styles.matrixCell, { width: 28 }]}>{row.seed}</Text>
                              <Text numberOfLines={1} style={[styles.matrixCell, { width: 120, fontFamily: fonts.bold, color: colors.ink2 }]}>@{row.handle}</Text>
                              {row.cells.map((cell) => (
                                <Text
                                  key={cell.roundNumber}
                                  numberOfLines={1}
                                  style={[
                                    styles.matrixCell,
                                    { width: 92, textAlign: 'center' },
                                    cell.isRepeat && { color: colors.goldInk, fontFamily: fonts.bold },
                                    cell.isBye && { color: colors.muted, fontFamily: fonts.bold },
                                  ]}
                                >
                                  {cell.isBye
                                    ? 'Bye'
                                    : cell.opponentHandle
                                      ? `${cell.isFirst ? '1st ' : ''}${cell.opponentSeed}. @${cell.opponentHandle}`
                                      : '—'}
                                </Text>
                              ))}
                            </View>
                          ))}
                        </View>
                      </ScrollView>
                    </View>
                  ) : null}

                  {bundle.pairing.preview.hasBlocker ? (
                    <View style={styles.blockerBox}>
                      <Text style={styles.blockerText}>{bundle.pairing.preview.blockerMessage}</Text>
                      <Pressable onPress={() => setAllowRepeat(true)} hitSlop={6}>
                        <Text style={styles.blockerLink}>Allow repeat</Text>
                      </Pressable>
                    </View>
                  ) : null}

                  <View style={{ marginTop: 10 }}>
                    <Pressable onPress={() => setAdvancedOpen((v) => !v)} hitSlop={6}>
                      <Text style={styles.advancedToggle}>{advancedOpen ? 'Hide Advanced' : 'Advanced'}</Text>
                    </Pressable>
                    {advancedOpen ? (
                      <View style={{ gap: 12, marginTop: 10 }}>
                        {checkboxRow('Allow repeat pairings', allowRepeat, () => setAllowRepeat((v) => !v))}
                        {checkboxRow('Gibsonize final-round lock', gibsonize, () => setGibsonize((v) => !v))}
                        <View>
                          <Text style={styles.miniLabel}>Bye</Text>
                          <View style={styles.chipRowWrap}>
                            {chipPick('Lowest without bye', byePlacement === 'lowest_no_bye', () => setByePlacement('lowest_no_bye'))}
                            {chipPick('Highest without bye', byePlacement === 'top_down', () => setByePlacement('top_down'))}
                          </View>
                        </View>
                        <View>
                          <Text style={styles.miniLabel}>Method</Text>
                          <View style={styles.chipRowWrap}>
                            {chipPick('Schedule / intent default', methodOverride === '', () => setMethodOverride(''))}
                            {PAIRING_METHODS.map((m) =>
                              chipPick(m.replace(/_/g, ' '), methodOverride === m, () => setMethodOverride(m)),
                            )}
                          </View>
                        </View>
                        {methodOverride === 'factor' ? (
                          <View>
                            <Text style={styles.miniLabel}>Factor</Text>
                            <TextInput value={factorValue} onChangeText={(v) => setFactorValue(v.replace(/[^0-9]/g, ''))} keyboardType="number-pad" style={styles.numInput} accessibilityLabel="Factor" />
                          </View>
                        ) : null}
                        {methodOverride === 'initial_fontes' ? (
                          <View>
                            <Text style={styles.miniLabel}>Group size</Text>
                            <TextInput value={fontesSize} onChangeText={(v) => setFontesSize(v.replace(/[^0-9]/g, ''))} keyboardType="number-pad" style={styles.numInput} accessibilityLabel="Group size" />
                          </View>
                        ) : null}
                        {bundle.pairing.pendingTablesCount > 0 ? (
                          checkboxRow(
                            `Confirm early pairing (${bundle.pairing.pendingTablesCount} playing)`,
                            earlyPair,
                            () => setEarlyPair((v) => !v),
                          )
                        ) : null}
                      </View>
                    ) : null}
                  </View>

                  <Pressable
                    style={[styles.amberBtn, (busy || bundle.pairing.preview.hasBlocker) && styles.btnBusy]}
                    disabled={busy || bundle.pairing.preview.hasBlocker}
                    onPress={async () => {
                      const ok = await callDirector({
                        action: 'publish_round',
                        intent: selectedIntent,
                        allowRepeat,
                        earlyPair: earlyPair || bundle.pairing!.pendingTablesCount === 0,
                        advanced: {
                          byePlacement,
                          gibsonize,
                          ...(methodOverride ? { method: methodOverride } : {}),
                          ...(methodOverride === 'factor' ? { factor: Number(factorValue) || 2 } : {}),
                          ...(methodOverride === 'initial_fontes' ? { fontesSize: Number(fontesSize) || 6 } : {}),
                        },
                      });
                      if (ok) setChooserOpen(false);
                    }}
                  >
                    {busy ? <ActivityIndicator color="#181715" /> : <Text style={styles.amberBtnText}>Publish draw</Text>}
                  </Pressable>
                </View>
              </>
            ) : (
              <View style={{ gap: 14 }}>
                <Text style={styles.mutedBody}>
                  Tap two players to make a table, or tap one and choose Bye.
                  {pickedUserId ? (
                    <>
                      {' '}
                      <Text
                        style={styles.linkText}
                        onPress={() => setPickedUserId(null)}
                      >
                        Pairing @{entryById.get(pickedUserId)?.handle} — cancel
                      </Text>
                    </>
                  ) : null}
                </Text>
                <View style={{ gap: 16 }}>
                  <View>
                    <Text style={styles.manualHead}>Unplaced players ({unplacedEntries.length})</Text>
                    <View style={{ gap: 6, marginTop: 8 }}>
                      {unplacedEntries.map((e) => (
                        <View key={e.userId} style={styles.manualPlayerRow}>
                          <Pressable
                            style={{ flex: 1 }}
                            onPress={() => handleManualPick(e.userId)}
                            accessibilityState={pickedUserId === e.userId ? { selected: true } : {}}
                          >
                            <Text style={[styles.manualPlayerName, pickedUserId === e.userId && { color: colors.goldInk }]}>
                              @{e.handle} ({e.firsts} 1st)
                            </Text>
                          </Pressable>
                          <Pressable
                            style={styles.byeMiniBtn}
                            onPress={() => {
                              setManualByeUserIds((prev) => (prev.includes(e.userId) ? prev : [...prev, e.userId]));
                              setPickedUserId(null);
                            }}
                          >
                            <Text style={styles.byeMiniText}>Bye</Text>
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  </View>
                  <View>
                    <Text style={styles.manualHead}>Tables ({manualPairs.length})</Text>
                    <View style={{ gap: 6, marginTop: 8 }}>
                      {manualPairs.map((pair, idx) => {
                        const e1 = entryById.get(pair.p1UserId);
                        const e2 = entryById.get(pair.p2UserId);
                        return (
                          <View key={`${pair.p1UserId}_${pair.p2UserId}`} style={styles.manualTableRow}>
                            <Text style={styles.manualPlayerName}>T{idx + 1} · @{e1?.handle} vs @{e2?.handle}</Text>
                            <View style={{ flexDirection: 'row', gap: 10 }}>
                              <Pressable onPress={() =>
                                setManualPairs((prev) => prev.map((p, i) => (i === idx ? { p1UserId: p.p2UserId, p2UserId: p.p1UserId } : p)))
                              }>
                                <Text style={styles.manualActionText}>Swap seats</Text>
                              </Pressable>
                              <Pressable onPress={() => setManualPairs((prev) => prev.filter((_, i) => i !== idx))}>
                                <Text style={[styles.manualActionText, { color: colors.crimsonInk }]}>Remove</Text>
                              </Pressable>
                            </View>
                          </View>
                        );
                      })}
                      {manualByeUserIds.map((byeId) => (
                        <View key={byeId} style={styles.manualTableRow}>
                          <Text style={styles.manualPlayerName}>Bye · @{entryById.get(byeId)?.handle}</Text>
                          <Pressable onPress={() => setManualByeUserIds((prev) => prev.filter((id) => id !== byeId))}>
                            <Text style={[styles.manualActionText, { color: colors.crimsonInk }]}>Remove</Text>
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  </View>
                </View>
                <View style={styles.manualActions}>
                  <Pressable
                    style={[styles.amberBtnInline, (busy || unplacedEntries.length > 0) && styles.btnBusy]}
                    disabled={busy || unplacedEntries.length > 0}
                    onPress={async () => {
                      const ok = await callDirector({
                        action: 'publish_round',
                        intent: selectedIntent,
                        allowRepeat: true,
                        earlyPair: true,
                        manualPairs,
                        byeUserIds: manualByeUserIds,
                        byeUserId: manualByeUserIds[0] ?? null,
                      });
                      if (ok) { setManualMode(false); setChooserOpen(false); }
                    }}
                  >
                    <Text style={styles.amberBtnText}>Publish draw</Text>
                  </Pressable>
                  {unplacedEntries.length > 0 ? (
                    <Text style={styles.mutedSmall}>{unplacedEntries.length} player{unplacedEntries.length === 1 ? '' : 's'} still unplaced</Text>
                  ) : null}
                  <Pressable style={styles.backBtn} onPress={() => setManualMode(false)}>
                    <Text style={styles.backBtnText}>Back to chooser</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        </View>
      ) : null}

      <View>
        <Text style={styles.moreToolsLabel}>More tools</Text>
        <View style={styles.chipRowWrap}>
          {toolBtn('Event settings', false, () => navigation.navigate('TournamentSettings', { slug }))}
          {toolBtn('Scorecards', false, () => navigation.navigate('TournamentScorecards', { slug }))}
          {toolBtn(`Crew (${t.crew.length})`, activeTool === 'crew', () => toggleTool('crew'))}
          {toolBtn('Door list', activeTool === 'door', () => toggleTool('door'))}
          {toolBtn('Print cards', false, () => navigation.navigate('TournamentScorecards', { slug }))}
          {toolBtn('Announce', activeTool === 'announce', () => toggleTool('announce'))}
          {canPairOrManage && (t.status === 'live' || t.status === 'paused')
            ? toolBtn(t.status === 'paused' ? 'Resume event' : 'Pause event', false, () => void callDirector({ action: t.status === 'paused' ? 'resume' : 'pause' }))
            : null}
          {toolBtn('Audit log', activeTool === 'audit', () => toggleTool('audit'))}
          {canPairOrManage &&
          t.currentRound > 0 &&
          !currentRoundTables.some((tbl) => tbl.status === 'live' || (tbl.status === 'recorded' && !tbl.isBye))
            ? toolBtn('Re-pair round', false, () => void callDirector({ action: 'repair_round', reason: 'Re-pair requested before start' }), { danger: true })
            : null}
          {canPairOrManage && t.recurrence && t.recurrence !== 'none'
            ? toolBtn('Next occurrence', false, async () => {
                setBusy(true);
                try {
                  const data = await apiFetch<{ tournament?: { slug: string } }>(
                    `/api/tournaments/${encodeURIComponent(slug)}/director`,
                    { method: 'POST', body: JSON.stringify({ action: 'create_next_occurrence' }) },
                  );
                  if (data.tournament) navigation.replace('TournamentDetail', { slug: data.tournament.slug });
                } catch (e: any) {
                  setError(e?.message || 'Could not create next occurrence.');
                } finally { setBusy(false); }
              }, { disabled: busy })
            : null}
        </View>
      </View>

      {activeTool === 'crew' ? (
        <View style={styles.panel}>
          <View style={styles.goldHeadRow}>
            <Text style={styles.goldHeadTitle}>Crew sheet</Text>
            <Pressable style={styles.goldHeadClose} onPress={() => setActiveTool(null)}>
              <Text style={styles.goldHeadCloseText}>Close</Text>
            </Pressable>
          </View>
          <View style={{ padding: 16, gap: 14 }}>
            <View style={{ gap: 8 }}>
              {CREW_ROLE_CARDS.map((card) => (
                <View key={card.role} style={styles.roleCard}>
                  <Text style={styles.roleCardTitle}>{card.title}</Text>
                  <Text style={styles.roleCardSub}>{card.summary}</Text>
                </View>
              ))}
            </View>
            <View style={styles.crewList}>
              {t.crew.map((member) => (
                <View key={member.userId} style={styles.crewRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.crewName}>{member.name} <Text style={{ color: colors.muted }}>@{member.handle}</Text></Text>
                  </View>
                  <View style={styles.rolePill}><Text style={styles.rolePillText}>{member.role}</Text></View>
                  {myRole === 'host' && member.userId !== t.hostUserId ? (
                    <Pressable disabled={busy} onPress={() => void callDirector({ action: 'remove_crew', targetUserId: member.userId })}>
                      <Text style={[styles.removeCrewText, busy && styles.btnBusy]}>Remove</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
            {canPairOrManage ? (
              <View style={styles.inlineForm}>
                <HandleAutocomplete value={crewHandle} onChange={setCrewHandle} placeholder="@handle" disabled={busy} />
                <View style={styles.chipRowWrap}>
                  {(['director', 'steward', 'scorekeeper'] as CrewRole[]).map((r) =>
                    chipPick(r, crewRole === r, () => setCrewRole(r)),
                  )}
                </View>
                <Pressable
                  style={[styles.amberBtnSm, busy && styles.btnBusy]}
                  disabled={busy}
                  onPress={async () => {
                    const ok = await callDirector({ action: 'add_crew', handle: crewHandle, role: crewRole });
                    if (ok) setCrewHandle('');
                  }}
                >
                  <Text style={styles.amberBtnSmText}>Add crew</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      {activeTool === 'door' ? (
        <View style={styles.panel}>
          <View style={styles.goldHeadRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.goldHeadTitle}>Door list</Text>
              <Text style={styles.goldHeadSub}>
                {room.entries.filter((e) => e.status === 'checked_in' || e.status === 'active').length} here ·{' '}
                {room.entries.filter((e) => e.status !== 'withdrawn' && e.status !== 'removed').length} total
              </Text>
            </View>
            {canPairOrManage && t.currentRound === 0 ? (
              <Pressable style={styles.goldHeadClose} disabled={busy} onPress={() => void callDirector({ action: 'door_close' })}>
                <Text style={[styles.goldHeadCloseText, busy && styles.btnBusy]}>Close door (mark no-shows)</Text>
              </Pressable>
            ) : null}
          </View>
          <View style={{ padding: 16, gap: 14 }}>
            <TextInput
              value={doorSearch}
              onChangeText={setDoorSearch}
              placeholder="Search player on door list..."
              placeholderTextColor={colors.muted2}
              style={styles.doorSearchInput}
            />
            <View style={styles.crewList}>
              {room.entries
                .filter((e) => e.status !== 'withdrawn' && e.status !== 'removed')
                .filter(
                  (e) =>
                    !doorSearch.trim() ||
                    e.handleLower.includes(doorSearch.trim().toLowerCase()) ||
                    e.name.toLowerCase().includes(doorSearch.trim().toLowerCase()) ||
                    e.handle.toLowerCase().includes(doorSearch.trim().toLowerCase()),
                )
                .map((entry) => {
                  const isHere = entry.status === 'checked_in' || entry.status === 'active';
                  return (
                    <View key={entry.userId} style={styles.doorRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.doorHandle}>
                          @{entry.handle}
                          {entry.status === 'no_show' ? <Text style={{ color: colors.crimsonInk }}>  No-show</Text> : null}
                        </Text>
                      </View>
                      {canPairOrManage && removeConfirmUserId === entry.userId ? (
                        <View style={styles.inlineForm}>
                          <TextInput
                            value={removeReason}
                            onChangeText={setRemoveReason}
                            placeholder="Reason (optional, audit-logged)"
                            placeholderTextColor={colors.muted2}
                            style={[styles.inlineInput, { width: 190 }]}
                          />
                          <Pressable
                            style={[styles.confirmRemoveBtn, busy && styles.btnBusy]}
                            disabled={busy}
                            onPress={async () => {
                              const ok = await callDirector({
                                action: 'remove_entry',
                                targetUserId: entry.userId,
                                reason: removeReason.trim() || undefined,
                              });
                              if (ok) { setRemoveConfirmUserId(null); setRemoveReason(''); }
                            }}
                          >
                            <Text style={styles.confirmRemoveText}>Confirm remove</Text>
                          </Pressable>
                          <Pressable onPress={() => { setRemoveConfirmUserId(null); setRemoveReason(''); }} hitSlop={6}>
                            <Text style={styles.cancelText}>Cancel</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                          <Pressable
                            style={[styles.doorHereBtn, isHere && styles.doorHereBtnOn, busy && styles.btnBusy]}
                            disabled={busy}
                            onPress={() => void callDirector({ action: 'door_toggle_here', targetUserId: entry.userId })}
                          >
                            <Text style={[styles.doorHereText, isHere && { color: colors.emeraldInk }]}>{isHere ? 'Here' : 'Not here'}</Text>
                          </Pressable>
                          {canPairOrManage && entry.userId !== t.hostUserId && entry.status !== 'no_show' ? (
                            <Pressable
                              style={[styles.doorMiniBtn, busy && styles.btnBusy]}
                              disabled={busy}
                              onPress={() => void callDirector({ action: 'door_no_show', targetUserId: entry.userId })}
                            >
                              <Text style={styles.doorMiniText}>No-show</Text>
                            </Pressable>
                          ) : null}
                          {canPairOrManage && entry.userId !== t.hostUserId ? (
                            <Pressable onPress={() => { setRemoveConfirmUserId(entry.userId); setRemoveReason(''); }} hitSlop={6}>
                              <Text style={styles.removeCrewText}>Remove</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      )}
                    </View>
                  );
                })}
            </View>
            {canPairOrManage ? (
              <View style={styles.inlineForm}>
                <HandleAutocomplete value={walkInInput} onChange={setWalkInInput} placeholder="Walk-in @handle or guest name" disabled={busy} />
                <Pressable
                  style={[styles.amberBtnSm, busy && styles.btnBusy]}
                  disabled={busy}
                  onPress={async () => {
                    const val = walkInInput.trim();
                    if (!val) return;
                    const ok = await callDirector(
                      val.startsWith('@')
                        ? { action: 'door_walk_in', handle: val }
                        : { action: 'door_walk_in', guestName: val },
                    );
                    if (ok) setWalkInInput('');
                  }}
                >
                  <Text style={styles.amberBtnSmText}>Add walk-in</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      {activeTool === 'announce' ? (
        <View style={styles.panel}>
          <View style={styles.goldHeadRow}>
            <Text style={styles.goldHeadTitle}>Post to the room feed</Text>
            <Pressable style={styles.goldHeadClose} onPress={() => setActiveTool(null)}>
              <Text style={styles.goldHeadCloseText}>Close</Text>
            </Pressable>
          </View>
          <View style={styles.inlineFormPad}>
            <TextInput
              value={announceText}
              onChangeText={setAnnounceText}
              placeholder="Round 3 starts in 5 minutes..."
              placeholderTextColor={colors.muted2}
              style={[styles.inlineInput, { flex: 1 }]}
            />
            <Pressable
              style={[styles.amberBtnSm, busy && styles.btnBusy]}
              disabled={busy}
              onPress={async () => {
                const ok = await callDirector({ action: 'announce', message: announceText });
                if (ok) { setAnnounceText(''); setActiveTool(null); }
              }}
            >
              <Text style={styles.amberBtnSmText}>Post</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {activeTool === 'audit' && bundle ? (
        <View style={styles.panel}>
          <View style={styles.goldHeadRow}>
            <Text style={styles.goldHeadTitle}>Audit ledger ({bundle.audit.length})</Text>
            <Pressable style={styles.goldHeadClose} onPress={() => setActiveTool(null)}>
              <Text style={styles.goldHeadCloseText}>Close</Text>
            </Pressable>
          </View>
          {bundle.audit.length === 0 ? (
            <Text style={styles.mutedPad}>No audit entries yet.</Text>
          ) : (
            bundle.audit.slice(0, 30).map((entry) => (
              <View key={entry.id} style={styles.auditRow}>
                <Text style={styles.auditText}>
                  <Text style={{ fontFamily: fonts.bold }}>@{entry.actorHandle}</Text> ({entry.role}) · {entry.action}
                  {entry.reason ? ` · "${entry.reason}"` : ''}
                </Text>
                <Text style={styles.auditTime}>{formatRelativeAge(entry.createdAt, now)}</Text>
              </View>
            ))
          )}
        </View>
      ) : null}
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { gap: 16 },
    btnBusy: { opacity: 0.5 },
    errorBox: {
      flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, borderWidth: 1,
      borderColor: 'rgba(224,62,82,0.3)', backgroundColor: 'rgba(224,62,82,0.1)', paddingHorizontal: 12, paddingVertical: 10,
    },
    errorText: { color: colors.crimsonInk, fontSize: 12.5, fontFamily: fonts.bold, flex: 1 },
    errorDismiss: { color: colors.muted, fontSize: 13, fontFamily: fonts.bold, paddingHorizontal: 4 },
    panel: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, overflow: 'hidden' },
    panelPad: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 16 },
    panelHeroHead: {
      flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12,
      borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.rail,
    },
    panelHeadTitle: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
    attentionDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.gold },
    attentionCount: { borderRadius: 999, backgroundColor: 'rgba(245,184,0,0.2)', paddingHorizontal: 8, paddingVertical: 2 },
    attentionCountText: { color: colors.goldInk, fontSize: 11.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    attentionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
    attentionTitle: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    attentionSub: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2 },
    attentionBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    outlineBtn: { minHeight: 38, paddingHorizontal: 12, borderRadius: 6, borderWidth: 1, borderColor: colors.goldInk, alignItems: 'center', justifyContent: 'center' },
    outlineBtnText: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold },
    finishArmedBtn: { borderColor: colors.crimsonInk, backgroundColor: 'rgba(224,62,82,0.1)' },
    rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
    sectionHead: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold },
    amberBtnSm: {
      minHeight: 40, paddingHorizontal: 16, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 3, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center',
    },
    amberBtnSmText: { color: '#201806', fontSize: 12.5, fontFamily: fonts.extraBold },
    checklistRow: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 8,
    },
    checklistLabel: { color: colors.ink2, fontSize: 12.5, fontFamily: fonts.regular, flex: 1 },
    checklistState: { fontSize: 12.5, fontFamily: fonts.bold },
    divHeadRow: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.rail,
    },
    divHeadName: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.bold },
    divHeadCount: { color: colors.muted2, fontSize: 11.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
    mutedPad: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, paddingHorizontal: 16, paddingVertical: 12 },
    mutedSmall: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 2, lineHeight: 16 },
    mutedBody: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18 },
    entrantLine: { color: colors.ink2, fontSize: 14, fontFamily: fonts.regular, paddingHorizontal: 16, paddingVertical: 3 },
    runSheetHead: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.rail,
    },
    rolePill: { borderRadius: 999, backgroundColor: colors.wash, paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1, borderColor: colors.line },
    rolePillText: { color: colors.ink3, fontSize: 11, fontFamily: fonts.bold, textTransform: 'capitalize' },
    runRow: {
      flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line,
    },
    runRowLast: { paddingHorizontal: 16, paddingVertical: 12 },
    runRowCurrent: { backgroundColor: 'rgba(245,184,0,0.07)' },
    runRowText: { color: colors.ink2, fontSize: 13, fontFamily: fonts.regular },
    runRowStrong: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    runRowMuted: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium },
    progressTrack: { marginTop: 6, height: 5, width: 176, maxWidth: '100%', borderRadius: 3, backgroundColor: colors.wash, overflow: 'hidden' },
    progressFill: { height: '100%', borderRadius: 3, backgroundColor: colors.gold },
    inlineForm: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 },
    inlineFormPad: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 16 },
    inlineInput: {
      minHeight: 40, minWidth: 160, borderRadius: 8, borderWidth: 1, borderColor: colors.lineStrong,
      backgroundColor: colors.rail, paddingHorizontal: 12, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
    },
    handleInput: {
      minHeight: 42, width: '100%', borderRadius: 10, borderWidth: 1, borderColor: colors.lineStrong,
      backgroundColor: colors.rail, paddingHorizontal: 12, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
    },
    suggestBox: {
      position: 'absolute', left: 0, right: 0, top: 48, zIndex: 40,
      borderRadius: 10, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, overflow: 'hidden',
    },
    suggestRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
    suggestHandle: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    suggestName: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, flex: 1 },
    closeToolBtn: { minHeight: 36, paddingHorizontal: 12, borderRadius: 6, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    closeToolText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
    intentCard: { borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, padding: 14 },
    intentCardActive: { borderColor: colors.gold, backgroundColor: colors.surface3 },
    intentTitle: { color: colors.ink, fontSize: 13.5, fontFamily: fonts.bold },
    intentSub: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, marginTop: 4, lineHeight: 16 },
    intentLine: { color: colors.ink3, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 4 },
    recommendedPill: {
      color: colors.goldInk, fontSize: 10.5, fontFamily: fonts.bold,
      backgroundColor: 'rgba(245,184,0,0.15)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden',
    },
    previewBox: { marginTop: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, padding: 16 },
    previewTitle: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold, flex: 1 },
    outlineBtnSm: { minHeight: 32, paddingHorizontal: 10, borderRadius: 6, borderWidth: 1, borderColor: colors.goldInk, alignItems: 'center', justifyContent: 'center' },
    outlineBtnSmText: { color: colors.goldInk, fontSize: 12, fontFamily: fonts.bold },
    previewTableRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderRadius: 8, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 8 },
    previewTableText: { color: colors.ink2, fontSize: 12.5, fontFamily: fonts.regular, flex: 1 },
    rematchText: { color: colors.goldInk, fontSize: 12.5, fontFamily: fonts.bold },
    matrixRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: 6 },
    matrixHead: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.bold, textTransform: 'uppercase', letterSpacing: 0.8, paddingHorizontal: 6 },
    matrixCell: { color: colors.ink2, fontSize: 12, fontFamily: fonts.regular, paddingHorizontal: 6 },
    blockerBox: {
      marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      borderRadius: 10, borderWidth: 1, borderColor: colors.gold, backgroundColor: 'rgba(245,184,0,0.1)', padding: 12,
    },
    blockerText: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.regular, flex: 1 },
    blockerLink: { color: colors.goldInk, fontSize: 12.5, fontFamily: fonts.bold, textDecorationLine: 'underline' },
    advancedToggle: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
    miniLabel: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold, marginBottom: 6 },
    chipRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    optChip: { minHeight: 34, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    optChipActive: { borderColor: colors.gold, backgroundColor: colors.surface3 },
    optChipText: { fontSize: 12, fontFamily: fonts.bold },
    optChipTextActive: { color: colors.ink },
    optChipTextMuted: { color: colors.muted },
    numInput: { minHeight: 36, width: 90, borderRadius: 8, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, paddingHorizontal: 10, color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    checkboxRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
    checkbox: { width: 20, height: 20, borderRadius: 5, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center' },
    checkboxOn: { backgroundColor: colors.gold, borderColor: colors.gold },
    checkboxTick: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold, lineHeight: 14 },
    checkboxLabel: { color: colors.ink, fontSize: 13, fontFamily: fonts.medium },
    amberBtn: {
      marginTop: 16, minHeight: 44, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 3, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20,
    },
    amberBtnInline: {
      minHeight: 44, paddingHorizontal: 20, borderRadius: 10, backgroundColor: colors.gold,
      borderBottomWidth: 3, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center',
    },
    amberBtnText: { color: '#201806', fontSize: 13, fontFamily: fonts.extraBold },
    manualHead: { color: colors.ink2, fontSize: 12.5, fontFamily: fonts.bold },
    manualPlayerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 8 },
    manualPlayerName: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
    byeMiniBtn: { borderRadius: 6, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 8, paddingVertical: 4 },
    byeMiniText: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },
    manualTableRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 8 },
    manualActionText: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },
    manualActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    backBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center' },
    backBtnText: { color: colors.ink2, fontSize: 13, fontFamily: fonts.bold },
    linkText: { color: colors.goldInk, fontSize: 12.5, fontFamily: fonts.bold, textDecorationLine: 'underline' },
    moreToolsLabel: { color: colors.muted2, fontSize: 12, fontFamily: fonts.bold, marginBottom: 8 },
    toolBtn: { minHeight: 38, paddingHorizontal: 14, borderRadius: 6, borderWidth: 1, borderColor: colors.goldInk, alignItems: 'center', justifyContent: 'center' },
    toolBtnActive: { backgroundColor: colors.gold, borderColor: 'transparent' },
    toolBtnDanger: { borderColor: colors.crimsonInk },
    toolBtnText: { color: colors.goldInk, fontSize: 12.5, fontFamily: fonts.bold },
    toolBtnTextActive: { color: '#201806' },
    toolBtnDangerText: { color: colors.crimsonInk },
    goldHeadRow: {
      flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#e9c46a',
    },
    goldHeadTitle: { color: '#2a1e05', fontSize: 15, fontFamily: fonts.bold },
    goldHeadSub: { color: '#5c470e', fontSize: 12, fontFamily: fonts.medium, marginTop: 2 },
    goldHeadClose: { minHeight: 34, paddingHorizontal: 12, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(42,30,5,0.3)', backgroundColor: 'rgba(255,255,255,0.4)', alignItems: 'center', justifyContent: 'center' },
    goldHeadCloseText: { color: '#2a1e05', fontSize: 12, fontFamily: fonts.bold },
    roleCard: { borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, padding: 12 },
    roleCardTitle: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
    roleCardSub: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, marginTop: 2, lineHeight: 16 },
    crewList: { borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, overflow: 'hidden' },
    crewRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
    crewName: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
    removeCrewText: { color: colors.crimsonInk, fontSize: 11.5, fontFamily: fonts.bold },
    doorSearchInput: { minHeight: 40, width: '100%', borderRadius: 8, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail, paddingHorizontal: 12, color: colors.ink, fontSize: 12.5, fontFamily: fonts.regular },
    doorRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
    doorHandle: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
    doorHereBtn: { minHeight: 34, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    doorHereBtnOn: { borderColor: colors.emeraldInk, backgroundColor: 'rgba(34,153,104,0.15)' },
    doorHereText: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.bold },
    doorMiniBtn: { minHeight: 34, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    doorMiniText: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.bold },
    confirmRemoveBtn: { minHeight: 34, paddingHorizontal: 12, borderRadius: 8, backgroundColor: colors.crimsonInk, alignItems: 'center', justifyContent: 'center' },
    confirmRemoveText: { color: '#fff', fontSize: 11.5, fontFamily: fonts.bold },
    cancelText: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.bold },
    auditRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
    auditText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.regular, flex: 1, lineHeight: 17 },
    auditTime: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
  });
}
