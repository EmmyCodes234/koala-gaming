"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { COUNTRIES, getDefaultAvatarUrl } from "@/lib/countries";
import type { PublicUser } from "@/server/authStore";
import type { UserGameHistoryItem } from "@/server/gameStore";
import { AppShell, openAuthModal } from "./AppShell";
import { useAuth } from "./AuthProvider";
import { PasswordSecurityForm } from "./PasswordSecurityForm";
import { PlayerProfileView } from "./PlayerProfileView";
import { KoalaIcon } from "./ScrabbleIcons";
import { SkeletonList } from "./skeleton/Skeleton";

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
        <div className="mx-auto max-w-[1040px] px-5 py-8 lg:px-8 lg:py-10">
          <SkeletonList rows={4} />
        </div>
      </AppShell>
    );
  }

  if (!user || user.isGuest) {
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
            {user?.isGuest ? "Claim your Koala profile" : "Sign in to view your profile"}
          </h1>
          <p className="mt-2 text-sm text-[#9E998E]">
            {user?.isGuest
              ? "You are currently playing as a guest. Create a handle to keep your recent games, earn CSW24/NWL23 ratings, and appear on leaderboards."
              : "Create your Koala handle to track ratings across CSW24 and NWL23, customize your avatar, and challenge open tables."}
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

  const headerActions = (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Link
        href="/ranks"
        className="flex min-h-[34px] items-center justify-center rounded-[8px] bg-[#33312D] px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap text-[#F5B800] hover:bg-[#3D3A35]"
      >
        Ranks
      </Link>
      <Link
        href="/analyze"
        className="flex min-h-[34px] items-center justify-center rounded-[8px] bg-[#33312D] px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap text-[#87B3D1] hover:bg-[#3D3A35]"
      >
        Study .gcg
      </Link>
      <Link
        href="/settings"
        className="flex min-h-[34px] items-center justify-center rounded-[8px] bg-[#33312D] px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap text-[#F5B800] hover:bg-[#3D3A35]"
      >
        Settings
      </Link>
      <button
        type="button"
        onClick={handleLogout}
        className="flex min-h-[34px] cursor-pointer items-center justify-center rounded-[8px] bg-[#33312D] px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap text-[#9E998E] hover:text-white"
      >
        Sign out
      </button>
    </div>
  );

  const profileExtras = (
    <>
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
  );

  const footerSection = (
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
  );

  return (
    <AppShell active="profile">
      <PlayerProfileView
        profileUser={user}
        stats={stats}
        history={history}
        historyLoading={historyLoading}
        isOwner
        avatarOverride={editing ? avatarUrl : user.avatarUrl}
        headerActions={headerActions}
        profileExtras={profileExtras}
        footerSection={footerSection}
      />
    </AppShell>
  );
}
