import React, { useCallback, useEffect, useState, useMemo } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Linking,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/navigation/RootNavigator';
import { apiFetch, setToken, getCachedApi } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { colors, fonts } from '@/theme/tokens';
import { CheckIcon } from '@/components/UiIcons';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { AppHeader } from '@/components/AppHeader';
import {
  BOARD_THEMES, TILE_STYLE_META, DEFAULT_PREFERENCES, mergePreferences, normalizeSpotifyUri,
  type BoardTheme, type KoalaPreferences, type SoundVolume, type TileStyle,
} from '@/lib/preferences';
import { playSound, type SoundKind } from '@/lib/sounds';
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
  syncPushRegistration,
  sendTestNotification,
  setLiveActivitiesPreference,
  clearLiveGameActivity,
  isStoreClient,
} from '@/lib/pushNotifications';
import { checkForAppUpdate } from '@/lib/updates';
import { useKoalaAppearance } from '@/theme/ThemeContext';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;
type SettingsTab = 'all' | 'appearance' | 'gameplay' | 'board' | 'spectator' | 'audio' | 'notifications' | 'account';

const TABS: Array<{ id: SettingsTab; label: string }> = [
  { id: 'all', label: 'All settings' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'gameplay', label: 'Gameplay' },
  { id: 'board', label: 'Board & Tiles' },
  { id: 'spectator', label: 'Spectator & Privacy' },
  { id: 'audio', label: 'Audio' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'account', label: 'Account & Data' },
];

const MUSIC_PRESETS = [
  { label: 'Lofi Beats (Spotify)', uri: 'spotify:playlist:37i9dQZF1DWWQRwui0ExPn' },
  { label: 'New Lofi (Spotify)', uri: 'spotify:playlist:37i9dQZF1DX3SNr5BeQZSd' },
  { label: 'Lofi Girl, beats to relax/study to', uri: 'spotify:playlist:0vvXsWCC9xrXsKd4FyS8kM' },
];

function ToggleSwitch({
  checked, onChange, label, description, disabled,
}: {
  checked: boolean; onChange: (next: boolean) => void; label: string; description: string; disabled?: boolean;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <Pressable
      style={[styles.toggleCard, disabled && styles.opacity40]}
      onPress={() => onChange(!checked)}
      accessibilityRole="switch"
      accessibilityState={{ checked, disabled: !!disabled }}
      disabled={disabled}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.toggleLabel}>{label}</Text>
        <Text style={styles.toggleDesc}>{description}</Text>
      </View>
      <View style={[styles.switchTrack, checked ? styles.switchTrackOn : styles.switchTrackOff]}>
        <View style={[styles.switchKnob, { left: checked ? 24 : 2 }]} />
      </View>
    </Pressable>
  );
}

function Segmented({
  label, value, options, columns = 2, onChange,
}: {
  label: string; value: string; options: Array<{ value: string; label: string }>; columns?: number;
  onChange: (v: string) => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const rows: Array<Array<{ value: string; label: string }>> = [];
  for (let i = 0; i < options.length; i += columns) rows.push(options.slice(i, i + columns));
  return (
    <View>
      <Text style={styles.fieldLabelBold}>{label}</Text>
      <View style={styles.segBox}>
        {rows.map((row, ri) => (
          <View key={ri} style={styles.segRowLine}>
            {row.map((o, i) => {
              const active = value === o.value;
              return (
                <Pressable
                  key={o.value}
                  onPress={() => onChange(o.value)}
                  style={[styles.segCell, active && styles.segCellOn, i < row.length - 1 && { marginRight: 2 }]}
                  accessibilityState={active ? { selected: true } : {}}
                >
                  <Text style={[styles.segText, active ? styles.segTextOn : styles.segTextMuted]}>{o.label}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

function SectionCard({ title, sub, children, headerRight }: { title: string; sub?: string; children: React.ReactNode; headerRight?: React.ReactNode }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeadRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {sub ? <Text style={styles.sectionSub}>{sub}</Text> : null}
        </View>
        {headerRight}
      </View>
      {children}
    </View>
  );
}

function PasswordField({
  value, onChange, placeholder, autoComplete,
}: { value: string; onChange: (v: string) => void; placeholder: string; autoComplete?: string }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [visible, setVisible] = useState(false);
  return (
    <View style={styles.passwordWrap}>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={autoComplete as any}
        style={styles.passwordInput}
      />
      <Pressable style={styles.passwordToggle} onPress={() => setVisible((v) => !v)} hitSlop={8}>
        <Text style={styles.passwordToggleText}>{visible ? 'Hide' : 'Show'}</Text>
      </Pressable>
    </View>
  );
}

export function SettingsScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { setAppearance } = useKoalaAppearance();
  const { user, signOut } = useAuth();
  const bootMe = useMemo(() => getCachedApi<any>('/api/auth/me?lite=1&players=0'), []);
  const [prefs, setPrefs] = useState<KoalaPreferences>(() =>
    bootMe?.user?.preferences ? mergePreferences(bootMe.user.preferences) : { ...DEFAULT_PREFERENCES });
  const [prefsLoaded, setPrefsLoaded] = useState(() => Boolean(bootMe?.user));
  const [email, setEmail] = useState<string | undefined>(() => bootMe?.user?.email ?? user?.email);
  const [activeTab, setActiveTab] = useState<SettingsTab>('all');
  const [saveFeedback, setSaveFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [permission, setPermission] = useState<'granted' | 'denied' | 'undetermined'>('undetermined');
  const [pushBusy, setPushBusy] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwStatus, setPwStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  const [customUri, setCustomUri] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await apiFetch<any>('/api/auth/me?lite=1&players=0');
        if (!active) return;
        if (data.user?.preferences) setPrefs(mergePreferences(data.user.preferences));
        if (data.user?.email) setEmail(data.user.email);
      } catch { /* keep defaults */ }
      if (active) setPrefsLoaded(true);
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (prefs.musicEnabled) {
      const url = prefs.musicPlaylistUri.startsWith('spotify:')
        ? `https://open.spotify.com/${prefs.musicPlaylistUri.replace('spotify:', '').replace(':', '/')}`
        : prefs.musicPlaylistUri;
      setCustomUri(url);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.musicPlaylistUri]);

  const applyPatch = useCallback(async (patch: Partial<KoalaPreferences>) => {
    const next = mergePreferences(prefs, patch);
    setPrefs(next);
    try {
      const data = await apiFetch<any>('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ preferences: next }),
      });
      if (data.user?.preferences) setPrefs(mergePreferences(data.user.preferences));
      setSaveFeedback({ ok: true, text: user ? 'Saved and synced to your account.' : 'Saved on this device.' });
    } catch {
      setSaveFeedback({ ok: false, text: 'Saved on this device, sync failed. It will retry next change.' });
    }
  }, [prefs, user]);

  async function handleResetDefaults() {
    setPrefs({ ...DEFAULT_PREFERENCES });
    try {
      await apiFetch('/api/auth/me', { method: 'PATCH', body: JSON.stringify({ preferences: { ...DEFAULT_PREFERENCES } }) });
      setSaveFeedback({ ok: true, text: user ? 'Preferences reset to defaults and synced.' : 'Preferences reset to defaults.' });
    } catch {
      setSaveFeedback({ ok: false, text: 'Preferences reset on this device, sync failed.' });
    }
  }

  async function handleClearLocalNotes() {
    let cleared = 0;
    try {
      const raw = await SecureStore.getItemAsync('koala-notes-index');
      const ids: string[] = raw ? (JSON.parse(raw) as string[]) : [];
      for (const id of ids) {
        await SecureStore.deleteItemAsync(`koala-notes-${id}`).catch(() => null);
        cleared += 1;
      }
      await SecureStore.deleteItemAsync('koala-notes-index').catch(() => null);
    } catch { /* ignore */ }
    setSaveFeedback({
      ok: true,
      text: cleared > 0 ? `Cleared ${cleared} saved scratchpad note${cleared === 1 ? '' : 's'}.` : 'No scratchpad notes stored.',
    });
  }

  function resetToLogin() {
    const root = (navigation as any).getParent?.()?.getParent?.();
    if (root?.reset) root.reset({ index: 0, routes: [{ name: 'Login' }] });
  }

  async function handleChangePassword() {
    if (newPassword !== confirmPassword) { setPwStatus({ ok: false, text: 'New passwords do not match.' }); return; }
    setPwBusy(true); setPwStatus(null);
    try {
      const data = await apiFetch<{ token?: string }>('/api/auth/security', {
        method: 'POST',
        body: JSON.stringify({ action: 'change_password', currentPassword, newPassword, confirmPassword }),
      });
      // Server rotates the session token on password change; keep this device signed in like web.
      if (data.token) await setToken(data.token);
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      setPwStatus({ ok: true, text: 'Password updated. Other devices have been signed out.' });
    } catch (e: any) {
      setPwStatus({ ok: false, text: e?.message || 'Could not update password.' });
    } finally { setPwBusy(false); }
  }

  async function handleSendResetEmail() {
    setPwBusy(true); setPwStatus(null);
    try {
      await apiFetch('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ useSignedIn: true }) });
      setPwStatus({ ok: true, text: email ? `Sent a reset link to ${email}.` : 'A password reset link has been sent to your email.' });
    } catch (e: any) {
      setPwStatus({ ok: false, text: e?.message || 'Could not send a reset email right now.' });
    } finally { setPwBusy(false); }
  }

  function handleSignOutEverywhere() {
    Alert.alert('Sign out everywhere?', 'All devices will be signed out, including this one.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out everywhere',
        style: 'destructive',
        onPress: async () => {
          setPwBusy(true);
          try {
            await apiFetch('/api/auth/security', { method: 'POST', body: JSON.stringify({ action: 'revoke_all_sessions' }) });
          } catch { /* sign out locally regardless */ }
          await signOut();
          setPwBusy(false);
          resetToLogin();
        },
      },
    ]);
  }

  useEffect(() => {
    void getNotificationPermissionStatus().then(setPermission).catch(() => {});
  }, []);

  useEffect(() => {
    setLiveActivitiesPreference(prefs.liveActivitiesEnabled);
  }, [prefs.liveActivitiesEnabled]);

  useEffect(() => {
    if (user && permission === 'granted') void syncPushRegistration();
  }, [user?.id, permission]);

  async function handlePushToggle(next: boolean) {
    if (!next) {
      setPushFeedback('Push notifications are paused. You can turn them back on any time.');
      await applyPatch({ pushEnabled: false });
      return;
    }
    if (isStoreClient()) {
      setPushFeedback('Push alerts need the installed Koala app build (not Expo Go).');
      return;
    }
    setPushBusy(true);
    setPushFeedback(null);
    try {
      let status = await getNotificationPermissionStatus();
      if (status !== 'granted') {
        const granted = await requestNotificationPermission();
        status = await getNotificationPermissionStatus();
        if (!granted && status !== 'granted') {
          setPermission(status);
          setPushFeedback(status === 'denied'
            ? 'Notifications are blocked for Koala in system settings.'
            : 'Allow notifications to receive turn alerts and score updates.');
          return;
        }
      }
      setPermission(status);
      await applyPatch({ pushEnabled: true });
      await syncPushRegistration();
      setPushFeedback('Push notifications are on for this device.');
    } finally {
      setPushBusy(false);
    }
  }

  async function handleLiveActivitiesToggle(next: boolean) {
    await applyPatch({ liveActivitiesEnabled: next });
    setLiveActivitiesPreference(next);
    if (next) {
      await syncPushRegistration();
      setPushFeedback('Lock-screen scoreboard is on. Open a live game or Watch table to start it.');
    } else {
      await clearLiveGameActivity();
      setPushFeedback('Lock-screen scoreboard is off.');
    }
  }

  async function handleSendTestPush() {
    setPushBusy(true);
    try {
      const ok = await sendTestNotification();
      setPushFeedback(ok ? 'Test notification queued for your devices.' : 'Could not queue a test notification.');
    } finally {
      setPushBusy(false);
    }
  }

  const showSection = (id: Exclude<SettingsTab, 'all'>) => activeTab === 'all' || activeTab === id;
  const theme = BOARD_THEMES[prefs.boardTheme];

  const pwChecks = [
    { ok: newPassword.length >= 8, label: 'At least 8 characters' },
    { ok: /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword), label: 'Includes a letter and a number' },
    { ok: newPassword.length > 0 && newPassword === confirmPassword, label: 'Matches confirmation' },
  ];

  const previewCells: Array<{ b?: string; l?: string; p?: number; last?: boolean }> = [
    { b: 'TL' }, {}, { b: 'TW' }, {}, { b: 'DL' },
    {}, { b: 'DW' }, { l: 'K', p: 5, last: true }, { l: 'O', p: 1, last: true }, { l: 'A', p: 1, last: true },
    { b: 'DL' }, { l: 'L', p: 1 }, { l: 'A', p: 1 }, {}, { b: 'DL' },
    {}, { b: 'TL' }, {}, { b: 'DW' }, {},
    {}, {}, { b: 'DL' }, {}, { b: 'TL' },
  ];

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <AppHeader navigation={navigation} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.column}>

            <View style={styles.pageHeader}>
              <Text style={styles.pageTitle}>Settings</Text>
              <Text style={styles.pageSub}>
                {!prefsLoaded
                  ? 'Loading preferences...'
                  : user
                    ? `Signed in as @${user.handle}, changes sync across devices.`
                    : 'Saving on this device. Sign in to sync across devices.'}
              </Text>
              <Pressable
                style={styles.backToLobby}
                onPress={() => (navigation as any).getParent?.()?.navigate('Play')}
                hitSlop={8}
              >
                <Text style={styles.backToLobbyText}>Back to lobby</Text>
              </Pressable>
            </View>

            {saveFeedback ? (
              <View style={[styles.feedbackBar, saveFeedback.ok ? styles.feedbackOk : styles.feedbackErr]}>
                <Text style={[styles.feedbackText, saveFeedback.ok ? styles.feedbackTextOk : styles.feedbackTextErr]}>{saveFeedback.text}</Text>
                <Pressable onPress={() => setSaveFeedback(null)} hitSlop={8}>
                  <Text style={styles.feedbackDismiss}>Dismiss</Text>
                </Pressable>
              </View>
            ) : null}

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabsRow}>
              {TABS.map((tab) => (
                <Pressable
                  key={tab.id}
                  onPress={() => setActiveTab(tab.id)}
                  style={[styles.tabBtn, activeTab === tab.id && styles.tabBtnActive]}
                  accessibilityState={activeTab === tab.id ? { selected: true } : {}}
                >
                  <Text style={[styles.tabText, activeTab === tab.id ? styles.tabTextActive : styles.tabTextMuted]}>{tab.label}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <View style={styles.sectionsStack}>

              {showSection('appearance') ? (
                <SectionCard
                  title="Appearance"
                >
                  <View style={styles.appearanceGrid}>
                    {([
                      { id: 'dark' as const, label: 'Dark', desc: 'Warm clubroom. The default.' },
                      { id: 'light' as const, label: 'Light', desc: 'Warm paper. Easier in daylight.' },
                      { id: 'system' as const, label: 'System', desc: 'Match your device setting.' },
                    ]).map((option) => {
                      const selected = prefsLoaded && prefs.appearance === option.id;
                      return (
                        <Pressable
                          key={option.id}
                          onPress={() => { setAppearance(option.id); void applyPatch({ appearance: option.id }); }}
                          style={[styles.appearanceCard, selected && styles.appearanceCardSelected]}
                          accessibilityState={selected ? { selected: true } : {}}
                        >
                          <View style={styles.appearancePreview}>
                            {option.id === 'system' ? (
                              <>
                                <View style={[styles.appearanceHalf, { backgroundColor: '#211F1C' }]}>
                                  <View style={[styles.apBar, { backgroundColor: 'rgba(255,255,255,0.25)' }]} />
                                  <View style={[styles.apBar2, { backgroundColor: 'rgba(255,255,255,0.12)' }]} />
                                  <View style={[styles.apTile, { backgroundColor: '#F5B800' }]} />
                                </View>
                                <View style={[styles.appearanceHalf, { backgroundColor: '#F3F0E9' }]}>
                                  <View style={[styles.apBar, { backgroundColor: 'rgba(0,0,0,0.2)' }]} />
                                  <View style={[styles.apBar2, { backgroundColor: 'rgba(0,0,0,0.1)' }]} />
                                  <View style={[styles.apTile, { backgroundColor: '#E3C29C' }]} />
                                </View>
                              </>
                            ) : (
                              <View style={[styles.appearanceHalf, { backgroundColor: option.id === 'dark' ? '#211F1C' : '#F3F0E9', flex: 1 }]}>
                                <View style={[styles.apBar, { backgroundColor: option.id === 'dark' ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.2)' }]} />
                                <View style={[styles.apBar2, { backgroundColor: option.id === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)' }]} />
                                <View style={[styles.apTile, { backgroundColor: option.id === 'dark' ? '#F5B800' : '#E3C29C' }]} />
                              </View>
                            )}
                          </View>
                          <View style={styles.appearanceLabelRow}>
                            <Text style={styles.appearanceLabel}>{option.label}</Text>
                            {selected ? <Text style={styles.appearanceSelected}>Selected</Text> : null}
                          </View>
                          <Text style={styles.appearanceDesc}>{option.desc}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={styles.sectionNote}>Applies on the main mobile surfaces and syncs to your web account.</Text>
                </SectionCard>
              ) : null}

              {showSection('gameplay') ? (
                <SectionCard
                  title="Gameplay & lobby defaults"
                >
                  <View style={styles.fieldsStack}>
                    <Segmented
                      label="Default lexicon"
                      value={prefs.defaultDictionary}
                      options={[
                        { value: 'CSW24', label: 'CSW24 (International)' },
                        { value: 'NWL23', label: 'NWL23 (North America)' },
                      ]}
                      onChange={(v) => void applyPatch({ defaultDictionary: v === 'NWL23' ? 'NWL23' : 'CSW24' })}
                    />
                    <Segmented
                      label="Default clock"
                      value={String(prefs.defaultMinutes)}
                      columns={3}
                      options={[
                        { value: '3', label: '3 min (Blitz)' },
                        { value: '5', label: '5 min (Fast)' },
                        { value: '10', label: '10 min (Rapid)' },
                        { value: '15', label: '15 min (Club)' },
                        { value: '30', label: '30 min (Classic)' },
                      ]}
                      onChange={(v) => void applyPatch({ defaultMinutes: Number(v) })}
                    />
                    <Segmented
                      label="Challenge rule"
                      value={prefs.defaultChallengeRule}
                      options={[
                        { value: 'void', label: 'Void (instant reject)' },
                        { value: 'single', label: 'Single (free challenge)' },
                        { value: 'double', label: 'Double (lose turn if wrong)' },
                        { value: 'five', label: '5-point bonus if wrong' },
                        { value: 'ten', label: '10-point bonus if wrong' },
                        { value: 'triple', label: 'Triple (wrong side loses)' },
                      ]}
                      onChange={(v) => void applyPatch({ defaultChallengeRule: v })}
                    />
                    <Pressable
                      onPress={() => void applyPatch({ defaultRated: !prefs.defaultRated })}
                      style={[styles.ratedBtn, prefs.defaultRated ? styles.ratedBtnOn : styles.ratedBtnOff]}
                      accessibilityRole="switch"
                      accessibilityState={{ checked: prefs.defaultRated }}
                    >
                      <Text style={[styles.ratedBtnText, prefs.defaultRated ? styles.ratedBtnTextOn : styles.ratedBtnTextOff]}>Rated by default</Text>
                      <Text style={[styles.ratedBtnText, prefs.defaultRated ? styles.ratedBtnTextOn : styles.ratedBtnTextOff]}>{prefs.defaultRated ? 'On' : 'Off'}</Text>
                    </Pressable>
                  </View>

                  <View style={styles.togglesStack}>
                    <ToggleSwitch
                      checked={prefs.confirmMoves}
                      onChange={(next) => void applyPatch({ confirmMoves: next })}
                      label="Confirm before submitting a word"
                      description="Require a quick second click on Play/Enter so misclicks never submit an unintended word."
                    />
                    <ToggleSwitch
                      checked={prefs.showLiveWordCheck}
                      onChange={(next) => void applyPatch({ showLiveWordCheck: next })}
                      label="Live score & word validity preview (Void mode)"
                      description="Show instant dictionary check and point totals as you place drafted tiles on the board."
                    />
                  </View>
                </SectionCard>
              ) : null}

              {showSection('board') ? (
                <SectionCard
                  title="Board & tile appearance"
                >
                  <Text style={[styles.fieldLabelBold, { marginTop: 20 }]}>Board palette</Text>
                  <View style={styles.paletteList}>
                    {(Object.entries(BOARD_THEMES) as Array<[BoardTheme, (typeof BOARD_THEMES)[BoardTheme]]>).map(([key, cfg]) => {
                      const selected = prefs.boardTheme === key;
                      return (
                        <Pressable
                          key={key}
                          onPress={() => void applyPatch({ boardTheme: key })}
                          style={[styles.paletteBtn, selected && styles.paletteBtnSelected]}
                          accessibilityState={selected ? { selected: true } : {}}
                        >
                          <View style={[styles.paletteSwatch, { backgroundColor: cfg.cellBg }]}>
                            <View style={[styles.paletteQuad, { backgroundColor: cfg.twBg }]} />
                            <View style={[styles.paletteQuad, { backgroundColor: cfg.cellBg }]} />
                            <View style={[styles.paletteQuad, { backgroundColor: cfg.tlBg }]} />
                            <View style={[styles.paletteQuad, { backgroundColor: cfg.dwBg }]} />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.paletteLabel}>{cfg.label}</Text>
                            <Text style={styles.paletteDesc}>{cfg.description}</Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Text style={[styles.fieldLabelBold, { marginTop: 16 }]}>Tile finish</Text>
                  <View style={styles.tileFinishRow}>
                    {(Object.entries(TILE_STYLE_META) as Array<[TileStyle, (typeof TILE_STYLE_META)[TileStyle]]>).map(([id, meta]) => {
                      const selected = prefs.tileStyle === id;
                      return (
                        <Pressable
                          key={id}
                          onPress={() => void applyPatch({ tileStyle: id })}
                          style={[styles.tileFinishBtn, selected && styles.tileFinishBtnSelected]}
                          accessibilityState={selected ? { selected: true } : {}}
                        >
                          <View style={[styles.tileChip, { backgroundColor: meta.bg, borderColor: meta.border }]}>
                            <Text style={[styles.tileChipText, { color: meta.text }]}>K</Text>
                          </View>
                          <Text style={styles.tileFinishLabel}>{meta.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.togglesStack}>
                    <ToggleSwitch
                      checked={prefs.showBoardCoords}
                      onChange={(next) => void applyPatch({ showBoardCoords: next })}
                      label="Show A-O / 1-15 coordinates"
                      description="Display row and column labels around the board."
                    />
                    <ToggleSwitch
                      checked={prefs.highlightLastMove}
                      onChange={(next) => void applyPatch({ highlightLastMove: next })}
                      label="Highlight last played word"
                      description="Tint the opponent's most recent tiles in gold."
                    />
                  </View>

                  <Text style={[styles.fieldLabelBold, { marginTop: 20 }]}>Live preview</Text>
                  <View style={[styles.boardPreviewFrame, { backgroundColor: theme.frameBg }]}>
                    {prefs.showBoardCoords ? (
                      <View style={styles.coordsRow}>
                        {['F', 'G', 'H', 'I', 'J'].map((c) => (
                          <Text key={c} style={styles.coordsText}>{c}</Text>
                        ))}
                      </View>
                    ) : null}
                    <View style={styles.previewBody}>
                      {prefs.showBoardCoords ? (
                        <View style={styles.coordsCol}>
                          {[6, 7, 8, 9, 10].map((r) => (
                            <Text key={r} style={styles.coordsText}>{r}</Text>
                          ))}
                        </View>
                      ) : null}
                      <View style={[styles.previewGrid, { backgroundColor: theme.gridBg }]}>
                        {[0, 1, 2, 3, 4].map((row) => (
                          <View key={row} style={styles.previewRow}>
                            {previewCells.slice(row * 5, row * 5 + 5).map((cell, ci) => {
                              const idx = row * 5 + ci;
                              if (cell.l) {
                                const useGold = cell.last && prefs.highlightLastMove;
                                const meta = TILE_STYLE_META[prefs.tileStyle];
                                return (
                                  <View key={idx} style={[styles.previewCell, { backgroundColor: theme.cellBg }]}>
                                    <View style={[
                                      styles.previewTile,
                                      useGold
                                        ? { backgroundColor: '#F5B800', borderColor: '#C58E00' }
                                        : { backgroundColor: meta.bg, borderColor: meta.border },
                                    ]}>
                                      <Text style={[styles.previewTileLetter, { color: useGold ? '#161411' : meta.text }]}>{cell.l}</Text>
                                      <Text style={[styles.previewTilePoints, { color: useGold ? '#161411' : meta.text }]}>{cell.p}</Text>
                                    </View>
                                  </View>
                                );
                              }
                              const bg = cell.b === 'TW' ? theme.twBg : cell.b === 'DW' ? theme.dwBg : cell.b === 'TL' ? theme.tlBg : cell.b === 'DL' ? theme.dlBg : theme.cellBg;
                              const color = cell.b === 'TW' || cell.b === 'TL' ? '#FFF8F7' : cell.b === 'DW' ? '#5C1B1B' : cell.b === 'DL' ? '#143752' : theme.cellText;
                              return (
                                <View key={idx} style={[styles.previewCell, { backgroundColor: bg }]}>
                                  <Text style={[styles.previewBonus, { color }]}>
                                    {cell.b === 'TW' ? '3W' : cell.b === 'DW' ? '2W' : cell.b === 'TL' ? '3L' : cell.b === 'DL' ? '2L' : ''}
                                  </Text>
                                </View>
                              );
                            })}
                          </View>
                        ))}
                      </View>
                    </View>
                  </View>
                  <Text style={styles.sectionNote}>Applies in live games, Watch boards, and the Analyzer.</Text>
                </SectionCard>
              ) : null}

              {showSection('spectator') ? (
                <SectionCard
                  title="Spectator & fair-play privacy"
                >
                  <View style={styles.togglesStack}>
                    <ToggleSwitch
                      checked={prefs.showArenaRacks}
                      onChange={(next) => void applyPatch({ showArenaRacks: next })}
                      label="Show live racks when watching matches"
                      description="Turn on to see live 7-tile racks while watching games; turn off to keep racks hidden until the match ends."
                    />
                    <ToggleSwitch
                      checked={prefs.autoOpenAnalyzer}
                      onChange={(next) => void applyPatch({ autoOpenAnalyzer: next })}
                      label="Auto-open Move Analyzer on finished matches"
                      description="Immediately open best-play suggestions when a match ends or when opening a completed game replay."
                    />
                  </View>
                  <View style={styles.skyInfoBox}>
                    <Text style={styles.skyInfoText}>
                      <Text style={styles.skyInfoStrong}>Active match privacy: </Text>
                      While playing at an active board, each player can only see their own rack, opponent racks are never shown on your game screen.
                    </Text>
                  </View>
                </SectionCard>
              ) : null}

              {showSection('audio') ? (
                <SectionCard
                  title="Audio & tactile cues"
                >
                  <View style={styles.audioTestRow}>
                    {([
                      { id: 'tile' as SoundKind, label: 'Tile' },
                      { id: 'makeMove' as SoundKind, label: 'Your move' },
                      { id: 'oppMove' as SoundKind, label: 'Opp move' },
                      { id: 'bingo' as SoundKind, label: 'Bingo' },
                    ]).map((b) => (
                      <Pressable
                        key={b.id}
                        style={styles.audioTestBtn}
                        onPress={() => void playSound(b.id, { force: true, volume: prefs.soundVolume })}
                      >
                        <Text style={styles.audioTestBtnText}>{b.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.togglesStack}>
                    <ToggleSwitch
                      checked={prefs.soundEnabled}
                      onChange={(next) => void applyPatch({ soundEnabled: next })}
                      label="Enable board & tile sound effects"
                      description="Synced with the sidebar mute toggle."
                    />
                    <View style={[styles.intensityCard, !prefs.soundEnabled && styles.opacity40]}>
                      <Text style={styles.toggleLabel}>Sound intensity</Text>
                      <View style={styles.intensityRow}>
                        {(['soft', 'medium', 'crisp'] as SoundVolume[]).map((vol) => {
                          const active = prefs.soundVolume === vol;
                          return (
                            <Pressable
                              key={vol}
                              disabled={!prefs.soundEnabled}
                              onPress={() => void applyPatch({ soundVolume: vol })}
                              style={[styles.intensityBtn, active ? styles.intensityBtnActive : styles.intensityBtnOff]}
                            >
                              <Text style={[styles.intensityBtnText, active ? styles.intensityBtnTextActive : styles.intensityBtnTextOff]}>
                                {vol.charAt(0).toUpperCase() + vol.slice(1)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  </View>

                  <View style={{ marginTop: 16 }}>
                    <ToggleSwitch
                      checked={prefs.musicEnabled}
                      onChange={(next) => void applyPatch({ musicEnabled: next })}
                      label="Show Spotify music player during games"
                      description="Opt-in embed on board pages. Free Spotify accounts hear ads and playlists shuffle, that is Spotify's free tier, not a bug."
                    />
                    {prefs.musicEnabled ? (
                      <View style={styles.musicFields}>
                        <View>
                          <Text style={styles.toggleLabel}>Playlist</Text>
                          <View style={styles.presetWrap}>
                            {MUSIC_PRESETS.map((p) => {
                              const active = prefs.musicPlaylistUri === p.uri;
                              return (
                                <Pressable
                                  key={p.uri}
                                  onPress={() => void applyPatch({ musicPlaylistUri: p.uri })}
                                  style={[styles.presetChip, active && styles.presetChipActive]}
                                >
                                  <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>{p.label}</Text>
                                </Pressable>
                              );
                            })}
                            {!MUSIC_PRESETS.some((p) => p.uri === prefs.musicPlaylistUri) ? (
                              <View style={[styles.presetChip, styles.presetChipActive]}><Text style={[styles.presetChipText, styles.presetChipTextActive]}>Your playlist</Text></View>
                            ) : null}
                          </View>
                        </View>
                        <View>
                          <Text style={styles.toggleLabel}>Or paste your own Spotify playlist/album link</Text>
                          <TextInput
                            value={customUri}
                            onChangeText={setCustomUri}
                            onBlur={() => {
                              const next = normalizeSpotifyUri(customUri);
                              if (next && next !== prefs.musicPlaylistUri) void applyPatch({ musicPlaylistUri: next });
                            }}
                            onSubmitEditing={() => {
                              const next = normalizeSpotifyUri(customUri);
                              if (next && next !== prefs.musicPlaylistUri) void applyPatch({ musicPlaylistUri: next });
                            }}
                            placeholder="https://open.spotify.com/playlist/…"
                            placeholderTextColor={colors.muted2}
                            autoCapitalize="none"
                            autoCorrect={false}
                            style={styles.musicInput}
                          />
                        </View>
                      </View>
                    ) : null}
                  </View>
                </SectionCard>
              ) : null}

              {showSection('notifications') ? (
                <SectionCard title="Notifications">
                  {!user ? (
                    <Text style={styles.sectionNote}>Sign in to choose which alerts and lock-screen updates reach this device.</Text>
                  ) : (
                    <View style={{ gap: 4 }}>
                      <View style={styles.togglesStack}>
                        <ToggleSwitch
                          checked={prefs.pushEnabled}
                          onChange={(next) => void handlePushToggle(next)}
                          label="Push notifications"
                          description={permission === 'granted'
                            ? 'Turn alerts and lock-screen updates on or off.'
                            : permission === 'denied'
                              ? 'Blocked in system settings. Allow notifications for Koala to enable alerts.'
                              : 'Allow notifications to get turn alerts, pairings and club mentions.'}
                          disabled={pushBusy}
                        />
                      </View>
                      {permission === 'denied' ? (
                        <Pressable style={styles.notifyActionBtn} onPress={() => void Linking.openSettings()}>
                          <Text style={styles.notifyActionText}>Open system settings</Text>
                        </Pressable>
                      ) : null}
                      {pushFeedback ? <Text style={styles.notifyFeedback}>{pushFeedback}</Text> : null}

                      <View style={[styles.togglesStack, { marginTop: 14 }]}>
                        <ToggleSwitch
                          checked={prefs.liveActivitiesEnabled}
                          onChange={(next) => void handleLiveActivitiesToggle(next)}
                          label="Lock-screen scoreboard"
                          description="Live scores, whose turn and running clock on your lock screen and Dynamic Island. Works for your games and tables you watch."
                        />
                      </View>

                      <Text style={[styles.fieldLabelBold, { marginTop: 22 }]}>Send me a push for</Text>
                      <View style={styles.togglesStack}>
                        <ToggleSwitch
                          checked={prefs.pushYourTurn}
                          onChange={(next) => void applyPatch({ pushYourTurn: next })}
                          label="Your turn"
                          description="When an opponent moves or a bot finishes its turn."
                        />
                        <ToggleSwitch
                          checked={prefs.pushMatches}
                          onChange={(next) => void applyPatch({ pushMatches: next })}
                          label="Challenges & match found"
                          description="Direct challenges, tables ready and match found."
                        />
                        <ToggleSwitch
                          checked={prefs.pushResults}
                          onChange={(next) => void applyPatch({ pushResults: next })}
                          label="Finished games"
                          description="Final score and result when a game ends."
                        />
                        <ToggleSwitch
                          checked={prefs.pushTournaments}
                          onChange={(next) => void applyPatch({ pushTournaments: next })}
                          label="Tournaments"
                          description="Pairings, waiting tables and final standings."
                        />
                        <ToggleSwitch
                          checked={prefs.pushMentions}
                          onChange={(next) => void applyPatch({ pushMentions: next })}
                          label="Club mentions"
                          description="When someone mentions you in club chat."
                        />
                        <ToggleSwitch
                          checked={prefs.pushClubs}
                          onChange={(next) => void applyPatch({ pushClubs: next })}
                          label="Club join requests"
                          description="Requests to join a club you direct."
                        />
                        <ToggleSwitch
                          checked={prefs.pushClubAnnouncements}
                          onChange={(next) => void applyPatch({ pushClubAnnouncements: next })}
                          label="Club board notes"
                          description="New announcements posted in your clubs."
                        />
                        <ToggleSwitch
                          checked={prefs.pushVegas}
                          onChange={(next) => void applyPatch({ pushVegas: next })}
                          label="Vegas bouts"
                          description="Bout invites and stakes you need to confirm."
                        />
                        <ToggleSwitch
                          checked={prefs.pushPreviews}
                          onChange={(next) => void applyPatch({ pushPreviews: next })}
                          label="Message previews"
                          description="Include a short snippet from club chat mentions on the lock screen."
                        />
                        <ToggleSwitch
                          checked={prefs.pushDigest}
                          onChange={(next) => void applyPatch({ pushDigest: next })}
                          label="Weekly digest"
                          description="A quiet weekly summary. Off by default."
                        />
                      </View>

                      <Text style={[styles.fieldLabelBold, { marginTop: 22 }]}>Quiet hours</Text>
                      <View style={[styles.togglesStack, { marginTop: 8 }]}>
                        <ToggleSwitch
                          checked={prefs.quietHoursEnabled}
                          onChange={(next) => void applyPatch({ quietHoursEnabled: next })}
                          label="Mute at night"
                          description="Turn alerts silent during quiet hours. Your-turn alerts still arrive silently."
                        />
                      </View>
                      {prefs.quietHoursEnabled ? (
                        <View style={styles.notifyChipRow}>
                          {[
                            { label: '22:00 - 07:00', start: '22:00', end: '07:00' },
                            { label: '23:00 - 08:00', start: '23:00', end: '08:00' },
                            { label: '00:00 - 09:00', start: '00:00', end: '09:00' },
                          ].map((preset) => {
                            const active = prefs.quietHoursStart === preset.start && prefs.quietHoursEnd === preset.end;
                            return (
                              <Pressable
                                key={preset.label}
                                style={[styles.presetChip, active && styles.presetChipActive]}
                                onPress={() => void applyPatch({ quietHoursStart: preset.start, quietHoursEnd: preset.end })}
                              >
                                <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>{preset.label}</Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      ) : null}

                      <Text style={[styles.fieldLabelBold, { marginTop: 22 }]}>Pause & test</Text>
                      <View style={styles.notifyChipRow}>
                        {[
                          { label: 'Pause 1 hour', ms: 60 * 60_000 },
                          { label: 'Pause 8 hours', ms: 8 * 60 * 60_000 },
                        ].map((item) => (
                          <Pressable
                            key={item.label}
                            style={styles.presetChip}
                            onPress={() => void applyPatch({ notificationsPausedUntil: Date.now() + item.ms })}
                          >
                            <Text style={styles.presetChipText}>{item.label}</Text>
                          </Pressable>
                        ))}
                        {prefs.notificationsPausedUntil > Date.now() ? (
                          <Pressable
                            style={[styles.presetChip, styles.presetChipActive]}
                            onPress={() => void applyPatch({ notificationsPausedUntil: 0 })}
                          >
                            <Text style={[styles.presetChipText, styles.presetChipTextActive]}>Resume now</Text>
                          </Pressable>
                        ) : null}
                        <Pressable
                          style={[styles.presetChip, pushBusy && styles.opacity40]}
                          disabled={pushBusy}
                          onPress={() => void handleSendTestPush()}
                        >
                          <Text style={styles.presetChipText}>Send test notification</Text>
                        </Pressable>
                        <Pressable
                          style={[styles.presetChip, pushBusy && styles.opacity40]}
                          disabled={pushBusy}
                          onPress={() => {
                            setPushBusy(true);
                            void checkForAppUpdate()
                              .then((result) => {
                                setPushFeedback(
                                  result.status === 'ready'
                                    ? 'Update downloaded. Restarting…'
                                    : result.status === 'none'
                                      ? 'You are on the latest version.'
                                      : result.status === 'disabled'
                                        ? 'Updates are not available in this build.'
                                        : 'Could not check for updates right now.',
                                );
                              })
                              .finally(() => setPushBusy(false));
                          }}
                        >
                          <Text style={styles.presetChipText}>Check for app updates</Text>
                        </Pressable>
                      </View>
                      <Text style={styles.sectionNote}>
                        Lock-screen scoreboard works on iOS 16.2+ (Live Activities) and Android ongoing notifications.{" "}
                        {prefs.notificationsPausedUntil > Date.now()
                          ? 'Notifications are currently paused.'
                          : 'You can pause alerts any time.'}
                      </Text>
                    </View>
                  )}
                </SectionCard>
              ) : null}

              {showSection('account') ? (
                <SectionCard
                  title="Account & notifications"
                  sub={user ? `${user.fullName} (@${user.handle})${email ? ` · ${email}` : ''}` : 'Sign in to manage your password, challenge emails, and devices.'}
                  headerRight={(
                    <View style={styles.accountBtns}>
                      {user ? (
                        <Pressable style={styles.slateBtnSm} onPress={() => navigation.navigate('Profile')}>
                          <Text style={styles.slateBtnSmText}>Edit profile & ratings</Text>
                        </Pressable>
                      ) : null}
                      <Pressable style={styles.slateBtnSm} onPress={() => void handleClearLocalNotes()}>
                        <Text style={styles.slateBtnSmText}>Clear local notes</Text>
                      </Pressable>
                      <Pressable style={styles.slateBtnSm} onPress={() => void handleResetDefaults()}>
                        <Text style={styles.resetText}>Reset defaults</Text>
                      </Pressable>
                    </View>
                  )}
                >
                  {user ? (
                    <View style={styles.accountBody}>
                      <ToggleSwitch
                        checked={prefs.emailNotifications}
                        onChange={(next) => void applyPatch({ emailNotifications: next })}
                        label="Challenge emails"
                        description="Receive an email when someone sends you a direct table challenge."
                      />

                      <View style={styles.passwordBlock}>
                        <View style={styles.passwordHead}>
                          <View>
                            <Text style={styles.toggleLabel}>Password & sign-in</Text>
                            <Text style={styles.passwordSub}>Updating your password automatically signs out other devices.</Text>
                          </View>
                          <View style={styles.passwordHeadBtns}>
                            <Pressable style={styles.slateBtnSm} onPress={() => void handleSendResetEmail()} disabled={pwBusy}>
                              <Text style={styles.slateBtnSmText}>Email reset link</Text>
                            </Pressable>
                            <Pressable style={styles.signOutEverywhereBtn} onPress={handleSignOutEverywhere} disabled={pwBusy}>
                              <Text style={styles.signOutEverywhereText}>Sign out everywhere</Text>
                            </Pressable>
                          </View>
                        </View>

                        {pwStatus ? (
                          <View style={[styles.pwStatusBox, pwStatus.ok ? styles.msgBoxOk : styles.msgBoxErr]}>
                            <Text style={[styles.pwStatusText, pwStatus.ok ? styles.feedbackTextOk : styles.feedbackTextErr]}>{pwStatus.text}</Text>
                          </View>
                        ) : null}

                        <View style={styles.passwordFields}>
                          <PasswordField value={currentPassword} onChange={setCurrentPassword} placeholder="Current password" autoComplete="current-password" />
                          <PasswordField value={newPassword} onChange={setNewPassword} placeholder="New password" autoComplete="new-password" />
                          <PasswordField value={confirmPassword} onChange={setConfirmPassword} placeholder="Confirm new password" autoComplete="new-password" />
                        </View>

                        <View style={styles.passwordFoot}>
                          <View style={styles.checklistWrap}>
                            {pwChecks.map((item) => (
                              <View key={item.label} style={styles.checklistRow}>
                                {item.ok ? <CheckIcon size={12} color={colors.emeraldInk} /> : <View style={styles.checklistDot} />}
                                <Text style={[styles.checklistItem, item.ok ? styles.checklistOk : styles.checklistOff]}>{item.label}</Text>
                              </View>
                            ))}
                          </View>
                          <Pressable
                            style={({ pressed }) => [styles.updatePwBtn, (pwBusy || pressed) && styles.btnBusy]}
                            onPress={() => void handleChangePassword()}
                            disabled={pwBusy}
                          >
                            {pwBusy ? <ActivityIndicator size="small" color="#181715" /> : <Text style={styles.updatePwBtnText}>Update password</Text>}
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  ) : null}
                </SectionCard>
              ) : null}

            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40 },
  column: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  opacity40: { opacity: 0.4 },
  btnBusy: { opacity: 0.5 },

  pageHeader: { marginBottom: 6 },
  pageTitle: { color: colors.ink, fontSize: 28, fontFamily: fonts.bold, letterSpacing: -0.6, lineHeight: 30 },
  pageSub: { color: colors.muted, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 10, maxWidth: 560 },
  backToLobby: { alignSelf: 'flex-start', marginTop: 12, minHeight: 32, justifyContent: 'center' },
  backToLobbyText: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.medium },

  feedbackBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    marginTop: 16, borderRadius: 12, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 10,
  },
  feedbackOk: { borderColor: 'rgba(34,153,104,0.4)', backgroundColor: 'rgba(34,153,104,0.15)' },
  feedbackErr: { borderColor: 'rgba(224,62,82,0.4)', backgroundColor: 'rgba(224,62,82,0.15)' },
  feedbackText: { flex: 1, fontSize: 12, fontFamily: fonts.medium, lineHeight: 17 },
  feedbackTextOk: { color: colors.emeraldInk },
  feedbackTextErr: { color: colors.crimsonInk },
  feedbackDismiss: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold },

  tabsScroll: { marginTop: 24 },
  tabsRow: { flexDirection: 'row', gap: 4, borderRadius: 11, backgroundColor: colors.rail, padding: 4 },
  tabBtn: { minHeight: 36, borderRadius: 8, paddingHorizontal: 12, justifyContent: 'center' },
  tabBtnActive: { backgroundColor: colors.wash },
  tabText: { fontSize: 11.5, fontFamily: fonts.bold },
  tabTextActive: { color: colors.ink },
  tabTextMuted: { color: colors.muted },

  sectionsStack: { gap: 32, marginTop: 32 },
  sectionCard: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 20 },
  sectionHeadRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  sectionTitle: { color: colors.ink, fontSize: 15, fontFamily: fonts.bold },
  sectionSub: { color: colors.muted, fontSize: 12.5, fontFamily: fonts.regular, lineHeight: 18, marginTop: 4 },
  sectionNote: { color: colors.muted2, fontSize: 11, fontFamily: fonts.regular, lineHeight: 16, marginTop: 12 },

  appearanceGrid: { gap: 12, marginTop: 20 },
  appearanceCard: { borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2, padding: 12 },
  appearanceCardSelected: { borderColor: 'rgba(245,184,0,0.6)', backgroundColor: 'rgba(245,184,0,0.08)' },
  appearancePreview: { flexDirection: 'row', height: 64, width: '100%', borderRadius: 8, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  appearanceHalf: { flex: 1, padding: 8 },
  apBar: { height: 6, width: 28, borderRadius: 3 },
  apBar2: { height: 6, width: 40, borderRadius: 3, marginTop: 6 },
  apTile: { width: 16, height: 16, borderRadius: 2, marginTop: 8 },
  appearanceLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 12 },
  appearanceLabel: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
  appearanceSelected: { color: colors.goldInk, fontSize: 10.5, fontFamily: fonts.bold },
  appearanceDesc: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 17, marginTop: 2 },

  fieldsStack: { gap: 16, marginTop: 16 },
  fieldLabelBold: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.bold },
  segBox: { borderRadius: 10, backgroundColor: colors.rail, padding: 4, marginTop: 6 },
  segRowLine: { flexDirection: 'row', marginBottom: 2 },
  segCell: { flex: 1, minHeight: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 6 },
  segCellOn: { backgroundColor: colors.wash },
  segText: { fontSize: 11.5, fontFamily: fonts.bold, textAlign: 'center', lineHeight: 15 },
  segTextOn: { color: colors.ink },
  segTextMuted: { color: colors.muted },
  ratedBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10,
  },
  ratedBtnOn: { borderColor: 'rgba(34,153,104,0.5)', backgroundColor: 'rgba(34,153,104,0.15)' },
  ratedBtnOff: { borderColor: colors.lineStrong, backgroundColor: colors.rail },
  ratedBtnText: { fontSize: 12, fontFamily: fonts.bold },
  ratedBtnTextOn: { color: colors.emeraldInk },
  ratedBtnTextOff: { color: colors.ink3 },

  togglesStack: { gap: 12, marginTop: 16 },
  toggleCard: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16,
    borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 16, paddingVertical: 14,
  },
  toggleLabel: { color: colors.ink, fontSize: 12.5, fontFamily: fonts.bold },
  toggleDesc: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 17, marginTop: 4 },
  switchTrack: { width: 44, height: 24, borderRadius: 12, borderWidth: 1, marginTop: 2, flexShrink: 0 },
  switchTrackOn: { borderColor: colors.emerald, backgroundColor: colors.emerald },
  switchTrackOff: { borderColor: colors.lineStrong, backgroundColor: colors.surface3 },
  switchKnob: { position: 'absolute', top: 2, width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.lineStrong },

  paletteList: { gap: 8, marginTop: 8 },
  paletteBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, borderWidth: 1,
    borderColor: colors.line, backgroundColor: colors.rail, padding: 12,
  },
  paletteBtnSelected: { borderColor: 'rgba(245,184,0,0.6)', backgroundColor: 'rgba(245,184,0,0.08)' },
  paletteSwatch: { width: 36, height: 36, borderRadius: 7, borderWidth: 1, borderColor: 'rgba(0,0,0,0.3)', overflow: 'hidden', flexDirection: 'row', flexWrap: 'wrap', flexShrink: 0 },
  paletteQuad: { width: '50%', height: '50%' },
  paletteLabel: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  paletteDesc: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, lineHeight: 15, marginTop: 2 },

  tileFinishRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  tileFinishBtn: {
    flex: 1, flexDirection: 'column', alignItems: 'flex-start', gap: 8, borderRadius: 12, borderWidth: 1,
    borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 12, paddingVertical: 10,
  },
  tileFinishBtnSelected: { borderColor: colors.gold, backgroundColor: 'rgba(245,184,0,0.08)' },
  tileChip: { width: 28, height: 28, borderRadius: 6, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tileChipText: { fontSize: 12, fontFamily: fonts.extraBold },
  tileFinishLabel: { color: colors.ink, fontSize: 11, fontFamily: fonts.bold, lineHeight: 14 },

  boardPreviewFrame: { marginTop: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 12 },
  coordsRow: { flexDirection: 'row', marginBottom: 4, paddingLeft: 16 },
  coordsText: { flex: 1, color: 'rgba(255,255,255,0.45)', fontSize: 9, fontFamily: fonts.bold, textAlign: 'center' },
  previewBody: { flexDirection: 'row', alignItems: 'stretch', gap: 6 },
  coordsCol: { width: 12, justifyContent: 'space-around' },
  previewGrid: { flex: 1, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(0,0,0,0.3)', padding: 1, overflow: 'hidden' },
  previewRow: { flexDirection: 'row' },
  previewCell: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  previewTile: { width: '92%', height: '92%', borderRadius: 4, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  previewTileLetter: { fontSize: 12, fontFamily: fonts.extraBold, lineHeight: 14 },
  previewTilePoints: { position: 'absolute', right: 2, bottom: 2, fontSize: 7, fontFamily: fonts.bold, opacity: 0.65 },
  previewBonus: { fontSize: 9, fontFamily: fonts.extraBold },

  skyInfoBox: { marginTop: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(59,120,168,0.3)', backgroundColor: 'rgba(59,120,168,0.1)', paddingHorizontal: 16, paddingVertical: 12 },
  skyInfoText: { color: colors.skyInk, fontSize: 11.5, fontFamily: fonts.regular, lineHeight: 17 },
  skyInfoStrong: { color: colors.ink, fontFamily: fonts.bold },

  audioTestRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 16 },
  audioTestBtn: {
    borderRadius: 9, backgroundColor: colors.surface3, paddingHorizontal: 10, paddingVertical: 6,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', borderBottomWidth: 3, borderBottomColor: colors.surface4,
    alignItems: 'center', justifyContent: 'center',
  },
  audioTestBtnText: { color: colors.ink, fontSize: 11, fontFamily: fonts.bold },
  intensityCard: { borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, paddingHorizontal: 16, paddingVertical: 12 },
  intensityRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  intensityBtn: { flex: 1, borderRadius: 9, borderWidth: 1, paddingVertical: 6, alignItems: 'center', justifyContent: 'center' },
  intensityBtnActive: { borderColor: colors.gold, backgroundColor: colors.gold },
  intensityBtnOff: { borderColor: colors.lineStrong, backgroundColor: colors.surface },
  intensityBtnText: { fontSize: 12, fontFamily: fonts.bold, textTransform: 'capitalize' },
  intensityBtnTextActive: { color: '#181715' },
  intensityBtnTextOff: { color: colors.ink3 },

  musicFields: { gap: 14, marginTop: 12 },
  presetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  presetChip: { borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 8 },
  presetChipActive: { borderColor: colors.gold, backgroundColor: 'rgba(245,184,0,0.14)' },
  presetChipText: { color: colors.ink3, fontSize: 11.5, fontFamily: fonts.bold },
  presetChipTextActive: { color: colors.goldInk },
  musicInput: {
    marginTop: 6, minHeight: 42, width: '100%', borderRadius: 10, borderWidth: 1, borderColor: colors.lineStrong,
    backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, fontSize: 13, fontFamily: fonts.regular,
  },

  accountBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slateBtnSm: {
    borderRadius: 10, backgroundColor: colors.surface3, paddingHorizontal: 14, paddingVertical: 8,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', borderBottomWidth: 3, borderBottomColor: colors.surface4,
    alignItems: 'center', justifyContent: 'center',
  },
  slateBtnSmText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  resetText: { color: colors.crimsonInk, fontSize: 12, fontFamily: fonts.bold },
  accountBody: { gap: 20, marginTop: 20, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 20 },

  passwordBlock: { gap: 16 },
  passwordHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  passwordSub: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, marginTop: 2 },
  passwordHeadBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  signOutEverywhereBtn: {
    borderRadius: 10, borderWidth: 1, borderColor: 'rgba(224,62,82,0.35)', backgroundColor: 'rgba(224,62,82,0.15)',
    paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', justifyContent: 'center',
  },
  signOutEverywhereText: { color: colors.crimsonInk, fontSize: 12, fontFamily: fonts.bold },
  pwStatusBox: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  msgBoxOk: { borderColor: 'rgba(34,153,104,0.4)', backgroundColor: 'rgba(34,153,104,0.15)' },
  msgBoxErr: { borderColor: 'rgba(224,62,82,0.4)', backgroundColor: 'rgba(224,62,82,0.15)' },
  pwStatusText: { fontSize: 12, fontFamily: fonts.medium },
  passwordFields: { gap: 12 },
  passwordWrap: { position: 'relative' },
  passwordInput: {
    width: '100%', borderRadius: 10, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail,
    paddingHorizontal: 12, paddingVertical: 10, paddingRight: 52, color: colors.ink, fontSize: 12, fontFamily: fonts.regular,
  },
  passwordToggle: { position: 'absolute', right: 10, top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: 2 },
  passwordToggleText: { color: colors.muted, fontSize: 10, fontFamily: fonts.bold },
  passwordFoot: { flexDirection: 'column', gap: 12 },
  checklistWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  checklistRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  checklistDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.muted2 },
  checklistItem: { fontSize: 11, fontFamily: fonts.medium },
  checklistOk: { color: colors.emeraldInk },
  checklistOff: { color: colors.muted2 },
  updatePwBtn: {
    alignSelf: 'flex-end', minHeight: 38, borderRadius: 10, backgroundColor: colors.gold, paddingHorizontal: 16, paddingVertical: 8,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.45)', borderBottomWidth: 4, borderBottomColor: colors.goldEdge,
    alignItems: 'center', justifyContent: 'center',
  },
  updatePwBtnText: { color: '#181715', fontSize: 12, fontFamily: fonts.extraBold },
  notifyChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  notifyActionBtn: {
    alignSelf: 'flex-start', marginTop: 10, minHeight: 36, borderRadius: 10, backgroundColor: colors.surface3,
    borderBottomWidth: 3, borderBottomColor: colors.surface4, paddingHorizontal: 14, justifyContent: 'center',
  },
  notifyActionText: { color: colors.ink, fontSize: 12, fontFamily: fonts.bold },
  notifyFeedback: { color: colors.muted, fontSize: 12, fontFamily: fonts.medium, lineHeight: 17, marginTop: 10 },
  });
}
