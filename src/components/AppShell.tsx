"use client";

import Link from "next/link";
import { ReactNode, useCallback, useEffect, useState } from "react";
import { isSoundEnabled, playTactileCue, setSoundEnabled } from "@/lib/soundEffects";
import { saveLocalPreferences } from "@/lib/useKoalaPreferences";
import type { PrivateUser, PublicUser } from "@/server/authStore";
import { AuthModal } from "./AuthModal";
import { CountryFlag } from "./CountryFlag";
import { PlayerAvatar } from "./PlayerAvatar";
import {
  ChatTileIcon,
  NavBots3DIcon,
  NavEvents3DIcon,
  NavKoalaLogo3D,
  NavPlay3DIcon,
  NavSeeks3DIcon,
  NavWatch3DIcon,
  PairArrowsIcon,
  PlusTileIcon,
  SearchTileIcon,
  SettingsGearIcon,
  SoundWaveIcon,
} from "./ScrabbleIcons";

export type NavSection = "play" | "watch" | "bots" | "events" | "seeks" | "profile" | "settings";

export function openAuthModal(tab: "signin" | "signup" = "signup") {
  window.dispatchEvent(new CustomEvent("koala-open-auth", { detail: { tab } }));
}

export function AppShell({
  active,
  compact = false,
  lockDesktopHeight = false,
  children,
}: {
  active: NavSection;
  compact?: boolean;
  lockDesktopHeight?: boolean;
  children: ReactNode;
}) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState<PublicUser[]>([]);
  const [friendsDrawerOpen, setFriendsDrawerOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [soundOn, setSoundOn] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<"signin" | "signup">("signup");

  const refreshMe = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me?lite=1", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        user?: PrivateUser | null;
        onlinePlayers?: PublicUser[];
      };
      setUser(data.user ?? null);
      setOnlinePlayers(data.onlinePlayers ?? []);
      if (data.user?.preferences) {
        saveLocalPreferences(data.user.preferences);
      }
    } catch {
      // ignore network error
    }
  }, []);

  useEffect(() => {
    setSoundOn(isSoundEnabled());
    void refreshMe();

    const onAuthChanged = (e: Event) => {
      const ce = e as CustomEvent<PublicUser | null>;
      setUser(ce.detail ?? null);
      void refreshMe();
    };
    const onOpenAuth = (e: Event) => {
      const ce = e as CustomEvent<{ tab?: "signin" | "signup" }>;
      setAuthInitialTab(ce.detail?.tab ?? "signup");
      setAuthModalOpen(true);
    };

    const onPrefsChanged = () => setSoundOn(isSoundEnabled());
    window.addEventListener("koala-auth-changed", onAuthChanged);
    window.addEventListener("koala-open-auth", onOpenAuth);
    window.addEventListener("koala-preferences-changed", onPrefsChanged);
    return () => {
      window.removeEventListener("koala-auth-changed", onAuthChanged);
      window.removeEventListener("koala-open-auth", onOpenAuth);
      window.removeEventListener("koala-preferences-changed", onPrefsChanged);
    };
  }, [refreshMe]);

  useEffect(() => {
    if (!friendsDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFriendsDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [friendsDrawerOpen]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) playTactileCue("tile");
  };

  const navItems: {
    id: Exclude<NavSection, "profile" | "settings">;
    label: string;
    href: string;
    Icon: typeof NavPlay3DIcon;
  }[] = [
    { id: "play", label: "Play", href: "/play", Icon: NavPlay3DIcon },
    { id: "watch", label: "Watch", href: "/watch", Icon: NavWatch3DIcon },
    { id: "bots", label: "Bots", href: "/bots", Icon: NavBots3DIcon },
    { id: "events", label: "Events", href: "/events", Icon: NavEvents3DIcon },
    { id: "seeks", label: "Seeks", href: "/seeks", Icon: NavSeeks3DIcon },
  ];

  const filteredPlayers = onlinePlayers.filter(
    (p) =>
      p.fullName.toLowerCase().includes(searchText.toLowerCase()) ||
      p.handle.toLowerCase().includes(searchText.toLowerCase()),
  );

  return (
    <div
      className={`koala-skeleton-dark min-h-dvh bg-[#2B2926] text-[#F5F3EE] antialiased ${
        lockDesktopHeight ? "lg:h-dvh lg:overflow-hidden" : ""
      }`}
    >
      {/* Fixed Viewport-Height Espresso Rail */}
      <aside
        className={`hidden shrink-0 flex-col justify-between border-r border-white/[0.06] bg-[#21201D] lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:h-dvh ${
          compact ? "w-[72px] items-center px-2 py-4" : "w-[178px] px-2.5 py-3.5"
        }`}
      >
        <div>
          <Link
            href="/"
            onClick={() => playTactileCue("tick")}
            className={`mb-4 flex items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-[21px] leading-none tracking-[-0.03em] text-white transition hover:bg-[#2B2926]/60 ${
              compact ? "justify-center" : ""
            }`}
            style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
          >
            <NavKoalaLogo3D size={30} className="shrink-0" />
            <span className={compact ? "hidden" : ""}>Koala.</span>
          </Link>

          <nav className="space-y-1">
            {navItems.map(({ id, label, href, Icon }) => {
              const isCurrent = active === id;
              return (
                <Link
                  key={id}
                  href={href}
                  title={label}
                  aria-current={isCurrent ? "page" : undefined}
                  onClick={() => playTactileCue("tick")}
                  className={`relative flex items-center gap-3 rounded-[10px] px-2.5 py-2 text-[14px] font-bold transition duration-150 ${
                    compact ? "justify-center" : ""
                  } ${
                    isCurrent
                      ? "bg-[#2B2926] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                      : "text-[#D4CFC5] hover:bg-[#2B2926]/70 hover:text-white"
                  }`}
                >
                  {isCurrent && !compact && (
                    <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-[#F5B800]" />
                  )}
                  <Icon
                    size={28}
                    className="shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]"
                  />
                  <span className={compact ? "hidden" : ""}>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Utility Stack — Always Visible */}
        <div className="space-y-1.5 pt-2">
          <button
            type="button"
            onClick={() => {
              playTactileCue("tick");
              setFriendsDrawerOpen(true);
            }}
            title="Search players"
            className={`flex w-full cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-1.5 text-[13px] font-bold text-[#9E998E] transition hover:bg-[#2B2926] hover:text-white ${
              compact ? "justify-center" : ""
            }`}
          >
            <SearchTileIcon size={17} className="shrink-0" />
            <span className={compact ? "hidden" : ""}>Search</span>
          </button>

          {user ? (
            <Link
              href="/profile"
              onClick={() => playTactileCue("tick")}
              title="View profile"
              className={`flex items-center gap-2 rounded-[10px] px-2 py-1.5 transition ${
                active === "profile"
                  ? "bg-[#2B2926] text-white"
                  : "text-[#D4CFC5] hover:bg-[#2B2926]"
              } ${compact ? "justify-center" : ""}`}
            >
              <PlayerAvatar
                src={user.avatarUrl}
                name={user.fullName}
                size={28}
                statusDot="online"
              />
              <div className={`min-w-0 flex-1 ${compact ? "hidden" : ""}`}>
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[12.5px] font-bold">@{user.handle}</span>
                  <CountryFlag code={user.countryCode} size={13} />
                </div>
              </div>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal("signup")}
              className={`koala-btn-amber flex w-full cursor-pointer items-center justify-center rounded-[10px] py-2 text-xs font-extrabold ${
                compact ? "px-1" : "px-3"
              }`}
            >
              {compact ? "+" : "Sign up"}
            </button>
          )}

          {compact ? (
            <Link
              href="/settings"
              onClick={() => playTactileCue("tick")}
              aria-label="Settings & preferences"
              title="Settings & preferences"
              className={`flex w-full items-center justify-center rounded-[9px] py-1.5 transition hover:bg-[#2B2926] hover:text-white ${
                active === "settings" ? "bg-[#2B2926] text-[#F5B800]" : "text-[#8C877D]"
              }`}
            >
              <SettingsGearIcon size={17} />
            </Link>
          ) : (
            <div className="grid grid-cols-4 border-t border-white/[0.06] pt-1.5 text-[#8C877D]">
              <button
                type="button"
                onClick={() => {
                  playTactileCue("tick");
                  setFriendsDrawerOpen(true);
                }}
                aria-label="Players online"
                title="Players online"
                className="flex cursor-pointer items-center justify-center rounded-[8px] py-1.5 transition hover:bg-[#2B2926] hover:text-white"
              >
                <PairArrowsIcon size={16} />
              </button>
              <Link
                href="/profile"
                onClick={() => playTactileCue("tick")}
                aria-label="Profile & ratings"
                title="Profile & ratings"
                className={`flex items-center justify-center rounded-[8px] py-1.5 transition hover:bg-[#2B2926] hover:text-white ${
                  active === "profile" ? "text-[#F5B800]" : ""
                }`}
              >
                <ChatTileIcon size={16} />
              </Link>
              <button
                type="button"
                onClick={toggleSound}
                aria-label={soundOn ? "Mute tile audio" : "Enable tile audio"}
                title={soundOn ? "Sound on" : "Muted"}
                className={`flex cursor-pointer items-center justify-center rounded-[8px] py-1.5 transition hover:bg-[#2B2926] hover:text-white ${
                  soundOn ? "text-[#229968]" : "text-[#8C877D]"
                }`}
              >
                <SoundWaveIcon size={16} muted={!soundOn} />
              </button>
              <Link
                href="/settings"
                onClick={() => playTactileCue("tick")}
                aria-label="Settings & preferences"
                title="Settings & preferences"
                className={`flex items-center justify-center rounded-[8px] py-1.5 transition hover:bg-[#2B2926] hover:text-white ${
                  active === "settings" ? "text-[#F5B800]" : ""
                }`}
              >
                <SettingsGearIcon size={16} />
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div
        className={`flex min-w-0 flex-1 flex-col pb-[calc(4.25rem+env(safe-area-inset-bottom))] lg:pb-0 ${
          lockDesktopHeight ? "lg:h-dvh" : "min-h-dvh"
        } ${compact ? "lg:pl-[72px]" : "lg:pl-[178px]"}`}
      >
        {/* Mobile Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-white/[0.07] bg-[#21201D] px-3 sm:px-4 lg:hidden">
          <Link
            href="/"
            className="inline-flex min-w-0 shrink-0 items-center gap-1.5 text-[17px] font-bold tracking-[-0.03em] text-white sm:gap-2 sm:text-lg"
            style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
          >
            <NavKoalaLogo3D size={24} className="shrink-0 sm:hidden" />
            <NavKoalaLogo3D size={26} className="hidden shrink-0 sm:block" />
            <span className="truncate">Koala.</span>
          </Link>

          <div className="flex min-w-0 shrink-0 items-center gap-1.5">
            <Link
              href="/settings"
              onClick={() => playTactileCue("tick")}
              aria-label="Settings"
              title="Settings"
              className={`flex h-9 w-9 items-center justify-center rounded-[9px] bg-[#2B2926] ${
                active === "settings" ? "text-[#F5B800]" : "text-white"
              }`}
            >
              <SettingsGearIcon size={15} />
            </Link>
            <button
              type="button"
              onClick={() => setFriendsDrawerOpen(true)}
              aria-label="Search players"
              className="flex h-9 w-9 items-center justify-center rounded-[9px] bg-[#2B2926] text-white"
            >
              <SearchTileIcon size={15} />
            </button>
            {user ? (
              <Link
                href="/profile"
                className="inline-flex min-h-9 items-center gap-1 rounded-[9px] border border-white/[0.08] bg-[#2B2926] px-1.5 py-1 text-[11px] font-bold whitespace-nowrap tabular-nums text-white sm:gap-1.5 sm:px-2 sm:text-xs"
              >
                <PlayerAvatar src={user.avatarUrl} name={user.fullName} size={20} />
                <CountryFlag code={user.countryCode} size={13} />
                <span>{user.ratings.cswRapid}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal("signin")}
                className="koala-btn-amber min-h-9 rounded-[9px] px-3 py-1 text-xs font-extrabold whitespace-nowrap"
              >
                Sign in
              </button>
            )}
          </div>
        </header>

        <div className={lockDesktopHeight ? "min-h-0 flex-1" : "flex-1"}>{children}</div>
      </div>

      {/* Mobile Bottom Dock */}
      <nav className="fixed right-0 bottom-0 left-0 z-40 grid grid-cols-5 border-t border-white/[0.08] bg-[#21201D]/95 px-1 pt-1.5 pb-[calc(0.4rem+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        {navItems.map(({ id, label, href, Icon }) => {
          const isCurrent = active === id;
          return (
            <Link
              key={id}
              href={href}
              aria-current={isCurrent ? "page" : undefined}
              onClick={() => playTactileCue("tick")}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[10px] px-1 py-1.5 text-[10.5px] font-bold whitespace-nowrap transition ${
                isCurrent ? "bg-[#2B2926] text-white" : "text-[#9E998E]"
              }`}
            >
              <Icon size={22} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Real Registered Players Drawer */}
      {friendsDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[1px]"
          onClick={() => setFriendsDrawerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Clubroom Players"
            className="flex h-full w-full max-w-[340px] flex-col border-l border-white/[0.08] bg-[#21201D] p-5 text-[#F5F3EE] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Clubroom Players</h3>
              <button
                type="button"
                onClick={() => setFriendsDrawerOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[9px] bg-[#33312D] text-white"
              >
                <PlusTileIcon size={15} className="rotate-45" />
              </button>
            </div>

            <div className="relative mt-3">
              <SearchTileIcon
                size={14}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#8C877D]"
              />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search handle or name..."
                className="w-full rounded-[10px] border border-white/[0.1] bg-[#2B2926] py-2 pr-3 pl-9 text-xs text-white placeholder:text-[#8C877D] focus:border-[#F5B800] focus:outline-none"
              />
            </div>

            <div className="mt-4 flex-1 space-y-2 overflow-y-auto">
              {filteredPlayers.length === 0 ? (
                <p className="rounded-[12px] border border-white/[0.06] bg-[#262421] p-4 text-center text-xs text-[#9E998E]">
                  No other registered players match yet. Open a seek from the Seeks board to invite someone.
                </p>
              ) : (
                filteredPlayers.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-[12px] border border-white/[0.07] bg-[#262421] px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <PlayerAvatar
                        src={p.avatarUrl}
                        name={p.fullName}
                        size={32}
                        statusDot={p.online ? "online" : null}
                      />
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                          <span>@{p.handle}</span>
                          <CountryFlag code={p.countryCode} size={13} />
                        </div>
                        <div className="text-[11px] tabular-nums text-[#9E998E]">
                          {p.ratings.cswRapid}
                        </div>
                      </div>
                    </div>
                    <Link
                      href="/play"
                      onClick={() => setFriendsDrawerOpen(false)}
                      className="koala-btn-slate rounded-[8px] px-3 py-1 text-[11px] font-bold"
                    >
                      Lobby
                    </Link>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <AuthModal
        open={authModalOpen}
        initialTab={authInitialTab}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(u) => setUser(u)}
      />
    </div>
  );
}
