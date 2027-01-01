import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, ScrollView, TextInput, Image, ActivityIndicator,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { File as FsFile } from 'expo-file-system';
import {
  useAudioPlayer, useAudioRecorder, RecordingPresets, setAudioModeAsync, AudioModule,
} from 'expo-audio';
import { API_BASE, apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { fonts } from '@/theme/tokens';
import { useKoalaColors, type ThemeColors } from '@/theme/ThemeContext';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { BadgeArt } from '@/components/BadgeArt';
import { ReactionIcon } from '@/components/UiIcons';
import { CloseIcon, PollIcon, MicIcon, ImageIcon, PlayGlyph, PauseGlyph } from '@/components/UiIcons';
import { CountryFlag } from '@/components/CountryFlag';
import { playSound } from '@/lib/sounds';
import {
  CHAT_EDIT_WINDOW_MS, CHAT_REACTIONS, NAIJA_STICKER_IDS, QUICK_CHATS, formatRelativeAge,
  type TournamentChatItem,
} from '@/lib/tournaments';

function wrapHandle(text: string): string {
  return text.replace(/(.{8})/g, '$1\u200b');
}

// Koala emote stickers rendered as bespoke koala badge art (no emoji faces).
const EMOTE_SCENE: Record<string, string> = {
  'koala-happy': 'first_game',
  'koala-love': 'first_win',
  'koala-cool': 'games_1000',
  'koala-party': 'wins_50',
};
const EMOTE_KINDS = new Set(Object.keys(EMOTE_SCENE));

function RichText({
  text, mentions, handleToUserId, colors, styles,
}: {
  text: string;
  mentions?: string[];
  handleToUserId: Map<string, string>;
  colors: ThemeColors;
  styles: ReturnType<typeof makeStyles>;
}) {
  const parts = text.split(/(@[A-Za-z0-9_]{2,20}|:[a-z0-9-]+:)/g);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
      {parts.map((part, i) => {
        if (part.startsWith('@')) {
          const uid = handleToUserId.get(part.slice(1).toLowerCase());
          if (uid && mentions?.includes(uid)) {
            return (
              <Text key={i} style={[styles.msgText, styles.mentionChip]}>{part}</Text>
            );
          }
          return <Text key={i} style={[styles.msgText, { flexShrink: 1 }]}>{part}</Text>;
        }
        if (part.startsWith(':') && part.endsWith(':')) {
          const kind = part.slice(1, -1);
          if (EMOTE_KINDS.has(kind)) return <BadgeArt key={i} badgeId={EMOTE_SCENE[kind]} size={20} />;
          if ((NAIJA_STICKER_IDS as readonly string[]).includes(kind)) {
            return (
              <Image
                key={i}
                source={{ uri: `${API_BASE}/stickers/naija/${kind}.webp` }}
                style={{ width: 20, height: 20 }}
                resizeMode="contain"
              />
            );
          }
        }
        void colors;
        return <Text key={i} style={[styles.msgText, { flexShrink: 1 }]}>{part}</Text>;
      })}
    </View>
  );
}

function VoiceNotePlayer({ fileId, durationSec }: { fileId: string; durationSec: number }) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const player = useAudioPlayer(`${API_BASE}/api/voice/${encodeURIComponent(fileId)}`);
  const status = player.currentStatus;
  const playing = Boolean(status?.playing);
  const elapsed = Math.floor(status?.currentTime ?? 0);
  const [rate, setRate] = useState(1);

  function toggle() {
    try {
      if (playing) player.pause();
      else {
        if (status && !status.isLoaded) player.play();
        else if (status && status.currentTime >= (status.duration ?? 0) && (status.duration ?? 0) > 0) {
          void player.seekTo(0).then(() => player.play());
        } else player.play();
      }
    } catch { /* best effort */ }
  }

  return (
    <View style={styles.voiceRow}>
      <Pressable style={styles.voicePlayBtn} onPress={toggle} accessibilityLabel={playing ? 'Pause voice message' : 'Play voice message'}>
        {playing ? <PauseGlyph size={14} /> : <PlayGlyph size={14} />}
      </Pressable>
      <Text style={styles.voiceTime}>{elapsed}s / {durationSec}s</Text>
      <View style={styles.voiceRates}>
        {[1, 1.5, 2].map((r) => (
          <Pressable
            key={r}
            onPress={() => { try { player.playbackRate = r; } catch { /* noop */ } setRate(r); }}
            style={[styles.rateBtn, rate === r && styles.rateBtnActive]}
          >
            <Text style={[styles.rateText, rate === r && styles.rateTextActive]}>{r}×</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function TournamentChat({
  slug, messages, isCrew = false, canModerate = false, onChanged, onUnreadChange, onOpenProfile,
}: {
  slug: string;
  messages: TournamentChatItem[];
  isCrew?: boolean;
  canModerate?: boolean;
  onChanged: () => void;
  onUnreadChange?: (mentionCount: number) => void;
  onOpenProfile?: (handle: string) => void;
}) {
  const colors = useKoalaColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<TournamentChatItem | null>(null);
  const [reactForId, setReactForId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [reportedIds, setReportedIds] = useState<Set<string>>(new Set());
  const [failedSend, setFailedSend] = useState<{ text: string; parentId?: string } | null>(null);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const recStartRef = useRef(0);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [lastReadAt, setLastReadAt] = useState(0);
  const scrollRef = useRef<any>(null);
  const stickRef = useRef(true);
  const lastSeenIdRef = useRef<string | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY as any);

  const readKey = `koala-chat-lastread-${slug}`;

  useEffect(() => {
    let alive = true;
    SecureStore.getItemAsync(readKey)
      .then((v) => { if (alive) setLastReadAt(Number(v ?? 0) || 0); })
      .catch(() => null);
    return () => { alive = false; };
  }, [readKey]);

  const markRead = useCallback(() => {
    const now = Date.now();
    setLastReadAt((prev) => {
      if (now <= prev) return prev;
      SecureStore.setItemAsync(readKey, String(now)).catch(() => null);
      return now;
    });
  }, [readKey]);

  const visible = useMemo(() => [...messages].slice(-120), [messages]);
  const handleToUserId = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of visible) if (m.userId) map.set(m.handle.toLowerCase(), m.userId);
    return map;
  }, [visible]);

  const lastId = visible[visible.length - 1]?.id ?? null;
  const newest = visible[visible.length - 1];

  useEffect(() => {
    if (!lastId) return;
    const firstMount = lastSeenIdRef.current === null;
    const changed = lastSeenIdRef.current !== lastId;
    lastSeenIdRef.current = lastId;
    if (firstMount || !changed) return;
    if (newest && user && newest.userId !== user.id) void playSound('chat', { force: true });
    if (stickRef.current) {
      setTimeout(() => scrollRef.current?.scrollToEnd?.({ animated: true }), 80);
      markRead();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId]);

  const mentionUnread = useMemo(() => {
    if (!user) return 0;
    return visible.filter(
      (m) => m.userId !== user.id && m.createdAt > lastReadAt && m.mentions?.includes(user.id),
    ).length;
  }, [visible, user, lastReadAt]);

  useEffect(() => {
    onUnreadChange?.(mentionUnread);
  }, [mentionUnread, onUnreadChange]);

  const activeNow = useMemo(() => {
    const cutoff = Date.now() - 5 * 60_000;
    const seen = new Map<string, string>();
    for (const m of visible) {
      if (m.createdAt >= cutoff && m.userId) seen.set(m.userId, m.handle);
    }
    return [...seen.values()].slice(0, 6);
  }, [visible]);

  useEffect(() => {
    if (!recording) return;
    const iv = setInterval(() => {
      const elapsed = Math.floor((Date.now() - recStartRef.current) / 1000);
      setRecSeconds(elapsed);
      if (elapsed >= 60) void stopVoiceRecording();
    }, 250);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording]);

  async function call(body: Record<string, unknown>): Promise<boolean> {
    setError(null);
    try {
      await apiFetch(`/api/tournaments/${encodeURIComponent(slug)}/chat`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      onChanged();
      return true;
    } catch (e: any) {
      if (e?.status === 401) setError('Your session expired. Sign in again to chat.');
      else setError(e?.message || 'Could not send that message.');
      return false;
    }
  }

  async function sendMessage(content: string, parentId?: string) {
    const clean = content.trim();
    if (!clean || busy) return;
    if (!user || user.isGuest) {
      setError('Sign in to chat.');
      return;
    }
    setBusy(true);
    const ok = await call(parentId ? { text: clean, parentId } : { text: clean });
    setBusy(false);
    if (ok) {
      setText('');
      setReplyTo(null);
      setFailedSend(null);
      stickRef.current = true;
      markRead();
    } else {
      setFailedSend({ text: clean, parentId });
    }
  }

  async function startVoiceRecording() {
    if (!user || user.isGuest || recording || busy) return;
    try {
      const perm = await (AudioModule as any).requestRecordingPermissionsAsync?.().catch(() => null);
      if (perm && perm.status !== 'granted' && perm.granted !== true) {
        setError('Microphone permission denied.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true } as any);
      await recorder.prepareToRecordAsync(RecordingPresets.HIGH_QUALITY as any);
      recorder.record();
      recStartRef.current = Date.now();
      setRecording(true);
      setRecSeconds(0);
    } catch {
      setError('Microphone unavailable.');
    }
  }

  async function stopVoiceRecording() {
    if (!recording) return;
    setRecording(false);
    try {
      await recorder.stop();
      const uri = recorder.uri;
      const durationSec = Math.max(1, Math.round((Date.now() - recStartRef.current) / 1000));
      if (!uri || durationSec > 60) return;
      const buffer = await new FsFile(uri).arrayBuffer();
      const base64 = arrayBufferToBase64(buffer);
      await sendVoice(base64, durationSec);
    } catch {
      setError('Could not record voice message.');
    } finally {
      try { await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true } as any); } catch { /* noop */ }
    }
  }

  async function sendVoice(audioBase64: string, durationSec: number) {
    if (!user || user.isGuest) return;
    setBusy(true);
    const ok = await call({ action: 'voice', audio: audioBase64, durationSec });
    setBusy(false);
    if (!ok) setError((prev) => prev ?? 'Network error — voice message not sent.');
  }

  async function react(id: string, emoji: string) {
    setReactForId(null);
    await call({ action: 'react', id, emoji });
  }

  async function saveEdit(id: string) {
    if (await call({ action: 'edit', id, text: editText })) {
      setEditingId(null);
      setEditText('');
    }
  }

  async function report(id: string) {
    if (await call({ action: 'report', id })) {
      setReportedIds((prev) => new Set(prev).add(id));
    }
  }

  async function postPoll() {
    const ok = await call({ action: 'poll_create', question: pollQuestion, options: pollOptions });
    if (ok) {
      setPollOpen(false);
      setPollQuestion('');
      setPollOptions(['', '']);
    }
  }

  const firstUnreadIdx = visible.findIndex((m) => m.createdAt > lastReadAt && m.userId !== user?.id);

  return (
    <View style={styles.root}>
      {activeNow.length > 1 ? (
        <View style={styles.activeNowRow}>
          <Text style={styles.activeNowLabel}>Active now</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {activeNow.map((h) => (
              <Text key={h} style={styles.activeNowHandle}>@{h}</Text>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <ScrollView
        ref={scrollRef}
        style={styles.list}
        contentContainerStyle={{ padding: 12 }}
        showsVerticalScrollIndicator={false}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          const distance = contentSize.height - (contentOffset.y + layoutMeasurement.height);
          stickRef.current = distance < 48;
          if (stickRef.current) markRead();
        }}
        scrollEventThrottle={120}
      >
        {visible.length === 0 ? (
          <View style={styles.emptyState}>
            <BadgeArt badgeId="first_game" size={56} />
            <Text style={styles.emptyTitle}>Say hello to the room</Text>
            <Text style={styles.emptySub}>
              Pairings and results still appear in the room feed. Be the first to break the ice below.
            </Text>
          </View>
        ) : (
          visible.map((m, i) => {
            const prev = visible[i - 1];
            const grouped =
              !!prev && prev.userId !== undefined && prev.userId === m.userId &&
              !m.replyTo && m.kind !== 'poll' && prev.kind !== 'poll' &&
              m.createdAt - prev.createdAt < 120_000;
            const mine = user?.id !== undefined && m.userId === user.id;
            const canDelete = mine || canModerate;
            const canEdit =
              mine && Date.now() - m.createdAt < CHAT_EDIT_WINDOW_MS && m.kind !== 'poll' && !m.voice;
            const showDivider = i === firstUnreadIdx && lastReadAt > 0;
            const isPoll = m.kind === 'poll' && m.poll;
            const pollTotal = isPoll ? Object.keys(m.poll!.votes).length : 0;
            return (
              <View key={m.id}>
                {showDivider ? (
                  <View style={styles.dividerRow}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerText}>New messages</Text>
                    <View style={styles.dividerLine} />
                  </View>
                ) : null}
                <View style={[styles.msgRow, !grouped && { paddingTop: 6 }]}>
                  <View style={styles.avatarCol}>
                    {!grouped ? (
                      m.userId ? (
                        <PlayerAvatar src={m.avatarUrl} name={m.name || m.handle} size={32} onPress={onOpenProfile ? () => onOpenProfile(m.handle) : undefined} />
                      ) : (
                        <View style={styles.avatarFallback}><Text style={styles.avatarFallbackText}>{m.handle.slice(0, 1).toUpperCase()}</Text></View>
                      )
                    ) : null}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    {!grouped ? (
                      <View style={styles.msgHead}>
                        <Text numberOfLines={2} style={[styles.msgHandle, m.isCrew && { color: colors.goldInk }]} onPress={onOpenProfile ? () => onOpenProfile(m.handle) : undefined}>{wrapHandle(`@${m.handle}`)}</Text>
                        {m.isCrew ? <Text style={styles.crewBadge}>Director</Text> : null}
                        {m.countryCode ? <CountryFlag code={m.countryCode} size={10} /> : null}
                        <Text style={styles.msgTime}>{formatRelativeAge(m.createdAt)}</Text>
                        {m.editedAt ? <Text style={styles.editedLabel}>edited</Text> : null}
                      </View>
                    ) : null}
                    {m.replyTo ? (
                      <View style={styles.replyQuote}>
                        <Text numberOfLines={2} style={styles.replyQuoteText}>
                          <Text style={{ fontFamily: fonts.bold, color: colors.ink2 }}>@{m.replyTo.handle}</Text>{' '}
                          <Text style={m.replyTo.text === 'Message deleted' ? { fontStyle: 'italic' } : undefined}>{m.replyTo.text}</Text>
                        </Text>
                      </View>
                    ) : null}

                    {editingId === m.id ? (
                      <View style={styles.editRow}>
                        <TextInput
                          value={editText}
                          onChangeText={setEditText}
                          maxLength={300}
                          style={styles.editInput}
                          autoFocus
                          onSubmitEditing={() => void saveEdit(m.id)}
                        />
                        <Pressable style={styles.editSaveBtn} onPress={() => void saveEdit(m.id)}>
                          <Text style={styles.editSaveText}>Save</Text>
                        </Pressable>
                        <Pressable onPress={() => setEditingId(null)} hitSlop={6}>
                          <Text style={styles.editCancelText}>Cancel</Text>
                        </Pressable>
                      </View>
                    ) : isPoll ? (
                      <View style={styles.pollBox}>
                        <Text style={styles.pollQuestion}>
                          <RichText text={m.text} mentions={m.mentions} handleToUserId={handleToUserId} colors={colors} styles={styles} />
                        </Text>
                        <View style={{ gap: 6, marginTop: 8 }}>
                          {m.poll!.options.map((opt) => {
                            const count = Object.values(m.poll!.votes).filter((v) => v === opt.id).length;
                            const pct = pollTotal > 0 ? Math.round((count / pollTotal) * 100) : 0;
                            const mine2 = !!user && m.poll!.votes[user.id] === opt.id;
                            return (
                              <Pressable
                                key={opt.id}
                                disabled={!user || !!m.poll!.closed}
                                onPress={() => void call({ action: 'poll_vote', id: m.id, optionId: opt.id })}
                                style={[styles.pollOption, mine2 && styles.pollOptionMine]}
                              >
                                <View style={[styles.pollBar, { width: `${pct}%` }]} />
                                <View style={styles.pollOptionRow}>
                                  <Text numberOfLines={1} style={styles.pollOptionText}>{opt.text}</Text>
                                  <Text style={styles.pollPct}>{pct}%</Text>
                                </View>
                              </Pressable>
                            );
                          })}
                        </View>
                        <View style={styles.pollFoot}>
                          <Text style={styles.pollFootText}>{pollTotal} vote{pollTotal === 1 ? '' : 's'}{m.poll!.closed ? ' · Closed' : ''}</Text>
                          {canModerate && !m.poll!.closed ? (
                            <Pressable onPress={() => void call({ action: 'poll_close', id: m.id })} hitSlop={6}>
                              <Text style={styles.pollCloseText}>Close poll</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    ) : m.voice ? (
                      <VoiceNotePlayer fileId={m.voice.fileId} durationSec={m.voice.durationSec} />
                    ) : (
                      <RichText text={m.text} mentions={m.mentions} handleToUserId={handleToUserId} colors={colors} styles={styles} />
                    )}

                    {m.reactions && m.reactions.length > 0 ? (
                      <View style={styles.reactionsRow}>
                        {m.reactions.map((r) => {
                          const active = !!user && r.userIds.includes(user.id);
                          return (
                            <Pressable
                              key={r.emoji}
                              disabled={!user}
                              onPress={() => void react(m.id, r.emoji)}
                              style={[styles.reactionChip, active && styles.reactionChipActive]}
                            >
                              <ReactionIcon emoji={r.emoji} size={14} />
                              <Text style={[styles.reactionCount, active && { fontFamily: fonts.extraBold }]}>{r.userIds.length}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}

                    {reactForId === m.id ? (
                      <View style={styles.reactPicker}>
                        {CHAT_REACTIONS.map((emoji) => (
                          <Pressable key={emoji} onPress={() => void react(m.id, emoji)} style={styles.reactPickBtn}>
                            <ReactionIcon emoji={emoji} size={18} />
                          </Pressable>
                        ))}
                      </View>
                    ) : null}

                    <View style={styles.actionsRow}>
                      <Pressable disabled={!user} onPress={() => setReactForId((cur) => (cur === m.id ? null : m.id))}>
                        <Text style={[styles.actionText, !user && { opacity: 0.5 }]}>React</Text>
                      </Pressable>
                      {!isPoll ? (
                        <Pressable disabled={!user} onPress={() => setReplyTo(m)}>
                          <Text style={[styles.actionText, !user && { opacity: 0.5 }]}>Reply</Text>
                        </Pressable>
                      ) : null}
                      {canEdit ? (
                        <Pressable onPress={() => { setEditingId(m.id); setEditText(m.text); }}>
                          <Text style={styles.actionText}>Edit</Text>
                        </Pressable>
                      ) : null}
                      {!mine && user && !reportedIds.has(m.id) ? (
                        <Pressable onPress={() => void report(m.id)}>
                          <Text style={[styles.actionText, { color: colors.crimsonInk }]}>Report</Text>
                        </Pressable>
                      ) : null}
                      {canDelete ? (
                        <Pressable onPress={() => void call({ action: 'delete', id: m.id })}>
                          <Text style={[styles.actionText, { color: colors.crimsonInk }]}>Delete</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {error ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
          {failedSend ? (
            <Pressable disabled={busy} onPress={() => void sendMessage(failedSend.text, failedSend.parentId)}>
              <Text style={styles.errorRetry}>Retry</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => { setError(null); setFailedSend(null); }} hitSlop={6}>
            <CloseIcon size={14} color={colors.muted2} />
          </Pressable>
        </View>
      ) : null}

      {replyTo ? (
        <View style={styles.replyBar}>
          <Text numberOfLines={1} style={styles.replyBarText}>
            Replying to <Text style={{ fontFamily: fonts.bold, color: colors.ink2 }}>@{replyTo.handle}</Text>: {replyTo.text}
          </Text>
          <Pressable onPress={() => setReplyTo(null)} hitSlop={6}>
            <CloseIcon size={14} color={colors.muted2} />
          </Pressable>
        </View>
      ) : null}

      {pollOpen && canModerate ? (
        <View style={styles.pollForm}>
          <TextInput
            value={pollQuestion}
            onChangeText={setPollQuestion}
            maxLength={120}
            placeholder="Poll question"
            placeholderTextColor={colors.muted2}
            style={styles.pollInput}
          />
          {pollOptions.map((opt, i) => (
            <View key={i} style={styles.pollOptionInputRow}>
              <TextInput
                value={opt}
                onChangeText={(v) => setPollOptions((cur) => cur.map((x, j) => (j === i ? v : x)))}
                maxLength={40}
                placeholder={`Option ${i + 1}`}
                placeholderTextColor={colors.muted2}
                style={[styles.pollInput, { flex: 1 }]}
              />
              {pollOptions.length > 2 ? (
                <Pressable onPress={() => setPollOptions((cur) => cur.filter((_, j) => j !== i))} hitSlop={6}>
                  <CloseIcon size={14} color={colors.muted2} />
                </Pressable>
              ) : null}
            </View>
          ))}
          <View style={styles.pollFormActions}>
            {pollOptions.length < 4 ? (
              <Pressable style={styles.pollAddBtn} onPress={() => setPollOptions((cur) => [...cur, ''])}>
                <Text style={styles.pollAddText}>+ Option</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={[styles.pollPostBtn, (busy || !pollQuestion.trim() || pollOptions.filter((o) => o.trim()).length < 2) && styles.btnBusy]}
              disabled={busy || !pollQuestion.trim() || pollOptions.filter((o) => o.trim()).length < 2}
              onPress={() => void postPoll()}
            >
              <Text style={styles.pollPostText}>Post poll</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {!pollOpen && user && !user.isGuest ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickRow}>
          {QUICK_CHATS.map((q) => (
            <Pressable key={q} disabled={busy} onPress={() => void sendMessage(q)} style={styles.quickChip}>
              <Text style={styles.quickChipText}>{q}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.composer}>
        <View style={styles.composerInputWrap}>
          <TextInput
            value={text}
            onChangeText={setText}
            maxLength={300}
            placeholder={user && !user.isGuest ? 'Message the room…' : 'Sign in to chat'}
            placeholderTextColor={colors.muted2}
            editable={!!user && !user.isGuest}
            style={styles.composerInput}
            returnKeyType="send"
            onSubmitEditing={() => void sendMessage(text, replyTo?.id)}
          />
          {recording ? (
            <Pressable style={styles.recStopBtn} onPress={() => void stopVoiceRecording()}>
              <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: '#e03e52' }} />
              <Text style={styles.recStopText}>{recSeconds}s</Text>
            </Pressable>
          ) : (
            <>
              <Pressable
                disabled={!user || user.isGuest}
                onPress={() => { setFabOpen((v) => !v); setStickerOpen(false); }}
                style={[styles.fabBtn, fabOpen && styles.fabBtnOpen]}
                accessibilityLabel={fabOpen ? 'Close chat options' : 'More chat options'}
              >
                {fabOpen ? <CloseIcon size={16} color="#f5f3ee" /> : <Text style={styles.fabBtnText}>+</Text>}
              </Pressable>
              {fabOpen ? (
                <View style={styles.fabMenu}>
                  {canModerate ? (
                    <View style={styles.fabItemRow}>
                      <Text style={styles.fabItemLabel}>Poll</Text>
                      <Pressable
                        style={styles.fabCircle}
                        onPress={() => { setPollOpen((v) => !v); setFabOpen(false); }}
                        accessibilityLabel="Start a poll"
                      >
                        <PollIcon size={20} />
                      </Pressable>
                    </View>
                  ) : null}
                  <View style={styles.fabItemRow}>
                    <Text style={styles.fabItemLabel}>Voice note</Text>
                    <Pressable
                      style={styles.fabCircle}
                      disabled={busy}
                      onPress={() => { setFabOpen(false); void startVoiceRecording(); }}
                      accessibilityLabel="Record voice message"
                    >
                      <MicIcon size={20} />
                    </Pressable>
                  </View>
                  <View style={styles.fabItemRow}>
                    <Text style={styles.fabItemLabel}>Stickers</Text>
                    <Pressable
                      style={styles.fabCircle}
                      onPress={() => setStickerOpen((v) => !v)}
                      accessibilityLabel="Insert sticker"
                    >
                      <ImageIcon size={20} />
                    </Pressable>
                  </View>
                  {stickerOpen ? (
                    <View style={styles.stickerGrid}>
                      {NAIJA_STICKER_IDS.map((id) => (
                        <Pressable
                          key={id}
                          style={styles.stickerBtn}
                          onPress={() => {
                            setText((t) => (t.trim() ? `${t} :${id}:` : `:${id}:`));
                            setStickerOpen(false);
                            setFabOpen(false);
                          }}
                          accessibilityLabel={`Insert sticker ${id}`}
                        >
                          <Image source={{ uri: `${API_BASE}/stickers/naija/${id}.webp` }} style={{ width: 32, height: 32 }} resizeMode="contain" />
                        </Pressable>
                      ))}
                      <Text style={styles.stickerNote}>Naija stickers — insert into your message</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </>
          )}
        </View>
        {text.length > 240 ? <Text style={styles.charCount}>{text.length}/300</Text> : null}
        <Pressable
          style={[styles.sendBtn, (busy || !text.trim()) && styles.btnBusy]}
          disabled={busy || !text.trim()}
          onPress={() => void sendMessage(text, replyTo?.id)}
        >
          {busy ? <ActivityIndicator color="#181715" size="small" /> : <Text style={styles.sendBtnText}>Send</Text>}
        </Pressable>
      </View>
      {isCrew ? null : null}
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, minHeight: 0 },
    btnBusy: { opacity: 0.5 },
    activeNowRow: {
      flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 6,
      borderBottomWidth: 1, borderBottomColor: colors.line,
    },
    activeNowLabel: { color: colors.muted2, fontSize: 11, fontFamily: fonts.bold },
    activeNowHandle: { color: colors.ink2, fontSize: 11, fontFamily: fonts.bold },
    list: { flex: 1 },
    emptyState: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 40 },
    emptyEmoji: { fontSize: 44 },
    emptyTitle: { color: colors.ink, fontSize: 14, fontFamily: fonts.bold, marginTop: 10 },
    emptySub: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular, lineHeight: 17, textAlign: 'center', marginTop: 4, maxWidth: 260 },
    dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
    dividerLine: { flex: 1, height: 1, backgroundColor: 'rgba(245,184,0,0.5)' },
    dividerText: { color: colors.goldInk, fontSize: 10, fontFamily: fonts.extraBold, textTransform: 'uppercase', letterSpacing: 0.6 },
    msgRow: { flexDirection: 'row', gap: 10 },
    avatarCol: { width: 32, flexShrink: 0 },
    avatarFallback: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.rail, alignItems: 'center', justifyContent: 'center' },
    avatarFallbackText: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
    msgHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
    msgHandle: { color: colors.ink2, fontSize: 13, fontFamily: fonts.bold, flexShrink: 1 },
    crewBadge: {
      color: colors.goldInk, fontSize: 9.5, fontFamily: fonts.extraBold,
      backgroundColor: 'rgba(245,184,0,0.15)', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, overflow: 'hidden',
    },
    msgTime: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.regular },
    editedLabel: { color: colors.muted2, fontSize: 10, fontFamily: fonts.regular, fontStyle: 'italic' },
    replyQuote: {
      marginBottom: 4, borderLeftWidth: 2, borderLeftColor: colors.gold,
      backgroundColor: colors.rail, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
    },
    replyQuoteText: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular },
    msgText: { color: colors.ink2, fontSize: 14, fontFamily: fonts.regular, lineHeight: 20 },
    mentionChip: { backgroundColor: 'rgba(245,184,0,0.3)', color: colors.ink, fontFamily: fonts.bold },
    pollBox: { marginTop: 4, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.rail, padding: 10 },
    pollQuestion: { color: colors.ink, fontSize: 13, fontFamily: fonts.bold },
    pollOption: { borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 9, overflow: 'hidden' },
    pollOptionMine: { borderColor: colors.gold, backgroundColor: 'rgba(245,184,0,0.1)' },
    pollBar: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(245,184,0,0.2)' },
    pollOptionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    pollOptionText: { color: colors.ink2, fontSize: 12, fontFamily: fonts.bold, flex: 1 },
    pollPct: { color: colors.muted, fontSize: 12, fontFamily: fonts.regular },
    pollFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
    pollFootText: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.regular },
    pollCloseText: { color: colors.muted, fontSize: 10.5, fontFamily: fonts.bold },
    voiceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
    voicePlayBtn: { width: 32, height: 32, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    voicePlayText: { color: colors.ink2, fontSize: 13 },
    voiceTime: { color: colors.muted2, fontSize: 10.5, fontFamily: fonts.regular },
    voiceRates: { flexDirection: 'row', gap: 4 },
    rateBtn: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
    rateBtnActive: { backgroundColor: colors.rail },
    rateText: { color: colors.muted2, fontSize: 10, fontFamily: fonts.bold },
    rateTextActive: { color: colors.ink },
    reactionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 6 },
    reactionChip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 8, paddingVertical: 3 },
    reactionChipActive: { borderColor: colors.gold, backgroundColor: 'rgba(245,184,0,0.15)' },
    reactionEmoji: { fontSize: 12 },
    reactionCount: { color: colors.ink2, fontSize: 11, fontFamily: fonts.regular },
    reactPicker: { flexDirection: 'row', gap: 2, marginTop: 6 },
    reactPickBtn: { paddingHorizontal: 7, paddingVertical: 5, borderRadius: 8, backgroundColor: colors.rail },
    reactPickEmoji: { fontSize: 16 },
    actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6, alignItems: 'center' },
    actionText: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold, backgroundColor: colors.rail, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
    editRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
    editInput: { flex: 1, minHeight: 34, borderRadius: 8, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail, paddingHorizontal: 10, color: colors.ink, fontSize: 13, fontFamily: fonts.regular },
    editSaveBtn: { backgroundColor: colors.gold, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
    editSaveText: { color: '#181715', fontSize: 11, fontFamily: fonts.extraBold },
    editCancelText: { color: colors.muted, fontSize: 11, fontFamily: fonts.bold, paddingHorizontal: 4 },
    errorBanner: {
      flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginBottom: 8,
      borderRadius: 10, borderWidth: 1, borderColor: 'rgba(224,62,82,0.3)',
      backgroundColor: 'rgba(224,62,82,0.1)', paddingHorizontal: 12, paddingVertical: 8,
    },
    errorText: { color: colors.crimsonInk, fontSize: 12, fontFamily: fonts.bold, flex: 1 },
    errorRetry: { color: colors.crimsonInk, fontSize: 12, fontFamily: fonts.extraBold, textDecorationLine: 'underline' },
    errorDismiss: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold, paddingHorizontal: 2 },
    replyBar: {
      flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 6,
      borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.rail,
    },
    replyBarText: { color: colors.muted, fontSize: 11, fontFamily: fonts.regular, flex: 1 },
    replyCancel: { color: colors.muted, fontSize: 12, fontFamily: fonts.bold },
    pollForm: { gap: 6, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line },
    pollInput: { minHeight: 38, borderRadius: 8, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail, paddingHorizontal: 10, color: colors.ink, fontSize: 13, fontFamily: fonts.regular },
    pollOptionInputRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    pollRemove: { color: colors.crimsonInk, fontSize: 13, fontFamily: fonts.bold, paddingHorizontal: 4 },
    pollFormActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    pollAddBtn: { minHeight: 38, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center' },
    pollAddText: { color: colors.muted, fontSize: 11.5, fontFamily: fonts.bold },
    pollPostBtn: { marginLeft: 'auto', minHeight: 38, paddingHorizontal: 14, borderRadius: 8, backgroundColor: colors.gold, borderBottomWidth: 3, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center' },
    pollPostText: { color: '#181715', fontSize: 12.5, fontFamily: fonts.extraBold },
    quickRow: { flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingTop: 8 },
    quickChip: { borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 6 },
    quickChipText: { color: colors.ink2, fontSize: 11.5, fontFamily: fonts.bold },
    composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface },
    composerInputWrap: { flex: 1, position: 'relative' },
    composerInput: { minHeight: 44, width: '100%', borderRadius: 999, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.rail, paddingHorizontal: 16, paddingRight: 52, color: colors.ink, fontSize: 13.5, fontFamily: fonts.regular },
    recStopBtn: { position: 'absolute', right: 4, top: 4, minHeight: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: 'rgba(224,62,82,0.12)', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
    recStopText: { color: colors.crimsonInk, fontSize: 11, fontFamily: fonts.extraBold },
    fabBtn: { position: 'absolute', right: 4, top: 4, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
    fabBtnOpen: { backgroundColor: colors.goldInk },
    fabBtnText: { color: '#fff', fontSize: 16, fontFamily: fonts.bold, lineHeight: 18 },
    fabMenu: { position: 'absolute', right: 0, bottom: 48, zIndex: 30, gap: 8, alignItems: 'flex-end' },
    fabItemRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    fabItemLabel: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineStrong, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, color: colors.ink2, fontSize: 10.5, fontFamily: fonts.bold },
    fabCircle: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    fabCircleText: { fontSize: 16 },
    stickerGrid: {
      width: 228, maxHeight: 300, flexDirection: 'row', flexWrap: 'wrap', gap: 4,
      backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineStrong, borderRadius: 12, padding: 8,
    },
    stickerBtn: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    stickerNote: { color: colors.muted2, fontSize: 10, fontFamily: fonts.regular, paddingHorizontal: 4, paddingTop: 2, width: '100%' },
    charCount: { color: colors.muted2, fontSize: 10, fontFamily: fonts.regular, alignSelf: 'center' },
    sendBtn: { minHeight: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: colors.gold, borderBottomWidth: 3, borderBottomColor: colors.goldEdge, alignItems: 'center', justifyContent: 'center' },
    sendBtnText: { color: '#181715', fontSize: 12.5, fontFamily: fonts.extraBold },
  });
}
