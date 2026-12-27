"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  BOARD_THEMES,
  BoardTheme,
  DEFAULT_PREFERENCES,
  KoalaPreferences,
  PreferredMinutes,
  SoundVolume,
  TileStyle,
  normalizeSpotifyUri,
  tileStyleClassName,
} from "@/lib/preferences";
import { MUSIC_PRESETS, spotifyUriToUrl } from "./SpotifyMusicPanel";
import { playGameSound, playTactileCue } from "@/lib/soundEffects";
import { saveUserPreferences, useKoalaPreferences } from "@/lib/useKoalaPreferences";
import { AppShell, openAuthModal } from "./AppShell";
import { PageHeader } from "./lobby/LobbyBits";
import { useAuth } from "./AuthProvider";
import { PasswordSecurityForm } from "./PasswordSecurityForm";

type SettingsTab = "all" | "appearance" | "gameplay" | "board" | "spectator" | "audio" | "account";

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
    <div className="flex items-start justify-between gap-4 rounded-[12px] border border-line bg-rail px-4 py-3.5">
      <div>
        <label htmlFor={id} className="cursor-pointer text-[12.5px] font-bold text-ink">
          {label}
        </label>
        <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 cursor-pointer rounded-full border transition ${
          checked
            ? "border-emerald bg-emerald"
            : "border-line-strong bg-surface-3"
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
  const [prefs, updatePrefs, prefsHydrated] = useKoalaPreferences();
  const { user, authLoaded, refreshAuth, setAuthUser } = useAuth();
  const loadingUser = !authLoaded;
  const [activeTab, setActiveTab] = useState<SettingsTab>("all");
  const [saveFeedback, setSaveFeedback] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    void refreshAuth({ includeStats: false, includePlayers: false });
  }, [refreshAuth]);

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

  const showSection = (id: Exclude<SettingsTab, "all">) =>
    activeTab === "all" || activeTab === id;

  const theme = BOARD_THEMES[prefs.boardTheme];
  const tileClass = tileStyleClassName(prefs.tileStyle);

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: "all", label: "All settings" },
    { id: "appearance", label: "Appearance" },
    { id: "gameplay", label: "Gameplay" },
    { id: "board", label: "Board & Tiles" },
    { id: "spectator", label: "Spectator & Privacy" },
    { id: "audio", label: "Audio" },
    { id: "account", label: "Account & Data" },
  ];

  return (
    <AppShell active="settings">
      <div className="mx-auto max-w-[1040px] px-5 py-8 lg:px-8 lg:py-10">
        <PageHeader
          title="Settings & Preferences"
          description={
            loadingUser
              ? "Loading preferences..."
              : user
                ? `Signed in as @${user.handle} — changes sync across devices.`
                : "Saving locally on this browser. Sign in to sync across devices."
          }
          action={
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
                className="text-[11.5px] font-semibold text-muted transition hover:text-ink"
              >
                Back to lobby
              </Link>
            </div>
          }
        />

        {saveFeedback && (
          <div
            role="status"
            className="mt-4 flex items-center justify-between gap-3 rounded-[12px] border border-emerald/40 bg-emerald/15 px-4 py-2.5 text-xs font-semibold text-emerald-ink"
          >
            <span>{saveFeedback.text}</span>
            <button
              type="button"
              onClick={() => setSaveFeedback(null)}
              className="cursor-pointer text-[11px] font-bold text-ink/70 hover:text-ink"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Section Tabs */}
        <div className="mt-6 flex flex-wrap gap-1 rounded-[11px] bg-rail p-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                playTactileCue("tick");
                setActiveTab(tab.id);
              }}
              className={`min-h-[36px] cursor-pointer rounded-[8px] px-3 text-[11.5px] font-bold transition ${
                activeTab === tab.id
                  ? "bg-wash text-ink"
                  : "text-muted hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="mt-8 space-y-8">
          {/* 0. APPEARANCE */}
          {showSection("appearance") && (
            <section className="rounded-[16px] border border-line bg-surface p-6">
              <h2 className="text-[15px] font-bold text-ink">Appearance</h2>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                Choose how Koala looks. Your choice follows your account when signed in.
              </p>

              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { id: "dark" as const, label: "Dark", desc: "Warm clubroom. The default." },
                  { id: "light" as const, label: "Light", desc: "Warm paper. Easier in daylight." },
                  { id: "system" as const, label: "System", desc: "Match your device setting." },
                ].map((option) => {
                  const selected = prefsHydrated && prefs.appearance === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        playTactileCue("tick");
                        void applyPatch({ appearance: option.id });
                      }}
                      aria-pressed={selected}
                      className={`rounded-[12px] border p-3 text-left transition ${
                        selected
                          ? "border-gold/60 bg-gold/8"
                          : "border-line bg-surface-2 hover:border-line-strong"
                      }`}
                    >
                      <div className="flex h-16 w-full overflow-hidden rounded-[8px] border border-line">
                        {option.id === "system" ? (
                          <>
                            <div className="flex-1 bg-[#211F1C] p-2">
                              <div className="h-1.5 w-7 rounded-full bg-white/25" />
                              <div className="mt-1.5 h-1.5 w-10 rounded-full bg-white/12" />
                              <div className="mt-2 h-4 w-4 rounded-[2px] bg-[#F5B800]" />
                            </div>
                            <div className="flex-1 bg-[#F3F0E9] p-2">
                              <div className="h-1.5 w-7 rounded-full bg-black/20" />
                              <div className="mt-1.5 h-1.5 w-10 rounded-full bg-black/10" />
                              <div className="mt-2 h-4 w-4 rounded-[2px] bg-[#E3C29C]" />
                            </div>
                          </>
                        ) : (
                          <div
                            className={`flex-1 p-2 ${
                              option.id === "dark" ? "bg-[#211F1C]" : "bg-[#F3F0E9]"
                            }`}
                          >
                            <div
                              className={`h-1.5 w-7 rounded-full ${
                                option.id === "dark" ? "bg-white/25" : "bg-black/20"
                              }`}
                            />
                            <div
                              className={`mt-1.5 h-1.5 w-10 rounded-full ${
                                option.id === "dark" ? "bg-white/12" : "bg-black/10"
                              }`}
                            />
                            <div
                              className={`mt-2 h-4 w-4 rounded-[2px] ${
                                option.id === "dark" ? "bg-[#F5B800]" : "bg-[#E3C29C]"
                              }`}
                            />
                          </div>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-[13px] font-bold text-ink">{option.label}</span>
                        {selected ? (
                          <span className="text-[10.5px] font-bold text-gold-ink">Selected</span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                        {option.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

            </section>
          )}

          {/* 1. GAMEPLAY & DEFAULTS */}
          {showSection("gameplay") && (
            <section className="rounded-[16px] border border-line bg-surface p-6">
              <h2 className="text-[15px] font-bold text-ink">
                Gameplay &amp; lobby defaults
              </h2>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                Pre-fill new game tables, quick start speed, and move safety controls.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="pref-dict" className="text-[11.5px] font-bold text-muted">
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
                    className="mt-1.5 w-full rounded-[10px] border border-line bg-rail px-3 py-2.5 text-[13px] font-bold text-ink focus:border-gold focus:outline-none"
                  >
                    <option value="CSW24">CSW24 (International)</option>
                    <option value="NWL23">NWL23 (North America)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="pref-mins" className="text-[11.5px] font-bold text-muted">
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
                    className="mt-1.5 w-full rounded-[10px] border border-line bg-rail px-3 py-2.5 text-[13px] font-bold text-ink focus:border-gold focus:outline-none"
                  >
                    <option value={3}>3 min (Blitz)</option>
                    <option value={5}>5 min (Fast)</option>
                    <option value={10}>10 min (Rapid)</option>
                    <option value={15}>15 min (Club)</option>
                    <option value={30}>30 min (Classic)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="pref-rule" className="text-[11.5px] font-bold text-muted">
                    Challenge rule
                  </label>
                  <select
                    id="pref-rule"
                    value={prefs.defaultChallengeRule}
                    onChange={(e) =>
                      void applyPatch({
                        defaultChallengeRule: e.target.value as KoalaPreferences["defaultChallengeRule"],
                      })
                    }
                    className="mt-1.5 w-full rounded-[10px] border border-line bg-rail px-3 py-2.5 text-[13px] font-bold text-ink focus:border-gold focus:outline-none"
                  >
                    <option value="void">Void (instant reject)</option>
                    <option value="single">Single (free challenge)</option>
                    <option value="double">Double (lose turn if wrong)</option>
                    <option value="five">5-point bonus if wrong</option>
                    <option value="ten">10-point bonus if wrong</option>
                    <option value="triple">Triple (wrong side loses)</option>
                  </select>
                </div>

                <div className="flex flex-col justify-end">
                  <button
                    type="button"
                    onClick={() => void applyPatch({ defaultRated: !prefs.defaultRated })}
                    className={`flex cursor-pointer items-center justify-between rounded-[10px] border px-3 py-2 text-xs font-bold transition ${
                      prefs.defaultRated
                        ? "border-emerald/50 bg-emerald/15 text-emerald-ink"
                        : "border-line-strong bg-rail text-ink-3"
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
            <section className="rounded-[16px] border border-line bg-surface p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-[15px] font-bold text-ink">
                    Board &amp; tile appearance
                  </h2>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                    Applies across live matches, replays, and Watch Live boards.
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  <div>
                    <div className="text-[11.5px] font-bold text-muted">Board palette</div>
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
                                  ? "border-gold/60 bg-gold/8"
                                  : "border-line bg-rail hover:border-line-strong"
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
                                <div className="text-xs font-bold text-ink">{cfg.label}</div>
                                <div className="break-words text-[11px] leading-snug text-muted">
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
                    <div className="text-[11.5px] font-bold text-muted">Tile finish</div>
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
                              ? "border-gold bg-gold/8"
                              : "border-line bg-rail hover:border-line-strong"
                          }`}
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-xs font-extrabold ${tileStyleClassName(
                              opt.id,
                            )}`}
                          >
                            K
                          </span>
                          <span className="text-xs font-bold text-ink">{opt.label}</span>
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
                  <div className="text-[11.5px] font-bold text-muted">Live preview</div>
                  <div
                    className="mt-2 rounded-[14px] border border-line p-3 shadow-card"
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
            <section className="rounded-[16px] border border-line bg-surface p-6">
              <h2 className="text-[15px] font-bold text-ink">
                Spectator &amp; fair-play privacy
              </h2>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                Control what is visible when watching live tables or reviewing finished matches.
              </p>

              <div className="mt-4 space-y-3">
                <ToggleSwitch
                  id="pref-arena-racks"
                  checked={prefs.showArenaRacks}
                  onChange={(next) => void applyPatch({ showArenaRacks: next })}
                  label="Show live racks when watching matches"
                  description="Turn on to see live 7-tile racks while watching games; turn off to keep racks hidden until the match ends."
                />
                <ToggleSwitch
                  id="pref-auto-analyzer"
                  checked={prefs.autoOpenAnalyzer}
                  onChange={(next) => void applyPatch({ autoOpenAnalyzer: next })}
                  label="Auto-open Move Analyzer on finished matches"
                  description="Immediately open best-play suggestions when a match ends or when opening a completed game replay."
                />
              </div>

              <div className="mt-4 rounded-[12px] border border-sky/30 bg-sky/10 px-4 py-3 text-[11.5px] leading-relaxed text-sky-ink">
                <strong className="font-bold text-ink">Active match privacy:</strong>{" "}
                While playing at an active board, each player can only see their own rack — opponent
                racks are never shown on your game screen.
              </div>
            </section>
          )}

          {/* 4. AUDIO */}
          {showSection("audio") && (
            <section className="rounded-[16px] border border-line bg-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-bold text-ink">
                    Audio &amp; tactile cues
                  </h2>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                    Maple tile clacks, warm electric-piano turn chimes, and clock alerts that mix cleanly with your music.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => playTactileCue("tile")}
                    className="koala-btn-slate cursor-pointer rounded-[9px] px-2.5 py-1.5 text-[11px] font-bold"
                  >
                    Tile
                  </button>
                  <button
                    type="button"
                    onClick={() => playGameSound("makeMove")}
                    className="koala-btn-slate cursor-pointer rounded-[9px] px-2.5 py-1.5 text-[11px] font-bold"
                  >
                    Your move
                  </button>
                  <button
                    type="button"
                    onClick={() => playGameSound("oppMove")}
                    className="koala-btn-slate cursor-pointer rounded-[9px] px-2.5 py-1.5 text-[11px] font-bold"
                  >
                    Opp move
                  </button>
                  <button
                    type="button"
                    onClick={() => playGameSound("bingo")}
                    className="koala-btn-slate cursor-pointer rounded-[9px] px-2.5 py-1.5 text-[11px] font-bold"
                  >
                    Bingo
                  </button>
                </div>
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

                <div className="rounded-[12px] border border-line bg-rail px-4 py-3">
                  <div className="text-xs font-bold text-ink">Sound intensity</div>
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
                            ? "border-gold bg-gold text-[#181715]"
                            : "border-line-strong bg-surface text-ink-3 hover:text-ink"
                        }`}
                      >
                        {vol}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <ToggleSwitch
                  id="pref-music"
                  checked={prefs.musicEnabled}
                  onChange={(next) => void applyPatch({ musicEnabled: next })}
                  label="Show Spotify music player during games"
                  description="Opt-in embed on board pages. Free Spotify accounts hear ads and playlists shuffle — that is Spotify's free tier, not a bug."
                />
                {prefs.musicEnabled && (
                  <div className="mt-3 space-y-2.5">
                    <div>
                      <label htmlFor="music-preset" className="text-xs font-bold text-ink">
                        Playlist
                      </label>
                      <select
                        id="music-preset"
                        value={prefs.musicPlaylistUri}
                        onChange={(e) =>
                          void applyPatch({ musicPlaylistUri: e.target.value })
                        }
                        className="mt-1.5 min-h-[42px] w-full rounded-[10px] border border-line-strong bg-surface px-3 text-[13px] font-semibold text-ink"
                      >
                        {MUSIC_PRESETS.map((p) => (
                          <option key={p.uri} value={p.uri}>
                            {p.label}
                          </option>
                        ))}
                        {!MUSIC_PRESETS.some((p) => p.uri === prefs.musicPlaylistUri) && (
                          <option value={prefs.musicPlaylistUri}>Your playlist</option>
                        )}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="music-custom" className="text-xs font-bold text-ink">
                        Or paste your own Spotify playlist/album link
                      </label>
                      <input
                        id="music-custom"
                        key={prefs.musicPlaylistUri}
                        defaultValue={spotifyUriToUrl(prefs.musicPlaylistUri)}
                        placeholder="https://open.spotify.com/playlist/…"
                        onBlur={(e) => {
                          const next = normalizeSpotifyUri(e.target.value);
                          if (next && next !== prefs.musicPlaylistUri) {
                            void applyPatch({ musicPlaylistUri: next });
                          }
                        }}
                        className="mt-1.5 min-h-[42px] w-full rounded-[10px] border border-line-strong bg-surface px-3 text-[13px] text-ink placeholder:text-muted-2 focus:border-gold focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 5. ACCOUNT & DATA */}
          {showSection("account") && (
            <section className="rounded-[16px] border border-line bg-surface p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-bold text-ink">
                    Account &amp; notifications
                  </h2>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                    {user
                      ? `${user.fullName} (@${user.handle}) · ${user.email}`
                      : "Sign in to manage your password, challenge emails, and devices."}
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
                    className="koala-btn-slate cursor-pointer rounded-[10px] px-3.5 py-2 text-xs font-bold text-crimson-ink"
                  >
                    Reset defaults
                  </button>
                </div>
              </div>

              {user && (
                <div className="mt-5 space-y-5 border-t border-line pt-5">
                  <ToggleSwitch
                    id="pref-email-notifications"
                    checked={prefs.emailNotifications}
                    onChange={(next) => void applyPatch({ emailNotifications: next })}
                    label="Challenge emails"
                    description="Receive an email when someone sends you a direct table challenge."
                  />

                  <PasswordSecurityForm
                    emailHint={user.email}
                    onSignedOut={() => {
                      setAuthUser(null);
                      setSaveFeedback({
                        ok: true,
                        text: "Signed out everywhere.",
                      });
                      window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: null }));
                    }}
                  />
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </AppShell>
  );
}
