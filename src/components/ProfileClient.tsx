"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { COUNTRIES, getDefaultAvatarUrl } from "@/lib/countries";
import {
  formatChallengeBadge,
  formatCompactFormatTag,
  formatRatingDelta,
  formatRelativeTime,
  formatShortDate,
  type RatingBucketKey,
} from "@/lib/gameFormat";
import type { PublicUser } from "@/server/authStore";
import type { UserGameHistoryItem } from "@/server/gameStore";
import { AppShell, openAuthModal } from "./AppShell";
import { useAuth } from "./AuthProvider";
import { CountryFlag } from "./CountryFlag";
import { PasswordSecurityForm } from "./PasswordSecurityForm";
import { PlayerAvatar } from "./PlayerAvatar";
import { KoalaIcon } from "./ScrabbleIcons";
import { SkeletonList } from "./skeleton/Skeleton";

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
  const { user, stats, authLoaded, refreshAuth, setAuthUser } = useAuth();
  const [history, setHistory] = useState<UserGameHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState("");
  const [countryCode, setCountryCode] = useState("NG");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setCountryCode(user.countryCode);
      setBio(user.bio);
      setAvatarUrl(user.avatarUrl);
    }
  }, [user]);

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
    void refreshAuth({ includeStats: true, includePlayers: true });
    void loadHistory();
    const onAuthChanged = () => {
      void loadHistory();
    };
    window.addEventListener("koala-auth-changed", onAuthChanged);
    return () => window.removeEventListener("koala-auth-changed", onAuthChanged);
  }, [refreshAuth, loadHistory]);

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
        setAuthUser(data.user);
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
          setAuthUser(data.user);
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
    setAuthUser(null);
    setHistory([]);
    window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: null }));
  };

  if (!authLoaded) {
    return (
      <AppShell active="profile">
        <div className="mx-auto max-w-[1040px] px-4 py-6 lg:px-8 lg:py-8">
          <SkeletonList rows={4} />
        </div>
      </AppShell>
    );
  }

  if (!user) {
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
    { label: "Phonies played", value: String(stats?.phoniesPlayed ?? 0) },
    { label: "Challenges won", value: String(stats?.challengesWon ?? 0) },
  ];

  const ratingCards: {
    key: RatingBucketKey;
    title: string;
    rating: number;
    accent: string;
    softBg: string;
  }[] = [
    {
      key: "cswRapid",
      title: "CSW24 (Rapid)",
      rating: user?.ratings.cswRapid ?? 1500,
      accent: "#87B3D1",
      softBg: "rgba(59, 120, 168, 0.14)",
    },
    {
      key: "cswRegular",
      title: "CSW24 (Regular)",
      rating: user?.ratings.cswRegular ?? 1500,
      accent: "#4EE2A4",
      softBg: "rgba(34, 153, 104, 0.16)",
    },
    {
      key: "cswBlitz",
      title: "CSW24 (Blitz)",
      rating: user?.ratings.cswBlitz ?? 1500,
      accent: "#F5B800",
      softBg: "rgba(245, 184, 0, 0.14)",
    },
    {
      key: "nwlRapid",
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
          <div className="rounded-[18px] border border-white/[0.08] bg-[#262421] p-4 sm:p-6 md:col-span-5">
            {user && (
              <>
                <div className="flex flex-col gap-3.5">
                  <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
                    <PlayerAvatar
                      src={editing ? avatarUrl : user.avatarUrl}
                      name={user.fullName}
                      size={56}
                      statusDot="online"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <h1
                          className="truncate text-lg font-bold tracking-tight text-white sm:text-xl"
                          style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
                        >
                          {user.fullName}
                        </h1>
                        <CountryFlag code={user.countryCode} size={17} />
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#9E998E]">
                        <span className="truncate">@{user.handle}</span>
                        <span>·</span>
                        <span className="font-semibold text-[#4EE2A4]">Online</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/settings"
                      className="flex min-h-[34px] items-center justify-center rounded-[8px] bg-[#33312D] px-3 py-1.5 text-[11px] font-bold whitespace-nowrap text-[#F5B800] hover:bg-[#3D3A35]"
                    >
                      Settings
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex min-h-[34px] cursor-pointer items-center justify-center rounded-[8px] bg-[#33312D] px-3 py-1.5 text-[11px] font-bold whitespace-nowrap text-[#9E998E] hover:text-white"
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
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#9E998E]">
              Game ratings
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#9E998E]">
              <span>
                Avg game: <strong className="tabular-nums text-white">{stats?.averageGame ?? 0}</strong> pts
              </span>
              <span className="text-white/25">·</span>
              <span>
                High game: <strong className="tabular-nums text-white">{stats?.highGame ?? 0}</strong>
              </span>
              <span className="text-white/25">·</span>
              <span>
                Best play: <strong className="tabular-nums text-white">{stats?.bestPlay ?? 0}</strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ratingCards.map((card) => {
              const bucket = stats?.bucketStats?.[card.key];
              return (
                <div
                  key={card.title}
                  className="flex flex-col overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#262421]"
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
                  <div className="flex-1 p-4">
                    <div
                      className="text-3xl font-extrabold leading-none tracking-tight tabular-nums"
                      style={{ color: card.accent, fontVariationSettings: '"wght" 820, "ROND" 100' }}
                    >
                      {card.rating}
                    </div>
                    <div className="mt-1 text-[11px] text-[#8C877D]">
                      {bucket?.lastUpdatedAt ? `on ${formatShortDate(bucket.lastUpdatedAt)}` : "Unplayed yet"}
                    </div>

                    <div className="mt-3.5 space-y-1 border-t border-white/[0.06] pt-3 text-xs tabular-nums">
                      {[
                        { label: "games played", val: bucket?.gamesPlayed ?? 0 },
                        { label: "average game", val: bucket?.averageGame ?? 0 },
                        { label: "average play", val: bucket?.averagePlay ?? 0 },
                        { label: "high game", val: bucket?.highGame ?? 0 },
                        { label: "best play", val: bucket?.bestPlay ?? 0 },
                        { label: "bingos", val: bucket?.bingos ?? 0 },
                      ].map((row) => (
                        <div key={row.label} className="flex items-center justify-between">
                          <span className="text-[#9E998E]">{row.label}</span>
                          <span className="font-bold text-white">{row.val}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="mt-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#9E998E]">
              Recent games
            </h2>
            <span className="text-xs text-[#9E998E]">
              <strong className="tabular-nums text-white">{history.length}</strong> finished games
            </span>
          </div>

          {historyLoading ? (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="animate-pulse overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#262421] p-4"
                >
                  <div className="h-5 w-24 rounded bg-white/[0.07]" />
                  <div className="mt-4 flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-white/[0.07]" />
                    <div className="h-3.5 w-28 rounded bg-white/[0.07]" />
                  </div>
                  <div className="mt-4 h-3 w-32 rounded bg-white/[0.05]" />
                </div>
              ))}
            </div>
          ) : history.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-[16px] border border-white/[0.08] bg-[#262421] px-5 py-10 text-center">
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
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {history.map((game) => {
                const headerTint =
                  game.result === "win"
                    ? "border-[#229968]/25 bg-[#229968]/16"
                    : game.result === "loss"
                      ? "border-[#E03E52]/25 bg-[#E03E52]/14"
                      : "border-white/[0.07] bg-white/[0.04]";
                const badgeTone =
                  game.result === "win"
                    ? "bg-[#229968] text-white"
                    : game.result === "loss"
                      ? "bg-[#E03E52] text-white"
                      : "bg-[#3D3A35] text-[#D8D3C8]";
                const hasDelta = game.rated && typeof game.ratingDelta === "number" && game.ratingDelta !== 0;

                return (
                  <div
                    key={game.id}
                    className="flex flex-col overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#262421] transition hover:border-white/[0.14]"
                  >
                    <div className={`flex items-start justify-between gap-2 border-b px-4 py-3 ${headerTint}`}>
                      <div className="min-w-0">
                        <div className="text-base font-extrabold leading-tight tabular-nums text-white">
                          {game.myScore} – {game.opponentScore}
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-[#B5AFA4]">
                          {formatRelativeTime(game.endedAt)}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-[7px] px-2 py-0.5 text-[10.5px] font-extrabold capitalize ${badgeTone}`}
                      >
                        {game.result}
                      </span>
                    </div>

                    <Link
                      href={`/game/${game.id}`}
                      className="flex flex-1 flex-col justify-between p-4 transition hover:bg-[#2E2C28]/60"
                    >
                      <div>
                        <div className="flex items-center gap-2.5">
                          <PlayerAvatar
                            src={game.opponent.avatarUrl}
                            name={game.opponent.name}
                            size={30}
                          />
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="break-words text-sm font-bold text-[#87B3D1]">
                              {game.opponent.name}
                            </span>
                            <CountryFlag code={game.opponent.countryCode} size={12} />
                          </div>
                        </div>

                        <div className="mt-2.5 text-[11.5px] font-semibold tabular-nums text-[#D8D3C8]">
                          {formatCompactFormatTag({
                            dictionary: game.dictionary,
                            minutesPerSide: game.minutesPerSide,
                            overtimeMaxSec: game.overtimeMaxSec,
                          })}
                        </div>
                        {game.seriesGameNumber && game.seriesGameNumber > 1 && (
                          <div className="mt-0.5 text-[11px] font-semibold text-[#F5B800]">
                            Rematch Series · Game {game.seriesGameNumber}
                          </div>
                        )}
                        <div className="mt-0.5 text-[11px] text-[#9E998E]">
                          {game.endReason || "Completed"} · {game.moveCount} turns
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5 text-[10px] font-extrabold tabular-nums">
                        <span
                          className={`rounded-[6px] px-1.5 py-0.5 ${
                            game.challengeRule === "void"
                              ? "bg-[#F5B800]/15 text-[#F5B800]"
                              : "bg-[#87B3D1]/15 text-[#87B3D1]"
                          }`}
                        >
                          {formatChallengeBadge(game.challengeRule)}
                        </span>
                        {hasDelta && game.ratingDelta !== undefined && (
                          <span
                            className={`rounded-[6px] px-1.5 py-0.5 ${
                              game.ratingDelta > 0
                                ? "bg-[#229968]/20 text-[#4EE2A4]"
                                : "bg-[#E03E52]/20 text-[#FF8A98]"
                            }`}
                          >
                            {formatRatingDelta(game.ratingDelta)}
                          </span>
                        )}
                        <span className="rounded-[6px] bg-white/[0.08] px-1.5 py-0.5 text-[#D8D3C8]">
                          {game.viewerWentFirst ? "1st" : "2nd"}
                        </span>
                      </div>
                    </Link>

                    <Link
                      href={`/watch/${game.id}?analyze=1`}
                      className="border-t border-white/[0.07] bg-[#21201D]/60 py-2.5 text-center text-xs font-extrabold text-[#87B3D1] transition hover:bg-[#33312D] hover:text-white"
                    >
                      Analyze
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="mt-8 rounded-[18px] border border-white/[0.08] bg-[#262421] p-6">
          <PasswordSecurityForm
            emailHint={user.email}
            onSignedOut={() => {
              setAuthUser(null);
              setHistory([]);
              window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: null }));
            }}
          />
        </section>
      </div>
    </AppShell>
  );
}
