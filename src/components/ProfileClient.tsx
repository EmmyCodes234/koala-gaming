"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { COUNTRIES, getDefaultAvatarUrl } from "@/lib/countries";
import type { PublicUser } from "@/server/authStore";
import type { UserGameHistoryItem } from "@/server/gameStore";
import { AppShell, openAuthModal } from "./AppShell";
import { CountryFlag } from "./CountryFlag";
import { PlayerAvatar } from "./PlayerAvatar";
import { KoalaIcon } from "./ScrabbleIcons";

interface UserCareerStats {
  gamesPlayed: number;
  activeGames: number;
  gamesWon: number;
  pointsScored: number;
  bingosPlayed: number;
  highGame: number;
  bestPlay: number;
  averageGame: number;
}

const DICEBEAR_STYLES = [
  { id: "thumbs", label: "Thumbs" },
  { id: "bottts-neutral", label: "Bots" },
  { id: "fun-emoji", label: "Classic" },
  { id: "notionists-neutral", label: "Sketch" },
];

export function ProfileClient() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [stats, setStats] = useState<UserCareerStats | null>(null);
  const [history, setHistory] = useState<UserGameHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState("");
  const [countryCode, setCountryCode] = useState("NG");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadProfile = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        user?: PublicUser | null;
        stats?: UserCareerStats | null;
      };
      setUser(data.user ?? null);
      setStats(data.stats ?? null);
      if (data.user) {
        setFullName(data.user.fullName);
        setCountryCode(data.user.countryCode);
        setBio(data.user.bio);
        setAvatarUrl(data.user.avatarUrl);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch("/api/profile/history", { cache: "no-store" });
      if (!res.ok) {
        setHistory([]);
        return;
      }
      const data = (await res.json()) as { games?: UserGameHistoryItem[] };
      setHistory(data.games ?? []);
    } catch {
      setHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
    void loadHistory();
    const onAuthChanged = () => {
      void loadProfile();
      void loadHistory();
    };
    window.addEventListener("koala-auth-changed", onAuthChanged);
    return () => window.removeEventListener("koala-auth-changed", onAuthChanged);
  }, [loadProfile, loadHistory]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setProfileMsg(null);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, countryCode, bio, avatarUrl }),
      });
      const data = (await res.json().catch(() => ({}))) as { user?: PublicUser; error?: string };
      if (res.ok && data.user) {
        setUser(data.user);
        setEditing(false);
        setProfileMsg({ ok: true, text: "Profile updated." });
        window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: data.user }));
      } else {
        setProfileMsg({ ok: false, text: data.error ?? "Could not save profile changes." });
      }
    } catch {
      setProfileMsg({ ok: false, text: "Network error saving profile." });
    } finally {
      setSaving(false);
    }
  };

  const handleRandomAvatar = async (styleId = "thumbs") => {
    if (!user) return;
    setProfileMsg(null);
    const seed = `${user.handle}-${Math.random().toString(36).slice(2, 7)}`;
    const nextUrl =
      styleId === "thumbs"
        ? getDefaultAvatarUrl(seed)
        : `https://api.dicebear.com/9.x/${styleId}/svg?seed=${encodeURIComponent(seed)}`;
    setAvatarUrl(nextUrl);

    if (!editing) {
      try {
        const res = await fetch("/api/auth/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ avatarUrl: nextUrl }),
        });
        const data = (await res.json().catch(() => ({}))) as { user?: PublicUser; error?: string };
        if (res.ok && data.user) {
          setUser(data.user);
          window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: data.user }));
        } else {
          setProfileMsg({ ok: false, text: data.error ?? "Could not update avatar." });
        }
      } catch {
        setProfileMsg({ ok: false, text: "Network error updating avatar." });
      }
    }
  };

  const handleUploadPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setProfileMsg(null);
    if (!file.type.startsWith("image/")) {
      setProfileMsg({ ok: false, text: "Please select an image file." });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      const img = new Image();
      img.onload = () => {
        const maxDim = 192;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL("image/jpeg", 0.82);
        if (compressed.length > 65_000) {
          setProfileMsg({ ok: false, text: "Compressed image is still too large. Pick a smaller photo." });
          return;
        }
        setAvatarUrl(compressed);
      };
      img.onerror = () => setProfileMsg({ ok: false, text: "Could not read that image." });
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setStats(null);
    setHistory([]);
    window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: null }));
  };

  if (!loading && !user) {
    return (
      <AppShell active="profile">
        <div className="mx-auto flex max-w-[560px] flex-col items-center px-4 py-16 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-[16px] bg-[#F5B800] text-[#181715]">
            <KoalaIcon size={32} />
          </span>
          <h1
            className="mt-5 text-2xl font-bold text-white"
            style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
          >
            Sign in to view your profile
          </h1>
          <p className="mt-2 text-sm text-[#9E998E]">
            Create your Koala handle to track ratings across CSW24 and NWL23, customize your avatar, and challenge open tables.
          </p>
          <div className="mt-6 flex gap-3">
            <button
              type="button"
              onClick={() => openAuthModal("signup")}
              className="koala-btn-amber cursor-pointer rounded-[12px] px-5 py-2.5 text-sm font-extrabold"
            >
              Create account
            </button>
            <button
              type="button"
              onClick={() => openAuthModal("signin")}
              className="koala-btn-slate cursor-pointer rounded-[12px] px-5 py-2.5 text-sm font-bold"
            >
              Sign in
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  const statBoxes = [
    { label: "Games played", value: String(stats?.gamesPlayed ?? 0) },
    { label: "Games won", value: String(stats?.gamesWon ?? 0) },
    { label: "Points scored", value: (stats?.pointsScored ?? 0).toLocaleString() },
    { label: "Bingos played", value: String(stats?.bingosPlayed ?? 0) },
    { label: "High game", value: String(stats?.highGame ?? 0) },
    { label: "Best play", value: String(stats?.bestPlay ?? 0) },
  ];

  const ratingCards = [
    {
      title: "CSW24 (Rapid)",
      rating: user?.ratings.cswRapid ?? 1500,
      accent: "#87B3D1",
      softBg: "rgba(59, 120, 168, 0.14)",
    },
    {
      title: "CSW24 (Regular)",
      rating: user?.ratings.cswRegular ?? 1500,
      accent: "#4EE2A4",
      softBg: "rgba(34, 153, 104, 0.16)",
    },
    {
      title: "CSW24 (Blitz)",
      rating: user?.ratings.cswBlitz ?? 1500,
      accent: "#F5B800",
      softBg: "rgba(245, 184, 0, 0.14)",
    },
    {
      title: "NWL23 (Rapid)",
      rating: user?.ratings.nwlRapid ?? 1500,
      accent: "#D99B93",
      softBg: "rgba(201, 90, 90, 0.15)",
    },
  ];

  return (
    <AppShell active="profile">
      <div className="mx-auto w-full max-w-[1160px] px-4 py-6 sm:px-6 lg:py-8">
        <section className="grid grid-cols-1 items-start gap-5 md:grid-cols-12">
          <div className="rounded-[18px] border border-white/[0.08] bg-[#262421] p-6 md:col-span-5">
            {user && (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-4">
                    <PlayerAvatar
                      src={editing ? avatarUrl : user.avatarUrl}
                      name={user.fullName}
                      size={64}
                      statusDot="online"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <h1
                          className="text-xl font-bold tracking-tight text-white sm:text-2xl"
                          style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
                        >
                          {user.fullName}
                        </h1>
                        <CountryFlag code={user.countryCode} size={18} />
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-[#9E998E]">
                        <span>@{user.handle}</span>
                        <span>·</span>
                        <span className="font-semibold text-[#4EE2A4]">Online</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href="/settings"
                      className="rounded-[8px] bg-[#33312D] px-2.5 py-1 text-[11px] font-bold text-[#F5B800] hover:bg-[#3D3A35]"
                    >
                      Settings
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="cursor-pointer rounded-[8px] bg-[#33312D] px-2.5 py-1 text-[11px] font-bold text-[#9E998E] hover:text-white"
                    >
                      Sign out
                    </button>
                  </div>
                </div>

                {/* Quick Avatar Switcher */}
                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  {DICEBEAR_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleRandomAvatar(st.id)}
                      className="cursor-pointer rounded-[7px] bg-[#33312D] px-2 py-1 text-[10.5px] font-bold text-[#D8D3C8] hover:bg-[#3D3A35] hover:text-white"
                    >
                      New {st.label}
                    </button>
                  ))}
                  {editing && (
                    <label className="cursor-pointer rounded-[7px] bg-[#33312D] px-2 py-1 text-[10.5px] font-bold text-[#F5B800] hover:bg-[#3D3A35]">
                      Upload photo
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadPhoto}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {profileMsg && (
                  <div
                    role="alert"
                    className={`mt-3 rounded-[10px] border px-3 py-2 text-xs font-semibold ${
                      profileMsg.ok
                        ? "border-[#229968]/40 bg-[#229968]/15 text-[#4EE2A4]"
                        : "border-[#E03E52]/40 bg-[#E03E52]/15 text-[#FF8A98]"
                    }`}
                  >
                    {profileMsg.text}
                  </div>
                )}

                {editing ? (
                  <form onSubmit={handleSave} className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
                    <div>
                      <label htmlFor="koala-profile-name" className="text-[11px] font-semibold text-[#9E998E]">
                        Full name
                      </label>
                      <input
                        id="koala-profile-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="mt-1 w-full rounded-[9px] border border-white/[0.1] bg-[#21201D] px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="koala-profile-country" className="text-[11px] font-semibold text-[#9E998E]">
                        Country
                      </label>
                      <select
                        id="koala-profile-country"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="mt-1 w-full rounded-[9px] border border-white/[0.1] bg-[#21201D] px-3 py-1.5 text-xs text-white"
                      >
                        {COUNTRIES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="koala-profile-bio" className="text-[11px] font-semibold text-[#9E998E]">
                        Bio
                      </label>
                      <input
                        id="koala-profile-bio"
                        type="text"
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        className="mt-1 w-full rounded-[9px] border border-white/[0.1] bg-[#21201D] px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="koala-profile-avatar" className="text-[11px] font-semibold text-[#9E998E]">
                        Avatar URL
                      </label>
                      <input
                        id="koala-profile-avatar"
                        type="text"
                        value={avatarUrl}
                        onChange={(e) => setAvatarUrl(e.target.value)}
                        className="mt-1 w-full rounded-[9px] border border-white/[0.1] bg-[#21201D] px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={saving}
                        className="koala-btn-amber cursor-pointer rounded-[10px] px-4 py-1.5 text-xs font-extrabold"
                      >
                        {saving ? "Saving..." : "Save changes"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(false)}
                        className="koala-btn-slate cursor-pointer rounded-[10px] px-4 py-1.5 text-xs font-bold"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="mt-4 flex items-start justify-between gap-3 border-t border-white/[0.06] pt-4">
                    <p className="text-sm text-[#C8C3B8]">{user.bio}</p>
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      className="shrink-0 cursor-pointer text-xs font-bold text-[#F5B800] hover:underline"
                    >
                      Edit profile
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* 3x2 Real Career Stats */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:col-span-7">
            {statBoxes.map((stat, idx) => (
              <div
                key={stat.label}
                className={`rounded-[16px] border p-5 text-center tabular-nums ${
                  idx === 0
                    ? "border-[#F5B800]/40 bg-[#F5B800] text-[#181715]"
                    : "border-white/[0.08] bg-[#262421] text-white"
                }`}
              >
                <div
                  className="text-2xl font-extrabold tracking-tight sm:text-3xl"
                  style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
                >
                  {stat.value}
                </div>
                <div
                  className={`mt-1 text-xs font-semibold ${
                    idx === 0 ? "text-[#181715]/75" : "text-[#9E998E]"
                  }`}
                >
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Game Ratings */}
        <section className="mt-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#9E998E]">
              Game ratings
            </h2>
            <span className="text-xs text-[#9E998E]">
              Avg game: <strong className="tabular-nums text-white">{stats?.averageGame ?? 0}</strong> pts
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ratingCards.map((card) => (
              <div
                key={card.title}
                className="overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#262421]"
              >
                <div
                  className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3"
                  style={{ backgroundColor: card.softBg }}
                >
                  <span className="text-xs font-bold text-white">{card.title}</span>
                  <span className="text-[10.5px] font-bold" style={{ color: card.accent }}>
                    Live
                  </span>
                </div>
                <div className="p-4">
                  <div
                    className="text-3xl font-extrabold leading-none tracking-tight tabular-nums"
                    style={{ color: card.accent, fontVariationSettings: '"wght" 820, "ROND" 100' }}
                  >
                    {card.rating}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#9E998E]">
              Game history
            </h2>
            <span className="text-xs text-[#9E998E]">
              <strong className="tabular-nums text-white">{history.length}</strong> finished games
            </span>
          </div>

          <div className="overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#262421]">
            {historyLoading ? (
              <div className="divide-y divide-white/[0.05]">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex animate-pulse items-center gap-3 px-4 py-3.5">
                    <div className="h-9 w-9 rounded-full bg-white/[0.07]" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 w-32 rounded bg-white/[0.07]" />
                      <div className="h-2.5 w-24 rounded bg-white/[0.05]" />
                    </div>
                    <div className="h-6 w-14 rounded bg-white/[0.07]" />
                  </div>
                ))}
              </div>
            ) : history.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 px-5 py-10 text-center">
                <p className="max-w-sm text-xs leading-relaxed text-[#9E998E]">
                  No finished games yet. Once a game ends it will appear here so you can reopen the
                  board and review it move by move.
                </p>
                <Link
                  href="/play"
                  className="koala-btn-amber inline-flex min-h-[38px] items-center rounded-[9px] px-3.5 py-1.5 text-xs font-extrabold"
                >
                  Play a game
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.05]">
                {history.map((game) => {
                  const resultStyles =
                    game.result === "win"
                      ? "bg-[#229968]/18 text-[#8BE3BD] border-[#229968]/35"
                      : game.result === "loss"
                        ? "bg-[#E03E52]/15 text-[#FF8A98] border-[#E03E52]/30"
                        : "bg-white/[0.06] text-[#C8C3B8] border-white/[0.1]";
                  return (
                    <Link
                      key={game.id}
                      href={`/game/${game.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-3.5 transition duration-150 hover:bg-[#33312D]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <PlayerAvatar
                          src={game.opponent.avatarUrl}
                          name={game.opponent.name}
                          size={36}
                        />
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-white">
                            <span className="truncate">vs {game.opponent.name}</span>
                            <CountryFlag code={game.opponent.countryCode} size={12} />
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold text-[#9E998E]">
                            <span className="tabular-nums">
                              {game.dictionary} · {game.minutesPerSide}m
                            </span>
                            <span className="text-white/25">·</span>
                            <span>{game.rated ? "Rated" : "Casual"}</span>
                            <span className="text-white/25">·</span>
                            <span>
                              {new Date(game.endedAt).toLocaleDateString("en-GB", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <div className="text-right">
                          <div className="text-sm font-extrabold tabular-nums text-white">
                            {game.myScore}–{game.opponentScore}
                          </div>
                          <div className="text-[10px] font-semibold uppercase tracking-wide text-[#8C877D]">
                            {game.moveCount} moves
                          </div>
                        </div>
                        <span
                          className={`inline-flex min-w-[46px] items-center justify-center rounded-[7px] border px-2 py-1 text-[10.5px] font-extrabold uppercase ${resultStyles}`}
                        >
                          {game.result}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <AccountSecurityPanel
          onSignedOut={() => {
            setUser(null);
            setStats(null);
            setHistory([]);
            window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: null }));
          }}
        />
      </div>
    </AppShell>
  );
}

function AccountSecurityPanel({ onSignedOut }: { onSignedOut: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/auth/security", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change_password",
          currentPassword,
          newPassword,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setStatusMsg({ ok: false, text: data.error ?? "Could not update password." });
      } else {
        setCurrentPassword("");
        setNewPassword("");
        setStatusMsg({ ok: true, text: "Password updated and other sessions revoked." });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignOutEverywhere = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/auth/security", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revoke_all_sessions" }),
      });
      if (res.ok) onSignedOut();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-8 rounded-[18px] border border-white/[0.08] bg-[#262421] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#9E998E]">
            Account security
          </h2>
          <p className="mt-1 text-xs text-[#C8C3B8]">
            Rotate your password or revoke all active sessions immediately.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={handleSignOutEverywhere}
          className="cursor-pointer rounded-[10px] border border-[#E03E52]/35 bg-[#E03E52]/15 px-3.5 py-2 text-xs font-bold text-[#FF8A98] transition hover:bg-[#E03E52]/25 disabled:opacity-50"
        >
          Sign out all devices
        </button>
      </div>

      {statusMsg && (
        <div
          className={`mt-4 rounded-[10px] border px-3 py-2 text-xs font-semibold ${
            statusMsg.ok
              ? "border-[#229968]/40 bg-[#229968]/15 text-[#4EE2A4]"
              : "border-[#E03E52]/40 bg-[#E03E52]/15 text-[#FF8A98]"
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <form onSubmit={handleChangePassword} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <input
          type="password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          placeholder="Current password"
          autoComplete="current-password"
          className="rounded-[10px] border border-white/[0.1] bg-[#21201D] px-3 py-2 text-xs text-white placeholder:text-[#6E6A61] focus:border-[#F5B800] focus:outline-none"
        />
        <input
          type="password"
          required
          minLength={8}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="New password (8+ chars, letter & number)"
          autoComplete="new-password"
          className="rounded-[10px] border border-white/[0.1] bg-[#21201D] px-3 py-2 text-xs text-white placeholder:text-[#6E6A61] focus:border-[#F5B800] focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy}
          className="koala-btn-amber cursor-pointer rounded-[10px] px-4 py-2 text-xs font-extrabold disabled:opacity-50"
        >
          Update password
        </button>
      </form>
    </section>
  );
}
