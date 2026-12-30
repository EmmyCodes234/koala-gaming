"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell, openAuthModal } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import type { ClubMemberRecord, ClubRoomSnapshot, ClubAccent } from "@/server/clubStore";

type ClubTournament = {
  id: string;
  slug: string;
  name: string;
  status: string;
  startsAt: number;
  totalRounds: number;
  currentRound: number;
};

const ACCENTS: Record<ClubAccent, { ring: string; soft: string; text: string; badge: string; glow: string }> = {
  gold: { ring: "ring-gold/30", soft: "bg-gold/10", text: "text-gold-ink", badge: "bg-gold/15 text-gold-ink", glow: "from-gold/18 via-gold/5 to-transparent" },
  emerald: { ring: "ring-emerald/30", soft: "bg-emerald/10", text: "text-emerald-ink", badge: "bg-emerald/15 text-emerald-ink", glow: "from-emerald/18 via-emerald/5 to-transparent" },
  sky: { ring: "ring-sky/30", soft: "bg-sky/10", text: "text-sky-ink", badge: "bg-sky/15 text-sky-ink", glow: "from-sky/18 via-sky/5 to-transparent" },
  crimson: { ring: "ring-crimson/30", soft: "bg-crimson/10", text: "text-crimson-ink", badge: "bg-crimson/15 text-crimson-ink", glow: "from-crimson/18 via-crimson/5 to-transparent" },
  slate: { ring: "ring-line-strong", soft: "bg-rail", text: "text-ink", badge: "bg-rail text-muted", glow: "from-ink/8 via-ink/[0.02] to-transparent" },
};

function clubInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = (parts.length === 1 ? parts[0].slice(0, 2) : parts.slice(0, 2).map((p) => p[0])).toString();
  return letters.replace(/,/g, "").toUpperCase().slice(0, 2) || "K";
}

async function compressClubLogo(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("IMAGE_LOAD_FAILED"));
      el.src = url;
    });
    const max = 512;
    const scale = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("CANVAS_UNAVAILABLE");
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.82));
    if (!blob) throw new Error("COMPRESS_FAILED");
    // If compression somehow made it bigger (rare), fall back to original when small.
    if (blob.size > file.size && file.size < 300 * 1024) return file;
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function ClubCrest({ name, logoUrl, accent, size = 72 }: { name: string; logoUrl?: string; accent: ClubAccent; size?: number }) {
  const a = ACCENTS[accent] ?? ACCENTS.gold;
  if (logoUrl) {
    return (
      <div className={`shrink-0 overflow-hidden rounded-[22px] ring-1 ${a.ring} bg-surface`} style={{ width: size, height: size }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt={`${name} logo`} className="h-full w-full object-cover" />
      </div>
    );
  }
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-[22px] ring-1 ${a.ring} ${a.soft} ${a.text} font-extrabold tracking-[-0.03em]`}
      style={{ width: size, height: size, fontSize: Math.max(18, Math.round(size * 0.34)) }}
      aria-label={`${name} crest`}
    >
      {clubInitials(name)}
    </div>
  );
}

export function ClubRoomClient({ slug }: { slug: string }) {
  const { user } = useAuth();
  const [room, setRoom] = useState<(ClubRoomSnapshot & { tournaments?: ClubTournament[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annPinned, setAnnPinned] = useState(false);
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);
  const [editAnnTitle, setEditAnnTitle] = useState("");
  const [editAnnBody, setEditAnnBody] = useState("");
  const [editAnnPinned, setEditAnnPinned] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sName, setSName] = useState("");
  const [sDescription, setSDescription] = useState("");
  const [sMotto, setSMotto] = useState("");
  const [sRhythm, setSRhythm] = useState("");
  const [sCity, setSCity] = useState("");
  const [sAccent, setSAccent] = useState<ClubAccent>("gold");
  const [sVisibility, setSVisibility] = useState<"public" | "private">("public");
  const [sJoinMode, setSJoinMode] = useState<"open" | "approval">("open");
  const [sDictionary, setSDictionary] = useState<"CSW24" | "NWL23">("CSW24");
  const [sMinutes, setSMinutes] = useState(15);
  const [sOt, setSOt] = useState(5);
  const [sChallenge, setSChallenge] = useState("double");
  const [sRated, setSRated] = useState(true);
  const [sVegas, setSVegas] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/clubs/${encodeURIComponent(slug)}`, { cache: "no-store", credentials: "same-origin" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json.error === "string" ? json.error : "Club not found.");
        return;
      }
      setRoom(json as ClubRoomSnapshot & { tournaments?: ClubTournament[] });
      setError(null);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => {
      if (document.hidden) return;
      void load();
    }, 15000);
    return () => window.clearInterval(t);
  }, [load]);

  async function act(path: string, body?: unknown) {
    if (!user || user.isGuest) {
      openAuthModal("signup");
      return;
    }
    setBusy(path);
    try {
      const res = await fetch(path, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(typeof json.error === "string" ? json.error : "Something went wrong.");
        return;
      }
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function postMessage(e: React.FormEvent) {
    e.preventDefault();
    const text = msg.trim();
    if (!text) return;
    await act(`/api/clubs/${encodeURIComponent(slug)}/messages`, { body: text });
    setMsg("");
  }

  async function postAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    await act(`/api/clubs/${encodeURIComponent(slug)}/announcements`, { title: annTitle, body: annBody, pinned: annPinned });
    setAnnTitle("");
    setAnnBody("");
    setAnnPinned(false);
  }

  async function deleteAnnouncement(id: string) {
    if (!confirm("Delete this announcement?")) return;
    setBusy(id);
    try {
      const res = await fetch(`/api/clubs/${encodeURIComponent(slug)}/announcements?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        window.alert(typeof json.error === "string" ? json.error : "Could not delete.");
        return;
      }
      await load();
    } finally {
      setBusy(null);
    }
  }

  function openSettings() {
    if (!room) return;
    const c = room.club;
    setSName(c.name);
    setSDescription(c.description ?? "");
    setSMotto(c.motto ?? "");
    setSRhythm(c.meetingRhythm ?? "");
    setSCity(c.city ?? "");
    setSAccent(c.accent ?? "gold");
    setSVisibility(c.visibility);
    setSJoinMode(c.joinMode);
    setSDictionary(c.defaults.dictionary);
    setSMinutes(c.defaults.minutesPerSide);
    setSOt(c.defaults.overtimeMinutes);
    setSChallenge(c.defaults.challengeRule);
    setSRated(c.defaults.rated);
    setSVegas(c.defaults.vegasScoring);
    setSettingsOpen(true);
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusy("settings");
    try {
      const res = await fetch(`/api/clubs/${encodeURIComponent(slug)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: sName,
          description: sDescription,
          motto: sMotto,
          meetingRhythm: sRhythm,
          city: sCity,
          accent: sAccent,
          visibility: sVisibility,
          joinMode: sJoinMode,
          defaults: { dictionary: sDictionary, minutesPerSide: sMinutes, overtimeMinutes: sOt, challengeRule: sChallenge, rated: sRated, vegasScoring: sVegas, incrementSec: 0 },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(typeof json.error === "string" ? json.error : "Could not save settings.");
        return;
      }
      setSettingsOpen(false);
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function doDeleteClub() {
    if (!room) return;
    if (!confirm(`Delete "${room.club.name}"? This removes the club room, members, chat, and announcements.`)) return;
    setBusy("delete-club");
    try {
      const res = await fetch(`/api/clubs/${encodeURIComponent(slug)}`, { method: "DELETE", credentials: "same-origin" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(typeof json.error === "string" ? json.error : "Could not delete club.");
        return;
      }
      window.location.href = "/clubs";
    } finally {
      setBusy(null);
    }
  }

  function startEditAnnouncement(a: { id: string; title: string; body: string; pinned: boolean }) {
    setEditingAnnId(a.id);
    setEditAnnTitle(a.title);
    setEditAnnBody(a.body);
    setEditAnnPinned(a.pinned);
  }

  async function saveAnnouncementEdit(id: string) {
    setBusy(`edit-${id}`);
    try {
      const res = await fetch(`/api/clubs/${encodeURIComponent(slug)}/announcements`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, title: editAnnTitle, body: editAnnBody, pinned: editAnnPinned }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(typeof json.error === "string" ? json.error : "Could not update announcement.");
        return;
      }
      setEditingAnnId(null);
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function onLogoFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      window.alert("Use a PNG, JPG, or WebP image.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      window.alert("Image is too large.");
      return;
    }
    setBusy("logo");
    try {
      const compressed = await compressClubLogo(file);
      const prep = await fetch(`/api/clubs/${encodeURIComponent(slug)}/logo`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "prepare" }),
      });
      const prepJson = await prep.json().catch(() => ({}));
      if (!prep.ok || typeof prepJson.uploadUrl !== "string") {
        window.alert(typeof prepJson.error === "string" ? prepJson.error : "Could not start upload.");
        return;
      }
      const upload = await fetch(prepJson.uploadUrl, {
        method: "POST",
        headers: { "Content-Type": compressed.type },
        body: compressed,
      });
      const uploadJson = await upload.json().catch(() => ({}));
      const storageId = typeof uploadJson.storageId === "string" ? uploadJson.storageId : null;
      if (!upload.ok || !storageId) {
        window.alert("Upload failed. Try again.");
        return;
      }
      const attach = await fetch(`/api/clubs/${encodeURIComponent(slug)}/logo`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "attach", storageId }),
      });
      const attachJson = await attach.json().catch(() => ({}));
      if (!attach.ok) {
        window.alert(typeof attachJson.error === "string" ? attachJson.error : "Could not save logo.");
        return;
      }
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function clearLogo() {
    if (!confirm("Remove the club logo?")) return;
    setBusy("logo");
    try {
      const res = await fetch(`/api/clubs/${encodeURIComponent(slug)}/logo`, { method: "DELETE", credentials: "same-origin" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) window.alert(typeof json.error === "string" ? json.error : "Could not remove logo.");
      else await load();
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return <AppShell active="clubs"><main className="mx-auto max-w-[1120px] px-4 py-8 text-[13px] text-muted">Loading club…</main></AppShell>;
  }
  if (error || !room) {
    return <AppShell active="clubs"><main className="mx-auto max-w-[1120px] px-4 py-8 text-[13px] text-muted">{error ?? "Club not found."}</main></AppShell>;
  }

  const { club, members, messages, announcements, myMember, isDirector, access, memberCount } = room;
  const activeMembers = members.filter((m) => m.status === "active");
  const pendingMembers = members.filter((m) => m.status === "pending");
  const isMember = myMember?.status === "active";
  const isPending = myMember?.status === "pending" || access === "pending";
  const tournaments = room.tournaments ?? [];
  const isPrivateShell = club.visibility === "private" && !isMember;
  const isBlocked = access === "blocked";
  const a = ACCENTS[club.accent] ?? ACCENTS.gold;

  async function startClubNight() {
    if (!user || user.isGuest) { openAuthModal("signup"); return; }
    setBusy("night");
    try {
      const res = await fetch("/api/tournaments", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${club.name} club night`,
          clubSlug: club.slug,
          dictionary: club.defaults.dictionary,
          minutesPerSide: club.defaults.minutesPerSide,
          overtimeMaxSec: club.defaults.overtimeMinutes * 60,
          challengeRule: club.defaults.challengeRule,
          rated: club.defaults.rated,
          vegasScoring: club.defaults.vegasScoring,
          kind: "swiss",
          totalRounds: 4,
          publishNow: false,
          startsAt: Date.now() + 60 * 60 * 1000,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { window.alert(typeof json.error === "string" ? json.error : "Could not create event."); return; }
      window.location.href = `/tournaments/${json.tournament.slug}`;
    } finally {
      setBusy(null);
    }
  }

  return (
    <AppShell active="clubs">
      <main className="mx-auto w-full max-w-[1180px] px-4 py-6 sm:px-6 lg:px-8">
        <Link href="/clubs" className="text-[12px] font-bold text-muted hover:text-ink">← Clubs</Link>

        <div className={`relative mt-4 overflow-hidden rounded-[24px] border border-line bg-surface p-5 sm:p-6`}>
          <div className={`pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b ${a.glow}`} />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <ClubCrest name={club.name} logoUrl={club.logoUrl} accent={club.accent} size={76} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className={`text-[11px] font-extrabold tracking-[0.18em] uppercase ${a.text}`}>Club room</p>
                  <span className="rounded-full bg-rail px-2 py-0.5 text-[10px] font-bold text-muted">{club.visibility === "private" ? "Private" : "Public"}</span>
                </div>
                <h1 className="mt-1.5 text-[34px] leading-none font-extrabold tracking-[-0.03em] text-ink sm:text-[46px]">{club.name}</h1>
                {club.motto ? <p className="mt-2 max-w-[700px] text-[14px] font-semibold italic text-ink-2">“{club.motto}”</p> : null}
                <p className="mt-2 text-[13px] font-semibold text-muted">
                  @{club.ownerHandle}{club.city ? ` · ${club.city}` : ""} · {memberCount} member{memberCount === 1 ? "" : "s"}
                  {club.meetingRhythm ? ` · ${club.meetingRhythm}` : ""}
                </p>
                {club.description ? <p className="mt-3 max-w-[760px] text-[14px] leading-relaxed text-muted">{club.description}</p> : null}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {isDirector ? (
                <>
                  <input ref={logoInputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onLogoFileChange} />
                  <button type="button" disabled={busy === "logo"} onClick={() => logoInputRef.current?.click()} className="inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-[11px] border border-line-strong bg-surface px-3 text-[12px] font-bold text-ink hover:bg-surface-2 disabled:opacity-60">
                    {busy === "logo" ? "Uploading…" : club.logoUrl ? "Change crest" : "Add crest"}
                  </button>
                  {club.logoUrl ? (
                    <button type="button" disabled={busy === "logo"} onClick={() => void clearLogo()} className="inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-[11px] border border-line bg-surface px-3 text-[12px] font-bold text-muted hover:text-crimson-ink disabled:opacity-60">
                      Remove
                    </button>
                  ) : null}
                  <button type="button" onClick={openSettings} className="inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-[11px] border border-line-strong bg-surface px-3 text-[12px] font-bold text-ink hover:bg-surface-2">
                    Club settings
                  </button>
                </>
              ) : null}
              {!isPrivateShell && !isBlocked ? (
                <Link href="/play" className="inline-flex min-h-[40px] items-center justify-center rounded-[11px] border border-line-strong bg-surface px-4 text-[12.5px] font-bold text-ink hover:bg-surface-2">
                  Start a table
                </Link>
              ) : null}
              {isDirector ? (
                <button type="button" disabled={busy === "night"} onClick={() => void startClubNight()} className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-[11px] border border-line-strong bg-surface px-4 text-[12.5px] font-bold text-ink hover:bg-surface-2 disabled:opacity-60">
                  {busy === "night" ? "Creating…" : "Start club night"}
                </button>
              ) : null}
              {!isMember && !isPending && !isBlocked ? (
                <button type="button" disabled={busy === "join"} onClick={() => act(`/api/clubs/${encodeURIComponent(slug)}/join`)} className="koala-btn-amber inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-[11px] px-4 text-[12.5px] font-extrabold disabled:opacity-60">
                  {busy === "join" ? "Joining…" : club.joinMode === "approval" ? "Request to join" : "Join club"}
                </button>
              ) : isPending ? (
                <span className="inline-flex min-h-[40px] items-center rounded-[11px] border border-line bg-rail px-4 text-[12.5px] font-bold text-muted">Request pending</span>
              ) : isBlocked ? (
                <span className="inline-flex min-h-[40px] items-center rounded-[11px] border border-line bg-rail px-4 text-[12.5px] font-bold text-muted">Not available</span>
              ) : club.ownerUserId !== user?.id ? (
                <button type="button" disabled={busy === "leave"} onClick={() => act(`/api/clubs/${encodeURIComponent(slug)}/leave`)} className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-[11px] border border-line-strong bg-surface px-4 text-[12.5px] font-bold text-muted hover:text-ink disabled:opacity-60">
                  {busy === "leave" ? "Leaving…" : "Leave club"}
                </button>
              ) : (
                <span className={`inline-flex min-h-[40px] items-center rounded-[11px] border px-4 text-[12.5px] font-bold ${a.badge} border-transparent`}>You own this club</span>
              )}
            </div>
          </div>

          <div className="relative mt-5 flex flex-wrap gap-2 text-[11px] font-bold text-muted-2">
            <span className="rounded-full bg-rail px-2.5 py-1.5">{club.defaults.dictionary}</span>
            <span className="rounded-full bg-rail px-2.5 py-1.5">{club.defaults.minutesPerSide} min + {club.defaults.overtimeMinutes} OT</span>
            <span className="rounded-full bg-rail px-2.5 py-1.5">{club.defaults.challengeRule} challenge</span>
            <span className="rounded-full bg-rail px-2.5 py-1.5">{club.defaults.rated ? "Rated" : "Casual"}</span>
            {club.defaults.vegasScoring ? <span className={`rounded-full px-2.5 py-1.5 ${a.badge}`}>Vegas scoring</span> : null}
            <span className="rounded-full bg-rail px-2.5 py-1.5">{club.joinMode === "approval" ? "Approval to join" : "Open to join"}</span>
          </div>
        </div>

        {settingsOpen && isDirector ? (
          <section className="mt-6 rounded-[18px] border border-line bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-extrabold text-ink">Club settings</h2>
                <p className="mt-1 text-[12.5px] text-muted">Manage your club?s identity, access, and default table rules.</p>
              </div>
              <button type="button" onClick={() => setSettingsOpen(false)} className="cursor-pointer text-[12px] font-bold text-muted hover:text-ink">Close</button>
            </div>
            <form onSubmit={saveSettings} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block"><div className="mb-1.5 text-[12px] font-bold text-muted">Club name</div><input value={sName} onChange={(e) => setSName(e.target.value)} maxLength={60} className={inputClass} /></label>
                <label className="block"><div className="mb-1.5 text-[12px] font-bold text-muted">Motto</div><input value={sMotto} onChange={(e) => setSMotto(e.target.value)} maxLength={80} className={inputClass} placeholder="Play sharp. Play fair." /></label>
              </div>
              <label className="block"><div className="mb-1.5 text-[12px] font-bold text-muted">Description</div><textarea value={sDescription} onChange={(e) => setSDescription(e.target.value)} maxLength={500} rows={3} className={inputClass} /></label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block"><div className="mb-1.5 text-[12px] font-bold text-muted">Meeting rhythm</div><input value={sRhythm} onChange={(e) => setSRhythm(e.target.value)} maxLength={60} className={inputClass} placeholder="Tuesdays 7pm" /></label>
                <label className="block"><div className="mb-1.5 text-[12px] font-bold text-muted">City</div><input value={sCity} onChange={(e) => setSCity(e.target.value)} maxLength={60} className={inputClass} /></label>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block"><div className="mb-1.5 text-[12px] font-bold text-muted">Colour</div>
                  <select value={sAccent} onChange={(e) => setSAccent(e.target.value as ClubAccent)} className={inputClass}>
                    <option value="gold">Gold</option><option value="emerald">Emerald</option><option value="sky">Sky</option><option value="crimson">Crimson</option><option value="slate">Slate</option>
                  </select>
                </label>
                <label className="block"><div className="mb-1.5 text-[12px] font-bold text-muted">Visibility</div>
                  <select value={sVisibility} onChange={(e) => setSVisibility(e.target.value as "public" | "private")} className={inputClass}>
                    <option value="public">Public</option><option value="private">Private</option>
                  </select>
                </label>
                <label className="block"><div className="mb-1.5 text-[12px] font-bold text-muted">Join mode</div>
                  <select value={sJoinMode} onChange={(e) => setSJoinMode(e.target.value as "open" | "approval")} className={inputClass}>
                    <option value="open">Open</option><option value="approval">Approval</option>
                  </select>
                </label>
              </div>
              <div className="rounded-[14px] border border-line bg-rail/35 p-4">
                <div className="text-[12px] font-extrabold tracking-[0.08em] text-muted-2 uppercase">Default table rules</div>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <label className="block"><div className="mb-1.5 text-[12px] font-bold text-muted">Dictionary</div>
                    <select value={sDictionary} onChange={(e) => setSDictionary(e.target.value as "CSW24" | "NWL23")} className={inputClass}><option value="CSW24">CSW24</option><option value="NWL23">NWL23</option></select>
                  </label>
                  <label className="block"><div className="mb-1.5 text-[12px] font-bold text-muted">Minutes</div><input type="number" min={1} max={60} value={sMinutes} onChange={(e) => setSMinutes(Number(e.target.value))} className={inputClass} /></label>
                  <label className="block"><div className="mb-1.5 text-[12px] font-bold text-muted">Overtime (min)</div><input type="number" min={0} max={15} value={sOt} onChange={(e) => setSOt(Number(e.target.value))} className={inputClass} /></label>
                </div>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <label className="block"><div className="mb-1.5 text-[12px] font-bold text-muted">Challenge</div>
                    <select value={sChallenge} onChange={(e) => setSChallenge(e.target.value)} className={inputClass}>
                      <option value="double">Double</option><option value="five">5-point</option><option value="single">Single</option><option value="void">Void</option>
                    </select>
                  </label>
                  <label className="mt-6 inline-flex items-center gap-2 text-[13px] font-semibold text-ink"><input type="checkbox" checked={sRated} onChange={(e) => setSRated(e.target.checked)} /> Rated</label>
                  <label className="mt-6 inline-flex items-center gap-2 text-[13px] font-semibold text-ink"><input type="checkbox" checked={sVegas} onChange={(e) => setSVegas(e.target.checked)} /> Vegas scoring</label>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button type="submit" disabled={busy === "settings"} className="koala-btn-amber inline-flex min-h-[40px] cursor-pointer items-center rounded-[10px] px-4 text-[12.5px] font-extrabold disabled:opacity-60">{busy === "settings" ? "Saving..." : "Save settings"}</button>
                {club.ownerUserId === user?.id ? (
                  <button type="button" disabled={busy === "delete-club"} onClick={() => void doDeleteClub()} className="inline-flex min-h-[40px] cursor-pointer items-center rounded-[10px] border border-crimson/30 bg-crimson/10 px-4 text-[12.5px] font-bold text-crimson-ink disabled:opacity-60">
                    {busy === "delete-club" ? "Deleting..." : "Delete club"}
                  </button>
                ) : null}
              </div>
            </form>
          </section>
        ) : null}

        {isPrivateShell ? (
          <div className="mt-6 rounded-[18px] border border-line bg-surface p-6">
            <h2 className="text-[18px] font-extrabold text-ink">This club is private</h2>
            <p className="mt-2 max-w-[640px] text-[14px] leading-relaxed text-muted">
              {isPending ? "Your request is with the directors. You'll get full access once you're approved." : "Only members can see this club's board, chat, and events. Ask a director for access or request to join."}
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-[14px] border border-line bg-rail/30 p-4">
                <div className="text-[11px] font-extrabold tracking-[0.08em] text-muted-2 uppercase">Members</div>
                <div className="mt-1 text-[22px] font-extrabold text-ink">{memberCount}</div>
              </div>
              <div className="rounded-[14px] border border-line bg-rail/30 p-4">
                <div className="text-[11px] font-extrabold tracking-[0.08em] text-muted-2 uppercase">House rules</div>
                <div className="mt-1 text-[14px] font-bold text-ink">{club.defaults.dictionary} · {club.defaults.minutesPerSide}+{club.defaults.overtimeMinutes}</div>
              </div>
              <div className="rounded-[14px] border border-line bg-rail/30 p-4">
                <div className="text-[11px] font-extrabold tracking-[0.08em] text-muted-2 uppercase">Directors</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {activeMembers.filter((m) => m.role === "owner" || m.role === "director").map((m) => (
                    <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2 py-1 text-[11px] font-semibold text-ink">
                      <PlayerAvatar src={m.avatarUrl} name={m.name} size={18} /> @{m.handle}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.8fr)]">
            <div className="space-y-5">
              <section className="rounded-[18px] border border-line bg-surface p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-extrabold text-ink">Club events</h2>
                    <p className="mt-1 text-[12.5px] text-muted">Club nights and tournaments hosted by this club.</p>
                  </div>
                  {isDirector ? <span className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.08em] ${a.badge}`}>Director</span> : null}
                </div>
                <div className="mt-4 space-y-2">
                  {tournaments.length === 0 ? (
                    <div className="rounded-[12px] border border-line bg-rail/30 px-4 py-5 text-[13px] text-muted">No club events yet.{isDirector ? " Start a club night when you’re ready." : ""}</div>
                  ) : tournaments.map((t) => (
                    <Link key={t.id} href={`/tournaments/${t.slug}`} className="flex items-center justify-between gap-3 rounded-[12px] border border-line bg-rail/25 px-4 py-3 transition hover:bg-surface-2">
                      <div className="min-w-0">
                        <div className="truncate text-[13.5px] font-bold text-ink">{t.name}</div>
                        <div className="mt-0.5 text-[11.5px] text-muted">
                          {new Date(t.startsAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                          {t.totalRounds ? ` · ${t.totalRounds} rounds` : ""}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-rail px-2 py-1 text-[10px] font-extrabold tracking-[0.06em] text-muted uppercase">{t.status}</span>
                    </Link>
                  ))}
                </div>
              </section>

              <section className="rounded-[18px] border border-line bg-surface p-5">
                <div>
                  <h2 className="text-[16px] font-extrabold text-ink">Club board</h2>
                  <p className="mt-1 text-[12.5px] text-muted">Announcements and house notes from the directors.</p>
                </div>
                {isDirector ? (
                  <form onSubmit={postAnnouncement} className="mt-4 space-y-2 rounded-[14px] border border-line bg-rail/35 p-3">
                    <input value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Announcement title" maxLength={100} className={inputClass} />
                    <textarea value={annBody} onChange={(e) => setAnnBody(e.target.value)} placeholder="What members need to know…" maxLength={2000} rows={3} className={inputClass} />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-muted"><input type="checkbox" checked={annPinned} onChange={(e) => setAnnPinned(e.target.checked)} /> Pin to top</label>
                      <button type="submit" disabled={busy !== null} className="koala-btn-amber inline-flex min-h-[36px] cursor-pointer items-center rounded-[10px] px-3 text-[12px] font-extrabold disabled:opacity-60">Post announcement</button>
                    </div>
                  </form>
                ) : null}
                <div className="mt-4 space-y-3">
                  {announcements.length === 0 ? (
                    <div className="rounded-[12px] border border-line bg-rail/30 px-4 py-5 text-[13px] text-muted">No announcements yet.</div>
                  ) : announcements.map((ann) => (
                    <article key={ann.id} className="rounded-[14px] border border-line bg-rail/25 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {ann.pinned ? <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold tracking-[0.08em] uppercase ${a.badge}`}>Pinned</span> : null}
                            <h3 className="text-[14px] font-bold text-ink">{ann.title}</h3>
                          </div>
                          <p className="mt-1 text-[11.5px] text-muted">@{ann.authorHandle} · {new Date(ann.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
                        </div>
                        {isDirector ? (
                          <div className="flex items-center gap-2">
                            <button type="button" onClick={() => startEditAnnouncement(ann)} className="cursor-pointer text-[11px] font-bold text-muted hover:text-ink">Edit</button>
                            <button type="button" onClick={() => deleteAnnouncement(ann.id)} className="cursor-pointer text-[11px] font-bold text-muted hover:text-crimson-ink">Delete</button>
                          </div>
                        ) : null}
                      </div>
                      {editingAnnId === ann.id ? (
                        <div className="mt-3 space-y-2">
                          <input value={editAnnTitle} onChange={(e) => setEditAnnTitle(e.target.value)} maxLength={100} className={inputClass} />
                          <textarea value={editAnnBody} onChange={(e) => setEditAnnBody(e.target.value)} maxLength={2000} rows={3} className={inputClass} />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-muted"><input type="checkbox" checked={editAnnPinned} onChange={(e) => setEditAnnPinned(e.target.checked)} /> Pin to top</label>
                            <div className="flex items-center gap-2">
                              <button type="button" onClick={() => setEditingAnnId(null)} className="cursor-pointer text-[12px] font-bold text-muted hover:text-ink">Cancel</button>
                              <button type="button" disabled={busy === `edit-${ann.id}`} onClick={() => void saveAnnouncementEdit(ann.id)} className="koala-btn-amber inline-flex min-h-[34px] cursor-pointer items-center rounded-[10px] px-3 text-[12px] font-extrabold disabled:opacity-60">{busy === `edit-${ann.id}` ? "Saving..." : "Save"}</button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-2">{ann.body}</p>
                      )}
                    </article>
                  ))}
                </div>
              </section>

              <section className="rounded-[18px] border border-line bg-surface p-5">
                <h2 className="text-[16px] font-extrabold text-ink">Club chat</h2>
                <p className="mt-1 text-[12.5px] text-muted">For check-ins, pairings, and club talk.</p>
                <div className="mt-4 max-h-[360px] space-y-3 overflow-y-auto rounded-[14px] border border-line bg-rail/25 p-3">
                  {!isMember ? (
                    <div className="px-2 py-4 text-[13px] text-muted">Club chat is for members. Join the club to take part.</div>
                  ) : messages.length === 0 ? (
                    <div className="px-2 py-4 text-[13px] text-muted">No messages yet. Say hello.</div>
                  ) : messages.map((m) => (
                    <div key={m.id} className="flex items-start gap-2.5">
                      <PlayerAvatar src={m.avatarUrl} name={m.name} size={28} />
                      <div className="min-w-0">
                        <div className="text-[12px] font-bold text-ink">@{m.handle} <span className="font-medium text-muted-2">· {new Date(m.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span></div>
                        <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-2">{m.body}</p>
                      </div>
                    </div>
                  ))}
                </div>
                {isMember ? (
                  <form onSubmit={postMessage} className="mt-3 flex gap-2">
                    <input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Message the club…" maxLength={800} className={inputClass} />
                    <button type="submit" disabled={busy !== null} className="koala-btn-amber inline-flex min-h-[42px] shrink-0 cursor-pointer items-center rounded-[10px] px-4 text-[12px] font-extrabold disabled:opacity-60">Send</button>
                  </form>
                ) : null}
              </section>
            </div>

            <div className="space-y-5">
              <section className="rounded-[18px] border border-line bg-surface p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[16px] font-extrabold text-ink">Members</h2>
                  <span className="text-[12px] font-bold text-muted">{memberCount}</span>
                </div>
                <div className="mt-4 space-y-2">
                  {activeMembers.length === 0 ? (
                    <div className="rounded-[12px] border border-line bg-rail/30 px-4 py-4 text-[13px] text-muted">No members to show.</div>
                  ) : activeMembers.map((m) => (
                    <MemberRow key={m.id} member={m} canManage={isDirector} isOwner={club.ownerUserId === user?.id} slug={slug} onDone={load} />
                  ))}
                </div>
                {!isMember && activeMembers.length < memberCount ? (
                  <p className="mt-3 text-[12px] text-muted">Full roster is visible to members.</p>
                ) : null}
                {isDirector && pendingMembers.length > 0 ? (
                  <div className="mt-5 border-t border-line pt-4">
                    <div className="text-[12px] font-extrabold tracking-[0.08em] text-muted-2 uppercase">Pending requests</div>
                    <div className="mt-3 space-y-2">
                      {pendingMembers.map((m) => (
                        <MemberRow key={m.id} member={m} canManage={isDirector} isOwner={club.ownerUserId === user?.id} slug={slug} onDone={load} />
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>

              <section className="rounded-[18px] border border-line bg-surface p-5">
                <h2 className="text-[16px] font-extrabold text-ink">House rules</h2>
                <p className="mt-1 text-[12.5px] text-muted">The default settings this club plays with.</p>
                <dl className="mt-4 space-y-2 text-[13px]">
                  <Row label="Dictionary" value={club.defaults.dictionary} />
                  <Row label="Clock" value={`${club.defaults.minutesPerSide} min + ${club.defaults.overtimeMinutes} OT`} />
                  <Row label="Challenge" value={club.defaults.challengeRule} />
                  <Row label="Rated" value={club.defaults.rated ? "Yes" : "No"} />
                  <Row label="Vegas scoring" value={club.defaults.vegasScoring ? "On" : "Off"} />
                </dl>
                {isDirector ? <p className="mt-4 text-[12px] leading-relaxed text-muted">Need to change these? Use the club settings (edit coming) or create a table with the settings you want.</p> : <p className="mt-4 text-[12px] leading-relaxed text-muted">Use “Start a table” to open a game and pick the same settings.</p>}
              </section>
            </div>
          </div>
        )}
      </main>
    </AppShell>
  );
}

function MemberRow({ member, canManage, isOwner, slug, onDone }: { member: ClubMemberRecord; canManage: boolean; isOwner: boolean; slug: string; onDone: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  async function action(action: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/clubs/${encodeURIComponent(slug)}/members`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, userId: member.userId }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        window.alert(typeof json.error === "string" ? json.error : "Could not update member.");
      } else {
        await onDone();
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex items-center gap-3 rounded-[12px] border border-line bg-rail/25 px-3 py-2.5">
      <PlayerAvatar src={member.avatarUrl} name={member.name} size={32} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-bold text-ink">@{member.handle}</div>
        <div className="text-[11px] text-muted">
          {member.role === "owner" ? "Owner" : member.role === "director" ? "Director" : "Member"}
          {member.status === "pending" ? " · pending" : ""}
        </div>
      </div>
      {canManage && member.role !== "owner" ? (
        <div className="flex shrink-0 items-center gap-1.5">
          {member.status === "pending" ? (
            <button type="button" disabled={busy} onClick={() => action("approve")} className="cursor-pointer rounded-[8px] bg-emerald/15 px-2 py-1 text-[10px] font-extrabold text-emerald-ink disabled:opacity-60">Approve</button>
          ) : null}
          {isOwner && member.status === "active" ? (
            <button type="button" disabled={busy} onClick={() => action(member.role === "director" ? "demote" : "promote")} className="cursor-pointer rounded-[8px] bg-rail px-2 py-1 text-[10px] font-bold text-muted hover:text-ink disabled:opacity-60">
              {member.role === "director" ? "Demote" : "Make director"}
            </button>
          ) : null}
          {member.status !== "banned" ? (
            <button type="button" disabled={busy} onClick={() => action("remove")} className="cursor-pointer rounded-[8px] bg-rail px-2 py-1 text-[10px] font-bold text-muted hover:text-crimson-ink disabled:opacity-60">Remove</button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line/70 pb-2 last:border-b-0 last:pb-0">
      <dt className="text-muted">{label}</dt>
      <dd className="font-semibold text-ink">{value}</dd>
    </div>
  );
}

const inputClass =
  "w-full rounded-[10px] border border-line-strong bg-app px-3 py-2.5 text-[13px] text-ink placeholder:text-muted-2 focus:border-gold focus:outline-none";
