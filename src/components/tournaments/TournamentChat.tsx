"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CHAT_REACTIONS,
  CHAT_EDIT_WINDOW_MS,
  NAIJA_STICKER_IDS,
  QUICK_CHATS,
  formatRelativeAge,
  type TournamentChatItem,
} from "@/lib/tournaments";
import { playGameSound } from "@/lib/soundEffects";
import { openAuthModal } from "../AppShell";
import { useAuth } from "../AuthProvider";
import { PlayerAvatar } from "../PlayerAvatar";
import { CountryFlag } from "../CountryFlag";

/* Convert a Blob to a base64 string (without the data: URI prefix). */
const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const s = String(fr.result);
      resolve(s.includes(",") ? s.split(",")[1] : s);
    };
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });

/* ------------------------------------------------------------------ */
/* Koala emotes: tiny inline SVGs, whitelist-rendered from shortcodes  */
/* ------------------------------------------------------------------ */

function KoalaEmote({ kind }: { kind: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="mx-0.5 inline-block h-[1.2em] w-[1.2em] align-[-0.28em]"
      aria-label={kind}
      role="img"
    >
      <circle cx="5" cy="7" r="4" fill="#9aa3a8" />
      <circle cx="19" cy="7" r="4" fill="#9aa3a8" />
      <circle cx="5" cy="7" r="2" fill="#e8b7c2" />
      <circle cx="19" cy="7" r="2" fill="#e8b7c2" />
      <ellipse cx="12" cy="13" r="7.5" fill="#cfd4d8" />
      <ellipse cx="12" cy="14.5" rx="2.2" ry="3" fill="#4a4f54" />
      {kind === "koala-love" ? (
        <>
          <path d="M6.5 11.5c-1.2-1.2-3-.4-3 1 0 1.2 1.5 2.2 3 3 1.5-.8 3-1.8 3-3 0-1.4-1.8-2.2-3-1z" fill="#d64545" transform="translate(0.6,-1.2) scale(0.9)" />
          <path d="M17.5 11.5c-1.2-1.2-3-.4-3 1 0 1.2 1.5 2.2 3 3 1.5-.8 3-1.8 3-3 0-1.4-1.8-2.2-3-1z" fill="#d64545" transform="translate(-0.6,-1.2) scale(0.9)" />
        </>
      ) : kind === "koala-cool" ? (
        <>
          <rect x="4.5" y="9.5" width="6" height="3" rx="1.4" fill="#22252a" />
          <rect x="13.5" y="9.5" width="6" height="3" rx="1.4" fill="#22252a" />
        </>
      ) : (
        <>
          <path d="M6 11.5c.8-.8 1.7-.8 2.5 0" stroke="#4a4f54" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          <path d="M15.5 11.5c.8-.8 1.7-.8 2.5 0" stroke="#4a4f54" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        </>
      )}
      {kind === "koala-party" ? (
        <path d="M12 1.5 15 6.5H9z" fill="#e8b93e" />
      ) : (
        <path d="M9.5 18.5c1.5 1.2 3.5 1.2 5 0" stroke="#4a4f54" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
}

const EMOTE_KINDS = new Set(["koala-happy", "koala-love", "koala-cool", "koala-party"]);

/* One-color composer icons: sticker picker and voice note. */
function StickerIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-4.5-4.5L6 21" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" x2="12" y1="19" y2="22" />
      <line x1="8" x2="16" y1="22" y2="22" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

function PollIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M5 20v-6" />
      <path d="M12 20V6" />
      <path d="M19 20v-9" />
    </svg>
  );
}

function RichText({
  text,
  mentions,
  handleToUserId,
}: {
  text: string;
  mentions?: string[];
  handleToUserId: Map<string, string>;
}) {
  const parts = text.split(/(@[A-Za-z0-9_]{2,20}|:[a-z0-9-]+:)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("@")) {
          const uid = handleToUserId.get(part.slice(1).toLowerCase());
          if (uid && mentions?.includes(uid)) {
            return (
              <span
                key={i}
                className="rounded bg-gold/30 px-0.5 font-semibold text-ink"
              >
                {part}
              </span>
            );
          }
          return <span key={i}>{part}</span>;
        }
        if (part.startsWith(":") && part.endsWith(":")) {
          const kind = part.slice(1, -1);
          if (EMOTE_KINDS.has(kind)) return <KoalaEmote key={i} kind={kind} />;
          if ((NAIJA_STICKER_IDS as readonly string[]).includes(kind)) {
            return (
              <img
                key={i}
                src={`/stickers/naija/${kind}.webp`}
                alt={kind}
                title={kind}
                className="mx-0.5 inline-block h-[1.4em] w-[1.4em] align-[-0.28em]"
              />
            );
          }
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Voice note player (WhatsApp-style): play, pause, speed control.    */
/* ------------------------------------------------------------------ */

function VoiceNotePlayer({
  fileId,
  durationSec,
}: {
  fileId: string;
  durationSec: number;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [rate, setRate] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onTime = () => setElapsed(el.currentTime);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => setPlaying(false);
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    el.addEventListener("ended", onEnded);
    return () => {
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("ended", onEnded);
    };
  }, []);

  const toggle = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) void el.play();
    else el.pause();
  };

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause voice message" : "Play voice message"}
        className="shrink-0 cursor-pointer rounded-[8px] border border-line bg-surface px-2 text-[13px]"
      >
        {playing ? "⏸" : "▶"}
      </button>
      <audio ref={audioRef} src={`/api/voice/${fileId}`} preload="metadata" />
      <span className="text-[10.5px] tabular-nums text-muted-2">
        {Math.floor(elapsed)}s / {durationSec}s
      </span>
      <span className="flex gap-1">
        {[1, 1.5, 2].map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => {
              if (audioRef.current) audioRef.current.playbackRate = r;
              setRate(r);
            }}
            className={`cursor-pointer rounded-[6px] px-1 text-[10px] font-semibold ${
              rate === r ? "bg-rail text-ink" : "text-muted-2"
            }`}
          >
            {r}×
          </button>
        ))}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */

export function TournamentChat({
  slug,
  messages,
  isCrew = false,
  canModerate = false,
  onChanged,
  onUnreadChange,
}: {
  slug: string;
  messages: TournamentChatItem[];
  isCrew?: boolean;
  /** Host/director: server-side permission for delete-any, polls. */
  canModerate?: boolean;
  onChanged: () => void;
  onUnreadChange?: (mentionCount: number) => void;
}) {
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<TournamentChatItem | null>(null);
  const [reactForId, setReactForId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [reportedIds, setReportedIds] = useState<Set<string>>(new Set());
  const [failedSend, setFailedSend] = useState<{ text: string; parentId?: string } | null>(null);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recStartRef = useRef(0);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  const [lastReadAt, setLastReadAt] = useState<number>(() => {
    if (typeof window === "undefined") return 0;
    try {
      return Number(window.localStorage.getItem(`koala-chat-lastread-${slug}`) ?? 0) || 0;
    } catch {
      return 0;
    }
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const stickRef = useRef(true);
  const lastSeenIdRef = useRef<string | null>(null);

  const stopVoiceRecording = () => {
    mediaRecorderRef.current?.stop();
  };

  // Voice recording timer + 1-minute cap.
  useEffect(() => {
    if (!recording) return;
    const iv = setInterval(() => {
      const elapsed = Math.floor((Date.now() - recStartRef.current) / 1000);
      setRecSeconds(elapsed);
      if (elapsed >= 60) stopVoiceRecording();
    }, 250);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording]);

  const visible = useMemo(() => [...messages].slice(-120), [messages]);
  const handleToUserId = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of visible) if (m.userId) map.set(m.handle.toLowerCase(), m.userId);
    return map;
  }, [visible]);

  const lastId = visible[visible.length - 1]?.id ?? null;
  const newest = visible[visible.length - 1];

  const markRead = () => {
    const now = Date.now();
    setLastReadAt((prev) => {
      if (now <= prev) return prev;
      try {
        window.localStorage.setItem(`koala-chat-lastread-${slug}`, String(now));
      } catch {
        // ignore storage errors
      }
      return now;
    });
  };

  // Sound cue + stick-to-bottom autoscroll + read marking on new messages.
  useEffect(() => {
    if (!lastId) return;
    const firstMount = lastSeenIdRef.current === null;
    const changed = lastSeenIdRef.current !== lastId;
    lastSeenIdRef.current = lastId;
    if (firstMount || !changed) return;
    if (newest && user && newest.userId !== user.id) playGameSound("chat");
    if (stickRef.current) {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
      markRead();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId]);

  // Mention badge for the room's Chat tab.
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

  const call = async (body: Record<string, unknown>): Promise<boolean> => {
    setError(null);
    try {
      const res = await fetch(`/api/tournaments/${slug}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        if (res.status === 401) {
          setError("Your session expired. Sign in again to chat.");
          openAuthModal("signin");
        } else {
          setError(data.error ?? "Could not send that message.");
        }
        return false;
      }
      onChanged();
      return true;
    } catch {
      setError("Network error — message not sent.");
      return false;
    }
  };

  const sendMessage = async (content: string, parentId?: string) => {
    const clean = content.trim();
    if (!clean || busy) return;
    if (!user) {
      openAuthModal("signin");
      return;
    }
    setBusy(true);
    const ok = await call(
      parentId ? { text: clean, parentId } : { text: clean },
    );
    setBusy(false);
    if (ok) {
      setText("");
      setReplyTo(null);
      setFailedSend(null);
      stickRef.current = true;
    } else {
      setFailedSend({ text: clean, parentId });
    }
  };

  const startVoiceRecording = async () => {
    if (!user || recording || busy) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      mediaRecorderRef.current = rec;
      audioChunksRef.current = [];
      rec.ondataavailable = (e: BlobEvent) => {
        if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(audioChunksRef.current, { type: rec.mimeType || "audio/webm" });
        const base64 = await blobToBase64(blob);
        const durationSec = Math.max(1, Math.round((Date.now() - recStartRef.current) / 1000));
        if (durationSec > 60) return; // max 1 minute
        await sendVoiceNote(base64, durationSec);
      };
      recStartRef.current = Date.now();
      rec.start();
      setRecording(true);
    } catch {
      setError("Microphone unavailable.");
    }
  };

  const sendVoiceNote = async (audioBase64: string, durationSec: number) => {
    if (!user) {
      openAuthModal("signin");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/tournaments/${slug}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "voice", audio: audioBase64, durationSec }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        if (res.status === 401) {
          setError("Your session expired. Sign in again to chat.");
          openAuthModal("signin");
        } else {
          setError(data.error ?? "Could not send that message.");
        }
        return;
      }
      onChanged();
    } catch {
      setError("Network error — voice message not sent.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    await call({ action: "delete", id });
  };

  const react = async (id: string, emoji: string) => {
    setReactForId(null);
    await call({ action: "react", id, emoji });
  };

  const saveEdit = async (id: string) => {
    if (await call({ action: "edit", id, text: editText })) {
      setEditingId(null);
      setEditText("");
    }
  };

  const report = async (id: string) => {
    if (await call({ action: "report", id })) {
      setReportedIds((prev) => new Set(prev).add(id));
    }
  };

  const postPoll = async () => {
    const ok = await call({
      action: "poll_create",
      question: pollQuestion,
      options: pollOptions,
    });
    if (ok) {
      setPollOpen(false);
      setPollQuestion("");
      setPollOptions(["", ""]);
    }
  };

  const firstUnreadIdx = visible.findIndex(
    (m) => m.createdAt > lastReadAt && m.userId !== user?.id,
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {activeNow.length > 1 && (
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-line px-4 py-1.5 text-[11px] text-muted-2">
          <span className="shrink-0 font-semibold">Active now</span>
          {activeNow.map((h) => (
            <span key={h} className="shrink-0 font-semibold text-ink-2">
              @{h}
            </span>
          ))}
        </div>
      )}
      <div
        ref={scrollRef}
        onScroll={() => {
          const el = scrollRef.current;
          if (!el) return;
          stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
          if (stickRef.current) markRead();
        }}
        className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-3 max-lg:max-h-[320px]"
      >
        {visible.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 py-10 text-center">
            <span className="text-[52px] leading-none">
              <KoalaEmote kind="koala-happy" />
            </span>
            <p className="mt-3 text-[14px] font-bold text-ink">Say hello to the room</p>
            <p className="mt-1 max-w-[260px] text-[12px] leading-relaxed text-muted">
              Pairings and results still appear in the room feed. Be the first to break the ice
              below.
            </p>
          </div>
        ) : (
          visible.map((m, i) => {
            const prev = visible[i - 1];
            const grouped =
              !!prev &&
              prev.userId !== undefined &&
              prev.userId === m.userId &&
              !m.replyTo &&
              m.kind !== "poll" &&
              prev.kind !== "poll" &&
              m.createdAt - prev.createdAt < 120_000;
            const mine = user?.id !== undefined && m.userId === user.id;
            const canDelete = mine || canModerate;
            const canEdit =
              mine &&
              Date.now() - m.createdAt < CHAT_EDIT_WINDOW_MS &&
              m.kind !== "poll" &&
              !m.voice;
            const showDivider = i === firstUnreadIdx && lastReadAt > 0;
            const isPoll = m.kind === "poll" && m.poll;
            const pollTotal = isPoll
              ? Object.keys(m.poll!.votes).length
              : 0;
            return (
              <div key={m.id}>
                {showDivider && (
                  <div className="flex items-center gap-2 py-1 text-[10px] font-bold tracking-wide text-gold-ink uppercase">
                    <span className="h-px flex-1 bg-gold/50" />
                    New messages
                    <span className="h-px flex-1 bg-gold/50" />
                  </div>
                )}
                <div className={`group flex gap-2 ${grouped ? "" : "pt-1.5"}`}>
                  <div className="w-7 shrink-0">
                    {!grouped &&
                      (m.userId ? (
                        <PlayerAvatar src={m.avatarUrl} name={m.name || m.handle} size={28} />
                      ) : (
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-rail text-[11px] font-bold text-muted">
                          {m.handle.slice(0, 1).toUpperCase()}
                        </span>
                      ))}
                  </div>
                  <div className="min-w-0 flex-1">
                    {!grouped && (
                      <div className="flex flex-wrap items-baseline gap-x-1.5">
                        <span
                          className={`text-[12px] font-bold ${m.isCrew ? "text-gold-ink" : "text-ink-2"}`}
                        >
                          @{m.handle}
                        </span>
                        {m.isCrew && (
                          <span className="rounded-full bg-gold/15 px-1.5 py-px text-[9.5px] font-bold text-gold-ink">
                            Director
                          </span>
                        )}
                        {m.countryCode && (
                          <span className="hidden min-[480px]:inline-flex">
                            <CountryFlag code={m.countryCode} className="h-3 w-4 shrink-0" />
                          </span>
                        )}
                        <span
                          className="text-[10.5px] tabular-nums text-muted-2"
                          title={new Date(m.createdAt).toLocaleString()}
                        >
                          {formatRelativeAge(m.createdAt)}
                        </span>
                        {m.editedAt && (
                          <span className="text-[10px] text-muted-2 italic">edited</span>
                        )}
                      </div>
                    )}
                    {m.replyTo && (
                      <div className="mb-1 rounded-[8px] border-l-2 border-gold bg-rail px-2 py-1 text-[11px] text-muted">
                        <span className="font-semibold text-ink-2">@{m.replyTo.handle}</span>{" "}
                        <span className={m.replyTo.text === "Message deleted" ? "italic" : ""}>
                          {m.replyTo.text}
                        </span>
                      </div>
                    )}
                    {editingId === m.id ? (
                      <div className="mt-1 flex items-center gap-1.5">
                        <input
                          value={editText}
                          autoFocus
                          maxLength={300}
                          onChange={(e) => setEditText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void saveEdit(m.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          className="min-h-[34px] min-w-0 flex-1 rounded-[8px] border border-line-strong bg-rail px-2.5 text-[13px] text-ink focus:border-gold focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void saveEdit(m.id)}
                          className="koala-btn-amber shrink-0 cursor-pointer rounded-[8px] px-2.5 py-1.5 text-[11px] font-extrabold"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="shrink-0 cursor-pointer px-1.5 py-1.5 text-[11px] font-semibold text-muted"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : isPoll ? (
                      <div className="mt-1 rounded-[10px] border border-line bg-rail/60 p-2.5">
                        <p className="text-[13px] font-bold text-ink">
                          <RichText text={m.text} mentions={m.mentions} handleToUserId={handleToUserId} />
                        </p>
                        <div className="mt-2 space-y-1.5">
                          {m.poll!.options.map((opt) => {
                            const count = Object.values(m.poll!.votes).filter(
                              (v) => v === opt.id,
                            ).length;
                            const pct = pollTotal > 0 ? Math.round((count / pollTotal) * 100) : 0;
                            const mine2 = user && m.poll!.votes[user.id] === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={!user || !!m.poll!.closed}
                                onClick={() =>
                                  void call({ action: "poll_vote", id: m.id, optionId: opt.id })
                                }
                                className={`relative w-full cursor-pointer overflow-hidden rounded-[8px] border px-2.5 py-1.5 text-left text-[12px] font-semibold transition disabled:cursor-default ${
                                  mine2
                                    ? "border-gold bg-gold/10 text-ink"
                                    : "border-line bg-surface text-ink-2 hover:border-line-strong"
                                }`}
                              >
                                <span
                                  className="absolute inset-y-0 left-0 bg-gold/20"
                                  style={{ width: `${pct}%` }}
                                  aria-hidden="true"
                                />
                                <span className="relative flex items-center justify-between gap-2">
                                  <span className="truncate">{opt.text}</span>
                                  <span className="shrink-0 tabular-nums text-muted">{pct}%</span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-muted-2">
                          <span>
                            {pollTotal} vote{pollTotal === 1 ? "" : "s"}
                            {m.poll!.closed ? " · Closed" : ""}
                          </span>
                          {canModerate && !m.poll!.closed && (
                            <button
                              type="button"
                              onClick={() => void call({ action: "poll_close", id: m.id })}
                              className="cursor-pointer font-semibold hover:text-ink"
                            >
                              Close poll
                            </button>
                          )}
                        </div>
                      </div>
                    ) : m.voice ? (
                      <div className="mt-0.5">
                        <VoiceNotePlayer
                          fileId={m.voice.fileId}
                          durationSec={m.voice.durationSec}
                        />
                      </div>
                    ) : (
                      <p className="mt-0.5 text-[13px] leading-snug break-words text-ink-2">
                        <RichText text={m.text} mentions={m.mentions} handleToUserId={handleToUserId} />
                      </p>
                    )}
                    {m.reactions && m.reactions.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {m.reactions.map((r) => (
                          <button
                            key={r.emoji}
                            type="button"
                            disabled={!user}
                            onClick={() => void react(m.id, r.emoji)}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] transition ${
                              user && r.userIds.includes(user.id)
                                ? "border-gold bg-gold/15 font-bold text-ink"
                                : "border-line bg-surface text-ink-2 hover:border-line-strong"
                            }`}
                          >
                            <span aria-hidden="true">{r.emoji}</span>
                            <span className="tabular-nums">{r.userIds.length}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {reactForId === m.id && (
                      <div className="mt-1 flex gap-0.5">
                        {CHAT_REACTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            aria-label={`React ${emoji}`}
                            onClick={() => void react(m.id, emoji)}
                            className="cursor-pointer rounded-[8px] px-1.5 py-1 text-[15px] transition hover:bg-rail"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="mt-0.5 flex items-center gap-2 text-[10.5px] font-semibold text-muted-2 opacity-100 transition lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100">
                      <button
                        type="button"
                        disabled={!user}
                        onClick={() => setReactForId((cur) => (cur === m.id ? null : m.id))}
                        className="cursor-pointer hover:text-ink disabled:cursor-default"
                      >
                        React
                      </button>
                      {!isPoll && (
                        <button
                          type="button"
                          disabled={!user}
                          onClick={() => {
                            setReplyTo(m);
                            inputRef.current?.focus();
                          }}
                          className="cursor-pointer hover:text-ink disabled:cursor-default"
                        >
                          Reply
                        </button>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(m.id);
                            setEditText(m.text);
                          }}
                          className="cursor-pointer hover:text-ink"
                        >
                          Edit
                        </button>
                      )}
                      {!mine && user && !reportedIds.has(m.id) && (
                        <button
                          type="button"
                          onClick={() => void report(m.id)}
                          className="cursor-pointer hover:text-crimson-ink"
                        >
                          Report
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          aria-label="Delete message"
                          onClick={() => void remove(m.id)}
                          className="cursor-pointer hover:text-crimson-ink"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
      {error && (
        <div
          role="alert"
          className="mx-3 mb-2 flex shrink-0 items-center gap-2 rounded-[10px] border border-crimson/30 bg-crimson/10 px-3 py-2 text-[12px] font-semibold text-crimson-ink"
        >
          <span className="min-w-0 flex-1">{error}</span>
          {failedSend && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void sendMessage(failedSend.text, failedSend.parentId)}
              className="shrink-0 cursor-pointer font-extrabold underline underline-offset-2 disabled:opacity-50"
            >
              Retry
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => {
              setError(null);
              setFailedSend(null);
            }}
            className="shrink-0 cursor-pointer font-bold"
          >
            ✕
          </button>
        </div>
      )}
      {replyTo && (
        <div className="flex shrink-0 items-center gap-2 border-t border-line bg-rail/60 px-3 py-1.5 text-[11px] text-muted">
          <span className="min-w-0 flex-1 truncate">
            Replying to <span className="font-semibold text-ink-2">@{replyTo.handle}</span>:{" "}
            {replyTo.text}
          </span>
          <button
            type="button"
            aria-label="Cancel reply"
            onClick={() => setReplyTo(null)}
            className="shrink-0 cursor-pointer font-bold hover:text-ink"
          >
            ✕
          </button>
        </div>
      )}
      {pollOpen && canModerate && (
        <div className="shrink-0 space-y-1.5 border-t border-line px-3 py-2.5">
          <input
            value={pollQuestion}
            onChange={(e) => setPollQuestion(e.target.value)}
            maxLength={120}
            placeholder="Poll question"
            aria-label="Poll question"
            className="min-h-[38px] w-full rounded-[8px] border border-line-strong bg-rail px-3 text-[13px] text-ink placeholder:text-muted-2 focus:border-gold focus:outline-none"
          />
          {pollOptions.map((opt, i) => (
            <div key={i} className="flex gap-1.5">
              <input
                value={opt}
                onChange={(e) =>
                  setPollOptions((cur) => cur.map((v, j) => (j === i ? e.target.value : v)))
                }
                maxLength={40}
                placeholder={`Option ${i + 1}`}
                aria-label={`Poll option ${i + 1}`}
                className="min-h-[38px] min-w-0 flex-1 rounded-[8px] border border-line-strong bg-rail px-3 text-[13px] text-ink placeholder:text-muted-2 focus:border-gold focus:outline-none"
              />
              {pollOptions.length > 2 && (
                <button
                  type="button"
                  aria-label={`Remove option ${i + 1}`}
                  onClick={() => setPollOptions((cur) => cur.filter((_, j) => j !== i))}
                  className="shrink-0 cursor-pointer px-2 font-bold text-muted hover:text-crimson-ink"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
          <div className="flex gap-1.5">
            {pollOptions.length < 4 && (
              <button
                type="button"
                onClick={() => setPollOptions((cur) => [...cur, ""])}
                className="cursor-pointer rounded-[8px] border border-dashed border-line-strong px-2.5 py-1.5 text-[11.5px] font-bold text-muted hover:text-ink"
              >
                + Option
              </button>
            )}
            <button
              type="button"
              disabled={busy || !pollQuestion.trim() || pollOptions.filter((o) => o.trim()).length < 2}
              onClick={() => void postPoll()}
              className="koala-btn-amber ml-auto min-h-[38px] cursor-pointer rounded-[8px] px-4 text-[12.5px] font-extrabold disabled:opacity-50"
            >
              Post poll
            </button>
          </div>
        </div>
      )}
      {!pollOpen && (
        <div className="flex shrink-0 gap-1.5 overflow-x-auto px-3 pt-2 [scrollbar-width:none]">
          {QUICK_CHATS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={busy || !user}
              onClick={() => void sendMessage(q)}
              className="shrink-0 cursor-pointer rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-ink-2 transition hover:border-gold hover:text-ink disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      )}
      <form
        className="flex shrink-0 items-center gap-2 border-t border-line px-3 py-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(text, replyTo?.id);
        }}
      >
        <div className="relative min-w-0 flex-1">
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={300}
            placeholder={user ? "Message the room…" : "Sign in to chat"}
            aria-label="Message the room"
            className={`min-h-[40px] w-full rounded-[10px] border border-line-strong bg-rail pl-3 text-[13px] text-ink placeholder:text-muted-2 focus:border-gold focus:outline-none ${
              recording ? "pr-[100px]" : "pr-[52px]"
            }`}
          />
          {recording ? (
            <button
              type="button"
              aria-label="Stop voice recording"
              onClick={stopVoiceRecording}
              className="absolute top-1/2 right-1 flex h-8 -translate-y-1/2 cursor-pointer items-center rounded-full bg-crimson/10 px-2.5 text-crimson-ink transition hover:bg-crimson/20"
            >
              <span className="text-[11px] font-extrabold tabular-nums">●{recSeconds}s</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                aria-label={fabOpen ? "Close chat options" : "More chat options"}
                aria-expanded={fabOpen}
                disabled={!user}
                onClick={() => {
                  setFabOpen((v) => !v);
                  setStickerOpen(false);
                }}
                className={`absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-white shadow-sm transition disabled:opacity-50 ${
                  fabOpen ? "rotate-45 bg-gold-ink" : "bg-ink hover:bg-ink-2"
                }`}
              >
                <PlusIcon />
              </button>
              {fabOpen && (
                <div className="absolute right-1 bottom-full z-20 mb-2 flex flex-col items-end gap-2">
                  {canModerate && (
                    <div
                      className="animate-fab-rise flex items-center gap-2"
                      style={{ animationDelay: "80ms" }}
                    >
                      <span className="rounded-full border border-line-strong bg-surface px-2 py-1 text-[10.5px] font-bold text-ink-2 shadow-sm">
                        Poll
                      </span>
                      <button
                        type="button"
                        aria-label="Start a poll"
                        aria-expanded={pollOpen}
                        onClick={() => {
                          setPollOpen((v) => !v);
                          setFabOpen(false);
                        }}
                        className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border shadow-md transition ${
                          pollOpen
                            ? "border-gold bg-gold/15 text-gold-ink"
                            : "border-line-strong bg-surface text-ink-2 hover:text-ink"
                        }`}
                      >
                        <PollIcon />
                      </button>
                    </div>
                  )}
                  <div
                    className="animate-fab-rise flex items-center gap-2"
                    style={{ animationDelay: "40ms" }}
                  >
                    <span className="rounded-full border border-line-strong bg-surface px-2 py-1 text-[10.5px] font-bold text-ink-2 shadow-sm">
                      Voice note
                    </span>
                    <button
                      type="button"
                      aria-label="Record voice message"
                      disabled={!user || busy}
                      onClick={() => {
                        setFabOpen(false);
                        void startVoiceRecording();
                      }}
                      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-line-strong bg-surface text-ink-2 shadow-md transition hover:text-ink disabled:opacity-50"
                    >
                      <MicIcon />
                    </button>
                  </div>
                  <div
                    className="animate-fab-rise flex items-center gap-2"
                    style={{ animationDelay: "0ms" }}
                  >
                    <span className="rounded-full border border-line-strong bg-surface px-2 py-1 text-[10.5px] font-bold text-ink-2 shadow-sm">
                      Stickers
                    </span>
                    <button
                      type="button"
                      aria-label="Insert Nigerian sticker"
                      aria-expanded={stickerOpen}
                      disabled={!user}
                      onClick={() => setStickerOpen((v) => !v)}
                      className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border shadow-md transition disabled:opacity-50 ${
                        stickerOpen
                          ? "border-gold bg-gold/15 text-gold-ink"
                          : "border-line-strong bg-surface text-ink-2 hover:text-ink"
                      }`}
                    >
                      <StickerIcon />
                    </button>
                  </div>
                  {stickerOpen && (
                    <span className="absolute right-0 bottom-full z-20 mb-2 grid w-[196px] grid-cols-4 gap-1 rounded-[12px] border border-line-strong bg-surface p-2 shadow-xl max-h-[280px] overflow-y-auto">
                      {NAIJA_STICKER_IDS.map((id) => (
                        <button
                          key={id}
                          type="button"
                          aria-label={`Insert sticker ${id}`}
                          title={id}
                          onClick={() => {
                            setText((t) => (t.trim() ? `${t} :${id}:` : `:${id}:`));
                            setStickerOpen(false);
                            setFabOpen(false);
                            inputRef.current?.focus();
                          }}
                          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[10px] transition hover:bg-rail"
                        >
                          <img src={`/stickers/naija/${id}.webp`} alt={id} className="h-8 w-8" />
                        </button>
                      ))}
                      <span className="col-span-4 px-1 pt-0.5 text-[10px] leading-relaxed text-muted-2">
                        Naija stickers — insert into your message
                      </span>
                    </span>
                  )}
                </div>
              )}
            </>
          )}
        </div>
        {text.length > 240 && (
          <span className="shrink-0 text-[10px] tabular-nums text-muted-2">{text.length}/300</span>
        )}
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="koala-btn-amber min-h-[40px] shrink-0 cursor-pointer rounded-[10px] px-4 text-[12.5px] font-extrabold disabled:opacity-40"
        >
          Send
        </button>
      </form>
    </div>
  );
}
