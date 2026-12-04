"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  BOARD_THEMES,
  BoardTheme,
  DEFAULT_PREFERENCES,
  KoalaPreferences,
  PreferredMinutes,
  SoundVolume,
  TileStyle,
  tileStyleClassName,
} from "@/lib/preferences";
import { playTactileCue } from "@/lib/soundEffects";
import { saveLocalPreferences, saveUserPreferences, useKoalaPreferences } from "@/lib/useKoalaPreferences";
import type { PrivateUser } from "@/server/authStore";
import { AppShell, openAuthModal } from "./AppShell";

type SettingsTab = "all" | "gameplay" | "board" | "spectator" | "audio" | "account";

function ToggleSwitch({
  id,
  checked,
  onChange,
  label,
  description,
}: {
  id: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-[12px] border border-white/[0.06] bg-[#21201D] px-4 py-3">
      <div>
        <label htmlFor={id} className="cursor-pointer text-xs font-bold text-white">
          {label}
        </label>
        <p className="mt-0.5 text-[11px] leading-relaxed text-[#9E998E]">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
          checked
            ? "border-[#229968] bg-[#229968]"
            : "border-white/[0.15] bg-[#33312D]"
        }`}
      >
        <span
          className={`block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5.5" : "translate-x-0.5"
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsClient() {
  const [prefs, updatePrefs] = useKoalaPreferences();
  const [activeTab, setActiveTab] = useState<SettingsTab>("all");
  const [user, setUser] = useState<PrivateUser | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [saveFeedback, setSaveFeedback] = useState<{ text: string; ok: boolean } | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [securityMsg, setSecurityMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busySecurity, setBusySecurity] = useState(false);

  const loadAccount = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me?lite=1&players=0", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { user?: PrivateUser | null };
      setUser(data.user ?? null);
      if (data.user?.preferences) {
        saveLocalPreferences(data.user.preferences);
      }
    } finally {
      setLoadingUser(false);
    }
  }, []);

  useEffect(() => {
    void loadAccount();
    const onAuth = () => void loadAccount();
    window.addEventListener("koala-auth-changed", onAuth);
    return () => window.removeEventListener("koala-auth-changed", onAuth);
  }, [loadAccount]);

  const applyPatch = async (patch: Partial<KoalaPreferences>) => {
    await updatePrefs(patch, Boolean(user));
    setSaveFeedback({
      ok: true,
      text: user ? "Saved and synced to your account." : "Saved locally on this browser.",
    });
  };

  const handleResetDefaults = async () => {
    await updatePrefs({ ...DEFAULT_PREFERENCES }, Boolean(user));
    if (user) {
      await saveUserPreferences(DEFAULT_PREFERENCES);
    }
    setSaveFeedback({
      ok: true,
      text: user
        ? "Preferences reset to defaults and synced."
        : "Preferences reset to defaults.",
    });
  };

  const handleClearLocalNotes = () => {
    if (typeof window === "undefined") return;
    let cleared = 0;
    try {
      const toDelete: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith("koala-notes-")) toDelete.push(k);
      }
      for (const k of toDelete) {
        window.localStorage.removeItem(k);
        cleared += 1;
      }
    } catch {
      // ignore storage failure
    }
    setSaveFeedback({
      ok: true,
      text: cleared > 0 ? `Cleared ${cleared} saved scratchpad note${cleared === 1 ? "" : "s"}.` : "No scratchpad notes stored.",
    });
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusySecurity(true);
    setSecurityMsg(null);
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
        setSecurityMsg({ ok: false, text: data.error ?? "Could not update password." });
      } else {
        setCurrentPassword("");
        setNewPassword("");
        setSecurityMsg({ ok: true, text: "Password updated and older sessions revoked." });
      }
    } finally {
      setBusySecurity(false);
    }
  };

  const handleSignOutEverywhere = async () => {
    setBusySecurity(true);
    try {
      const res = await fetch("/api/auth/security", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revoke_all_sessions" }),
      });
      if (res.ok) {
        setUser(null);
        setSecurityMsg({ ok: true, text: "Signed out across all active devices." });
        window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: null }));
      }
    } finally {
      setBusySecurity(false);
    }
  };

  const showSection = (id: Exclude<SettingsTab, "all">) =>
    activeTab === "all" || activeTab === id;

  const theme = BOARD_THEMES[prefs.boardTheme];
  const tileClass = tileStyleClassName(prefs.tileStyle);

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: "all", label: "All settings" },
    { id: "gameplay", label: "Gameplay" },
    { id: "board", label: "Board & Tiles" },
    { id: "spectator", label: "Spectator & Privacy" },
    { id: "audio", label: "Audio" },
    { id: "account", label: "Account & Data" },
  ];

  return (
    <AppShell active="settings">
      <div className="mx-auto max-w-[1040px] px-4 py-6 lg:px-8 lg:py-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1
              className="text-2xl tracking-[-0.02em] text-white"
              style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
            >
              Settings &amp; Preferences
            </h1>
            <p className="mt-1 text-xs text-[#9E998E]">
              {loadingUser
                ? "Loading preferences..."
                : user
                  ? `Signed in as @${user.handle} — changes sync across devices.`
                  : "Saving locally on this browser. Sign in to sync across devices."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!loadingUser && !user && (
              <button
                type="button"
                onClick={() => openAuthModal("signin")}
                className="koala-btn-amber cursor-pointer rounded-[10px] px-3.5 py-2 text-xs font-extrabold"
              >
                Sign in to sync
              </button>
            )}
            <Link
              href="/play"
              className="koala-btn-slate rounded-[10px] px-3.5 py-2 text-xs font-bold"
            >
              Back to lobby
            </Link>
          </div>
        </div>

        {saveFeedback && (
          <div
            role="status"
            className="mt-4 flex items-center justify-between gap-3 rounded-[12px] border border-[#229968]/40 bg-[#229968]/15 px-4 py-2.5 text-xs font-semibold text-[#4EE2A4]"
          >
            <span>{saveFeedback.text}</span>
            <button
              type="button"
              onClick={() => setSaveFeedback(null)}
              className="cursor-pointer text-[11px] font-bold text-white/70 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Section Tabs */}
        <div className="mt-5 flex flex-wrap gap-1.5 border-b border-white/[0.08] pb-3">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                playTactileCue("tick");
                setActiveTab(tab.id);
              }}
              className={`cursor-pointer rounded-[10px] px-3 py-1.5 text-xs font-bold transition ${
                activeTab === tab.id
                  ? "bg-[#F5B800] text-[#181715]"
                  : "bg-[#262421] text-[#C8C3B8] hover:bg-[#33312D] hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="mt-6 space-y-6">
          {/* 1. GAMEPLAY & DEFAULTS */}
          {showSection("gameplay") && (
            <section className="rounded-[18px] border border-white/[0.08] bg-[#262421] p-6">
              <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#9E998E]">
                Gameplay &amp; lobby defaults
              </h2>
              <p className="mt-1 text-xs text-[#C8C3B8]">
                Pre-fill new game tables, quick start speed, and move safety controls.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="pref-dict" className="text-[11px] font-bold text-[#9E998E]">
                    Default lexicon
                  </label>
                  <select
                    id="pref-dict"
                    value={prefs.defaultDictionary}
                    onChange={(e) =>
                      void applyPatch({
                        defaultDictionary: e.target.value === "NWL23" ? "NWL23" : "CSW24",
                      })
                    }
                    className="mt-1.5 w-full rounded-[10px] border border-white/[0.1] bg-[#21201D] px-3 py-2 text-xs font-bold text-white focus:border-[#F5B800] focus:outline-none"
                  >
                    <option value="CSW24">CSW24 (International)</option>
                    <option value="NWL23">NWL23 (North America)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="pref-mins" className="text-[11px] font-bold text-[#9E998E]">
                    Default clock
                  </label>
                  <select
                    id="pref-mins"
                    value={prefs.defaultMinutes}
                    onChange={(e) =>
                      void applyPatch({
                        defaultMinutes: Number(e.target.value) as PreferredMinutes,
                      })
                    }
                    className="mt-1.5 w-full rounded-[10px] border border-white/[0.1] bg-[#21201D] px-3 py-2 text-xs font-bold text-white focus:border-[#F5B800] focus:outline-none"
                  >
                    <option value={3}>3 min (Blitz)</option>
                    <option value={5}>5 min (Fast)</option>
                    <option value={10}>10 min (Rapid)</option>
                    <option value={15}>15 min (Club)</option>
                    <option value={30}>30 min (Classic)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="pref-rule" className="text-[11px] font-bold text-[#9E998E]">
                    Challenge rule
                  </label>
                  <select
                    id="pref-rule"
                    value={prefs.defaultChallengeRule}
                    onChange={(e) =>
                      void applyPatch({
                        defaultChallengeRule: e.target.value as "void" | "double" | "five",
                      })
                    }
                    className="mt-1.5 w-full rounded-[10px] border border-white/[0.1] bg-[#21201D] px-3 py-2 text-xs font-bold text-white focus:border-[#F5B800] focus:outline-none"
                  >
                    <option value="void">Void (instant reject)</option>
                    <option value="double">Double challenge</option>
                    <option value="five">5-point penalty</option>
                  </select>
                </div>

                <div className="flex flex-col justify-end">
                  <button
                    type="button"
                    onClick={() => void applyPatch({ defaultRated: !prefs.defaultRated })}
                    className={`flex cursor-pointer items-center justify-between rounded-[10px] border px-3 py-2 text-xs font-bold transition ${
                      prefs.defaultRated
                        ? "border-[#229968]/50 bg-[#229968]/15 text-[#4EE2A4]"
                        : "border-white/[0.1] bg-[#21201D] text-[#C8C3B8]"
                    }`}
                  >
                    <span>Rated by default</span>
                    <span>{prefs.defaultRated ? "On" : "Off"}</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                <ToggleSwitch
                  id="pref-confirm-moves"
                  checked={prefs.confirmMoves}
                  onChange={(next) => void applyPatch({ confirmMoves: next })}
                  label="Confirm before submitting a word"
                  description="Require a quick second click on Play/Enter so misclicks never submit an unintended word."
                />
                <ToggleSwitch
                  id="pref-live-word-check"
                  checked={prefs.showLiveWordCheck}
                  onChange={(next) => void applyPatch({ showLiveWordCheck: next })}
                  label="Live score & word validity preview (Void mode)"
                  description="Show instant dictionary check and point totals as you place drafted tiles on the board."
                />
              </div>
            </section>
          )}

          {/* 2. BOARD & TILES */}
          {showSection("board") && (
            <section className="rounded-[18px] border border-white/[0.08] bg-[#262421] p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#9E998E]">
                    Board &amp; tile appearance
                  </h2>
                  <p className="mt-1 text-xs text-[#C8C3B8]">
                    Applies across live matches, replays, and Watch Live boards.
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  <div>
                    <div className="text-[11px] font-bold text-[#9E998E]">Board palette</div>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(Object.entries(BOARD_THEMES) as [BoardTheme, (typeof BOARD_THEMES)[BoardTheme]][]).map(
                        ([key, cfg]) => {
                          const selected = prefs.boardTheme === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => void applyPatch({ boardTheme: key })}
                              className={`flex cursor-pointer items-center gap-3 rounded-[12px] border p-3 text-left transition ${
                                selected
                                  ? "border-[#F5B800] bg-[#2F2C27]"
                                  : "border-white/[0.08] bg-[#21201D] hover:border-white/20"
                              }`}
                            >
                              <div
                                className="grid h-9 w-9 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-[7px] border border-black/30"
                                style={{ backgroundColor: cfg.cellBg }}
                              >
                                <span style={{ backgroundColor: cfg.twBg }} />
                                <span style={{ backgroundColor: cfg.cellBg }} />
                                <span style={{ backgroundColor: cfg.tlBg }} />
                                <span style={{ backgroundColor: cfg.dwBg }} />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white">{cfg.label}</div>
                                <div className="truncate text-[10.5px] text-[#9E998E]">
                                  {cfg.description}
                                </div>
                              </div>
                            </button>
                          );
                        },
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold text-[#9E998E]">Tile finish</div>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: "ivory", label: "Classic Ivory" },
                          { id: "maple", label: "Warm Maple" },
                          { id: "onyx", label: "Graphite Onyx" },
                        ] as { id: TileStyle; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => void applyPatch({ tileStyle: opt.id })}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-[12px] border px-3 py-2.5 transition ${
                            prefs.tileStyle === opt.id
                              ? "border-[#F5B800] bg-[#2F2C27]"
                              : "border-white/[0.08] bg-[#21201D] hover:border-white/20"
                          }`}
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-xs font-extrabold ${tileStyleClassName(
                              opt.id,
                            )}`}
                          >
                            K
                          </span>
                          <span className="text-xs font-bold text-white">{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <ToggleSwitch
                      id="pref-coords"
                      checked={prefs.showBoardCoords}
                      onChange={(next) => void applyPatch({ showBoardCoords: next })}
                      label="Show A–O / 1–15 coordinates"
                      description="Display row and column labels around the board."
                    />
                    <ToggleSwitch
                      id="pref-last-move"
                      checked={prefs.highlightLastMove}
                      onChange={(next) => void applyPatch({ highlightLastMove: next })}
                      label="Highlight last played word"
                      description="Tint the opponent's most recent tiles in gold."
                    />
                  </div>
                </div>

                {/* Live Board Mini-Preview */}
                <div className="lg:col-span-5">
                  <div className="text-[11px] font-bold text-[#9E998E]">Live preview</div>
                  <div
                    className="mt-2 rounded-[14px] border border-white/[0.08] p-3 shadow-lg"
                    style={{ backgroundColor: theme.frameBg }}
                  >
                    {prefs.showBoardCoords && (
                      <div className="mb-1 grid grid-cols-5 pl-4 text-center text-[9px] font-bold text-white/45">
                        {["F", "G", "H", "I", "J"].map((c) => (
                          <span key={c}>{c}</span>
                        ))}
                      </div>
                    )}
                    <div className="flex items-stretch gap-1.5">
                      {prefs.showBoardCoords && (
                        <div className="grid w-3 grid-rows-5 items-center text-right text-[9px] font-bold text-white/45">
                          {[6, 7, 8, 9, 10].map((r) => (
                            <span key={r}>{r}</span>
                          ))}
                        </div>
                      )}
                      <div
                        className="grid flex-1 grid-cols-5 grid-rows-5 gap-[1px] overflow-hidden rounded-[8px] border border-black/30 p-[1px]"
                        style={{ backgroundColor: theme.gridBg }}
                      >
                        {[
                          { b: "TL", l: null },
                          { b: null, l: null },
                          { b: "TW", l: null },
                          { b: null, l: null },
                          { b: "DL", l: null },
                          { b: null, l: null },
                          { b: "DW", l: null },
                          { b: null, l: "K", p: 5, last: true },
                          { b: null, l: "O", p: 1, last: true },
                          { b: null, l: "A", p: 1, last: true },
                          { b: "DL", l: null },
                          { b: null, l: "L", p: 1 },
                          { b: null, l: "A", p: 1 },
                          { b: null, l: null },
                          { b: "DL", l: null },
                          { b: null, l: null },
                          { b: "TL", l: null },
                          { b: null, l: null },
                          { b: "DW", l: null },
                          { b: null, l: null },
                          { b: null, l: null },
                          { b: null, l: null },
                          { b: "DL", l: null },
                          { b: null, l: null },
                          { b: "TL", l: null },
                        ].map((cell, idx) => {
                          if (cell.l) {
                            const useGold = cell.last && prefs.highlightLastMove;
                            return (
                              <div
                                key={idx}
                                className="flex aspect-square items-center justify-center p-0.5"
                                style={{ backgroundColor: theme.cellBg }}
                              >
                                <span
                                  className={`relative flex h-full w-full items-center justify-center rounded-[4px] text-xs font-extrabold ${
                                    useGold ? "koala-tile-gold" : tileClass
                                  }`}
                                >
                                  {cell.l}
                                  <span className="absolute right-0.5 bottom-0.5 text-[7px] font-bold opacity-65">
                                    {cell.p}
                                  </span>
                                </span>
                              </div>
                            );
                          }
                          const bg =
                            cell.b === "TW"
                              ? theme.twBg
                              : cell.b === "DW"
                                ? theme.dwBg
                                : cell.b === "TL"
                                  ? theme.tlBg
                                  : cell.b === "DL"
                                    ? theme.dlBg
                                    : theme.cellBg;
                          const color =
                            cell.b === "TW" || cell.b === "TL"
                              ? "#FFF8F7"
                              : cell.b === "DW"
                                ? "#5C1B1B"
                                : cell.b === "DL"
                                  ? "#143752"
                                  : theme.cellText;
                          return (
                            <div
                              key={idx}
                              className="flex aspect-square items-center justify-center text-[9px] font-extrabold"
                              style={{ backgroundColor: bg, color }}
                            >
                              {cell.b === "TW"
                                ? "3W"
                                : cell.b === "DW"
                                  ? "2W"
                                  : cell.b === "TL"
                                    ? "3L"
                                    : cell.b === "DL"
                                      ? "2L"
                                      : ""}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 3. SPECTATOR & PRIVACY */}
          {showSection("spectator") && (
            <section className="rounded-[18px] border border-white/[0.08] bg-[#262421] p-6">
              <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#9E998E]">
                Spectator &amp; fair-play privacy
              </h2>
              <p className="mt-1 text-xs text-[#C8C3B8]">
                Control what is visible when watching live tables or reviewing finished matches.
              </p>

              <div className="mt-4 space-y-3">
                <ToggleSwitch
                  id="pref-arena-racks"
                  checked={prefs.showArenaRacks}
                  onChange={(next) => void applyPatch({ showArenaRacks: next })}
                  label="Show live racks in Bot-vs-Bot Arena exhibitions"
                  description="Turn on to see each bot's active 7-tile rack while watching Arena matches; turn off to keep racks hidden until the match ends for spoiler-free guessing."
                />
                <ToggleSwitch
                  id="pref-auto-analyzer"
                  checked={prefs.autoOpenAnalyzer}
                  onChange={(next) => void applyPatch({ autoOpenAnalyzer: next })}
                  label="Auto-open Move Analyzer on finished matches"
                  description="Immediately open best-play suggestions when a match ends or when opening a completed game replay."
                />
              </div>

              <div className="mt-4 rounded-[12px] border border-[#3B78A8]/30 bg-[#3B78A8]/10 px-4 py-3 text-[11.5px] leading-relaxed text-[#C7DDF0]">
                <strong className="font-bold text-white">Anti-cheat rule for live human games:</strong>{" "}
                Live human-vs-human and 1v1 human-vs-bot matches always keep spectator racks hidden
                server-side until the match finishes so players cannot peak at an opponent&apos;s
                rack from another tab.
              </div>
            </section>
          )}

          {/* 4. AUDIO */}
          {showSection("audio") && (
            <section className="rounded-[18px] border border-white/[0.08] bg-[#262421] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#9E998E]">
                    Audio &amp; tactile cues
                  </h2>
                  <p className="mt-1 text-xs text-[#C8C3B8]">
                    Wood-tile placement clacks, match start chimes, and UI ticks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => playTactileCue("tile")}
                  className="koala-btn-slate cursor-pointer rounded-[10px] px-3.5 py-2 text-xs font-bold"
                >
                  Test tile sound
                </button>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                <ToggleSwitch
                  id="pref-sound"
                  checked={prefs.soundEnabled}
                  onChange={(next) => {
                    void applyPatch({ soundEnabled: next });
                    if (next) setTimeout(() => playTactileCue("tile"), 30);
                  }}
                  label="Enable board & tile sound effects"
                  description="Synced with the sidebar mute toggle."
                />

                <div className="rounded-[12px] border border-white/[0.06] bg-[#21201D] px-4 py-3">
                  <div className="text-xs font-bold text-white">Sound intensity</div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(["soft", "medium", "crisp"] as SoundVolume[]).map((vol) => (
                      <button
                        key={vol}
                        type="button"
                        disabled={!prefs.soundEnabled}
                        onClick={() => {
                          void applyPatch({ soundVolume: vol });
                          setTimeout(() => playTactileCue("tile"), 30);
                        }}
                        className={`cursor-pointer rounded-[9px] border py-1.5 text-xs font-bold capitalize transition disabled:opacity-40 ${
                          prefs.soundVolume === vol
                            ? "border-[#F5B800] bg-[#F5B800] text-[#181715]"
                            : "border-white/[0.1] bg-[#262421] text-[#C8C3B8] hover:text-white"
                        }`}
                      >
                        {vol}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 5. ACCOUNT & DATA */}
          {showSection("account") && (
            <section className="rounded-[18px] border border-white/[0.08] bg-[#262421] p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#9E998E]">
                    Account, security &amp; browser data
                  </h2>
                  <p className="mt-1 text-xs text-[#C8C3B8]">
                    {user
                      ? `${user.fullName} (@${user.handle}) · ${user.email}`
                      : "Sign in to manage password and cross-device sessions."}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {user && (
                    <Link
                      href="/profile"
                      className="koala-btn-slate rounded-[10px] px-3.5 py-2 text-xs font-bold"
                    >
                      Edit profile &amp; ratings
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleClearLocalNotes}
                    className="koala-btn-slate cursor-pointer rounded-[10px] px-3.5 py-2 text-xs font-bold"
                  >
                    Clear local notes
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResetDefaults()}
                    className="koala-btn-slate cursor-pointer rounded-[10px] px-3.5 py-2 text-xs font-bold text-[#FF8A98]"
                  >
                    Reset defaults
                  </button>
                </div>
              </div>

              {user && (
                <div className="mt-5 border-t border-white/[0.07] pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-bold text-white">Password &amp; sessions</h3>
                      <p className="mt-0.5 text-[11px] text-[#9E998E]">
                        Changing your password revokes all older sessions automatically.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busySecurity}
                      onClick={handleSignOutEverywhere}
                      className="cursor-pointer rounded-[10px] border border-[#E03E52]/35 bg-[#E03E52]/15 px-3.5 py-2 text-xs font-bold text-[#FF8A98] transition hover:bg-[#E03E52]/25 disabled:opacity-50"
                    >
                      Sign out all devices
                    </button>
                  </div>

                  {securityMsg && (
                    <div
                      role="alert"
                      className={`mt-3 rounded-[10px] border px-3 py-2 text-xs font-semibold ${
                        securityMsg.ok
                          ? "border-[#229968]/40 bg-[#229968]/15 text-[#4EE2A4]"
                          : "border-[#E03E52]/40 bg-[#E03E52]/15 text-[#FF8A98]"
                      }`}
                    >
                      {securityMsg.text}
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
                      disabled={busySecurity}
                      className="koala-btn-amber cursor-pointer rounded-[10px] px-4 py-2 text-xs font-extrabold disabled:opacity-50"
                    >
                      Update password
                    </button>
                  </form>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </AppShell>
  );
}
