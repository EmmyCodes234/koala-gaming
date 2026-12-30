"use client";

import Link from "next/link";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { isSoundEnabled, playTactileCue, setSoundEnabled } from "@/lib/soundEffects";
import type { PublicUser } from "@/server/authStore";
import { AuthModal } from "./AuthModal";
import { useAuth } from "./AuthProvider";
import { CountryFlag } from "./CountryFlag";
import { RosterRow } from "./lobby/RosterRow";
import { usePlayerSearch } from "./lobby/lobbyApi";
import { BadgeMedal } from "./badges/BadgeMedal";
import { FoundingBadge } from "./badges/FoundingBadge";
import { PlayerAvatar } from "./PlayerAvatar";
import {
  NavBots3DIcon,
  NavKoalaLogo3D,
  NavPlay3DIcon,
  NavWatch3DIcon,
  PlusTileIcon,
  SearchTileIcon,
  SettingsGearIcon,
  SoundWaveIcon,
  TrophyTileIcon,
} from "./ScrabbleIcons";

function NavClubsIcon({ size = 24, className, style }: { size?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} style={style} aria-hidden="true">
      <path d="M8.5 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" fill="currentColor" fillOpacity="0.9" />
      <path d="M15.5 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" fill="currentColor" fillOpacity="0.65" />
      <path d="M3.5 18.25c0-2.35 1.9-3.75 5-3.75s5 1.4 5 3.75V19.5h-10v-1.25Z" fill="currentColor" fillOpacity="0.9" />
      <path d="M13.2 19.5v-1.35c0-1.3-.45-2.37-1.28-3.16.84-.53 1.9-.79 3.08-.79 2.86 0 5 1.26 5 3.75v1.55h-6.8Z" fill="currentColor" fillOpacity="0.55" />
    </svg>
  );
}

export type NavSection = "play" | "watch" | "bots" | "clubs" | "daily" | "tournaments" | "streams" | "profile" | "settings";

export function openAuthModal(tab: "signin" | "signup" = "signup") {
  window.dispatchEvent(new CustomEvent("koala-open-auth", { detail: { tab } }));
}

/** Open the clubroom player roster (online-first) from anywhere in the app. */
export function openPlayersDrawer() {
  window.dispatchEvent(new CustomEvent("koala-open-players"));
}

export function AppShell({
  active,
  compact = false,
  lockDesktopHeight = false,
  focus = false,
  children,
}: {
  active: NavSection;
  compact?: boolean;
  lockDesktopHeight?: boolean;
  /** Hide the global navigation for an immersive, focused board. */
  focus?: boolean;
  children: ReactNode;
}) {
  const { user, clubroomPlayers, authLoaded, setAuthUser, refreshAuth } = useAuth();
  const [friendsDrawerOpen, setFriendsDrawerOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [soundOn, setSoundOn] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<"signin" | "signup">("signup");

  useEffect(() => {
    setSoundOn(isSoundEnabled());

    const onOpenAuth = (e: Event) => {
      const ce = e as CustomEvent<{ tab?: "signin" | "signup" }>;
      setAuthInitialTab(ce.detail?.tab ?? "signup");
      setAuthModalOpen(true);
    };

    const onPrefsChanged = () => setSoundOn(isSoundEnabled());
    const onOpenPlayers = () => setFriendsDrawerOpen(true);
    window.addEventListener("koala-open-auth", onOpenAuth);
    window.addEventListener("koala-preferences-changed", onPrefsChanged);
    window.addEventListener("koala-open-players", onOpenPlayers);
    return () => {
      window.removeEventListener("koala-open-auth", onOpenAuth);
      window.removeEventListener("koala-preferences-changed", onPrefsChanged);
      window.removeEventListener("koala-open-players", onOpenPlayers);
    };
  }, []);

  useEffect(() => {
    if (!friendsDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFriendsDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    // Pull a fresh presence snapshot on open and while the roster stays open.
    void refreshAuth({ includeStats: false, includePlayers: true });
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      void refreshAuth({ includeStats: false, includePlayers: true });
    }, 30_000);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearInterval(timer);
    };
  }, [friendsDrawerOpen, refreshAuth]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) playTactileCue("tile");
  };

  const navItems: {
    id: Exclude<NavSection, "profile" | "settings" | "streams" | "tournaments" | "daily">;
    label: string;
    href: string;
    Icon: typeof NavPlay3DIcon;
  }[] = [
    { id: "play", label: "Play", href: "/play", Icon: NavPlay3DIcon },
    { id: "watch", label: "Watch", href: "/watch", Icon: NavWatch3DIcon },
    { id: "bots", label: "Bots", href: "/bots", Icon: NavBots3DIcon },
    { id: "clubs", label: "Clubs", href: "/clubs", Icon: NavClubsIcon as any },
  ];

  const roster = useMemo(
    () =>
      [...clubroomPlayers].sort(
        (a, b) => Number(b.online) - Number(a.online),
      ),
    [clubroomPlayers],
  );
  const searchTerm = searchText.trim().toLowerCase();
  const filteredPlayers = roster.filter(
    (p) =>
      !searchTerm ||
      p.fullName.toLowerCase().includes(searchTerm) ||
      p.handle.toLowerCase().includes(searchTerm),
  );
  const onlineNow = filteredPlayers.filter((p) => p.online);
  const offlineNow = filteredPlayers.filter((p) => !p.online);
  const onlineCount = roster.filter((p) => p.online).length;

  // Server suggestions find any registered player, not just clubroom rows.
  const { suggestions, searching: searchingPlayers } = usePlayerSearch(
    friendsDrawerOpen ? searchText : "",
  );
  const extraPlayers = useMemo(() => {
    const ids = new Set(roster.map((p) => p.id));
    return suggestions.filter((p) => !ids.has(p.id));
  }, [suggestions, roster]);

  const renderRosterRow = (p: PublicUser) => (
    <RosterRow
      key={p.id}
      player={p}
      isSelf={user?.id === p.id}
      onNavigate={() => setFriendsDrawerOpen(false)}
    />
  );

  return (
    <div
      className={`koala-skeleton-dark min-h-dvh bg-app text-ink antialiased ${
        lockDesktopHeight ? "lg:h-dvh lg:overflow-hidden" : ""
      }`}
    >
      {/* Fixed Viewport-Height Espresso Rail */}
      {!focus && (
      <aside
        className={`hidden shrink-0 flex-col justify-between border-r border-line bg-rail lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:h-dvh ${
          compact ? "w-[72px] items-center px-2 py-4" : "w-[188px] px-3 py-4"
        }`}
      >
        <div>
          <Link
            href="/"
            onClick={() => playTactileCue("tick")}
            className={`mb-5 flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[22px] leading-none tracking-[-0.03em] text-ink transition hover:bg-app/60 ${
              compact ? "justify-center" : ""
            }`}
            style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
          >
            <NavKoalaLogo3D size={30} className="shrink-0" />
            <span className={compact ? "hidden" : ""}>Koala.</span>
          </Link>

          <nav className="space-y-1.5">
            {navItems.map(({ id, label, href, Icon }) => {
              const isCurrent = active === id;
              return (
                <Link
                  key={id}
                  href={href}
                  title={label}
                  aria-current={isCurrent ? "page" : undefined}
                  onClick={() => playTactileCue("tick")}
                  className={`relative flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[14.5px] font-bold transition duration-150 ${
                    compact ? "justify-center" : ""
                  } ${
                    isCurrent
                      ? "bg-app text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                      : "text-ink-3 hover:bg-app/70 hover:text-ink"
                  }`}
                >
                  {isCurrent && !compact && (
                    <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-gold" />
                  )}
                  <Icon
                    size={28}
                    className="shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]"
                  />
                  <span className={compact ? "hidden" : ""}>{label}</span>
                </Link>
              );
            })}
            <Link
              href="/tournaments"
              title="Tournaments"
              aria-current={active === "tournaments" ? "page" : undefined}
              onClick={() => playTactileCue("tick")}
              className={`relative flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[14.5px] font-bold transition duration-150 ${
                compact ? "justify-center" : ""
              } ${
                active === "tournaments"
                  ? "bg-app text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                  : "text-ink-3 hover:bg-app/70 hover:text-ink"
              }`}
            >
              {active === "tournaments" && !compact && (
                <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-gold" />
              )}
              <TrophyTileIcon size={24} className="shrink-0 text-gold-ink" />
              <span className={compact ? "hidden" : ""}>Tournaments</span>
            </Link>
          </nav>
        </div>

        {/* Bottom Utility Stack — Always Visible */}
        <div className="space-y-2 pt-3">
          <button
            type="button"
            onClick={() => {
              playTactileCue("tick");
              setFriendsDrawerOpen(true);
            }}
            title={
              onlineCount > 0 ? `${onlineCount} players online` : "Clubroom players"
            }
            className={`flex w-full cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-1.5 text-[13px] font-bold text-muted transition hover:bg-app hover:text-ink ${
              compact ? "justify-center" : ""
            }`}
          >
            <span className="relative shrink-0">
              <SearchTileIcon size={17} />
              {compact && onlineCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-emerald px-0.5 text-[8px] leading-none font-extrabold tabular-nums text-white">
                  {onlineCount > 99 ? "99+" : onlineCount}
                </span>
              )}
            </span>
            <span className={compact ? "hidden" : "flex-1 text-left"}>Players</span>
            {!compact && onlineCount > 0 && (
              <span className="text-[11px] font-semibold tabular-nums text-muted">
                {onlineCount} online
              </span>
            )}
          </button>

          {!authLoaded ? (
            <div
              className="h-[36px] w-full rounded-[10px] bg-wash"
              aria-hidden="true"
            />
          ) : user ? (
            <Link
              href="/profile"
              onClick={() => playTactileCue("tick")}
              title="View profile"
              className={`flex items-center gap-2 rounded-[10px] px-2 py-1.5 transition ${
                active === "profile"
                  ? "bg-app text-ink"
                  : "text-ink-3 hover:bg-app"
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
                  <span className="min-w-0 break-words text-[12.5px] font-bold">@{user.handle}</span>
                  <CountryFlag code={user.countryCode} size={13} />
                  {user.isFoundingPlayer ? <FoundingBadge size={17} /> : null}
                  {user.highestBadgeId ? <BadgeMedal badgeId={user.highestBadgeId} size={16} /> : null}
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
              className={`flex w-full items-center justify-center rounded-[9px] py-1.5 transition hover:bg-app hover:text-ink ${
                active === "settings" ? "bg-app text-gold-ink" : "text-muted-2"
              }`}
            >
              <SettingsGearIcon size={17} />
            </Link>
          ) : (
            <div className="grid grid-cols-2 border-t border-line pt-1.5 text-muted-2">
              <button
                type="button"
                onClick={toggleSound}
                aria-label={soundOn ? "Mute tile audio" : "Enable tile audio"}
                title={soundOn ? "Sound on" : "Muted"}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-[11px] font-bold transition hover:bg-app hover:text-ink ${
                  soundOn ? "text-emerald-ink" : "text-muted-2"
                }`}
              >
                <SoundWaveIcon size={16} muted={!soundOn} />
                <span>Sound</span>
              </button>
              <Link
                href="/settings"
                onClick={() => playTactileCue("tick")}
                aria-label="Settings & preferences"
                title="Settings & preferences"
                className={`flex items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-[11px] font-bold text-muted-2 transition hover:bg-app hover:text-ink ${
                  active === "settings" ? "text-gold-ink" : ""
                }`}
              >
                <SettingsGearIcon size={16} />
                <span>Settings</span>
              </Link>
            </div>
          )}
        </div>
      </aside>
      )}

      {/* Main Content */}
      <div
        className={`flex min-w-0 flex-1 flex-col ${
          focus
            ? "pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
            : "pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0"
        } ${lockDesktopHeight ? "lg:h-dvh" : "min-h-dvh"} ${
          focus ? "" : compact ? "lg:pl-[72px]" : "lg:pl-[188px]"
        } ${friendsDrawerOpen && !lockDesktopHeight && !focus ? "lg:pr-[320px]" : ""} transition-[padding] duration-200`}
      >
        {/* Mobile Top Bar */}
        {!focus && (
        <header className="flex h-[60px] shrink-0 items-center justify-between gap-2.5 border-b border-line bg-rail px-4 sm:px-5 lg:hidden">
          <Link
            href="/"
            className="inline-flex min-w-0 shrink-0 items-center gap-1.5 text-[17px] font-bold tracking-[-0.03em] text-ink sm:gap-2 sm:text-lg"
            style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
          >
            <NavKoalaLogo3D size={26} className="shrink-0 sm:hidden" />
            <NavKoalaLogo3D size={28} className="hidden shrink-0 sm:block" />
            <span className="whitespace-nowrap">Koala.</span>
          </Link>

          <div className="flex min-w-0 shrink-0 items-center gap-1.5">
            <Link
              href="/tournaments"
              onClick={() => playTactileCue("tick")}
              aria-label="Tournaments"
              title="Tournaments"
              className={`flex h-10 w-10 items-center justify-center rounded-[10px] bg-app ${
                active === "tournaments" ? "text-gold-ink" : "text-ink"
              }`}
            >
              <TrophyTileIcon size={16} />
            </Link>
            <Link
              href="/settings"
              onClick={() => playTactileCue("tick")}
              aria-label="Settings"
              title="Settings"
              className={`flex h-10 w-10 items-center justify-center rounded-[10px] bg-app ${
                active === "settings" ? "text-gold-ink" : "text-ink"
              }`}
            >
              <SettingsGearIcon size={16} />
            </Link>
            <button
              type="button"
              onClick={() => setFriendsDrawerOpen(true)}
              aria-label={
                onlineCount > 0
                  ? `Players — ${onlineCount} online`
                  : "Clubroom players"
              }
              title="Players online"
              className="relative flex h-10 w-10 items-center justify-center rounded-[10px] bg-app text-ink"
            >
              <SearchTileIcon size={16} />
              {onlineCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald px-1 text-[9px] leading-none font-extrabold tabular-nums text-white ring-2 ring-rail">
                  {onlineCount > 99 ? "99+" : onlineCount}
                </span>
              )}
            </button>
            {!authLoaded ? (
              <div
                className="h-10 w-10 animate-pulse rounded-full bg-wash"
                aria-hidden="true"
              />
            ) : user ? (
              <Link
                href="/profile"
                className="inline-flex min-h-10 items-center gap-1 rounded-[10px] border border-line bg-app px-2 py-1 text-[11.5px] font-bold whitespace-nowrap tabular-nums text-ink sm:gap-1.5 sm:px-2.5 sm:text-xs"
              >
                <PlayerAvatar src={user.avatarUrl} name={user.fullName} size={22} />
                <CountryFlag code={user.countryCode} size={13} />
                <span>{user.ratings.cswRapid}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal("signin")}
                className="koala-btn-amber min-h-10 rounded-[10px] px-3.5 py-1 text-xs font-extrabold whitespace-nowrap"
              >
                Sign in
              </button>
            )}
          </div>
        </header>
        )}

        <div className={lockDesktopHeight ? "min-h-0 flex-1" : "flex-1"}>{children}</div>
      </div>

      {/* Mobile Bottom Dock */}
      {!focus && (
      <nav className="fixed right-0 bottom-0 left-0 z-40 grid grid-cols-4 border-t border-line bg-rail/95 px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        {navItems.map(({ id, label, href, Icon }) => {
          const isCurrent = active === id;
          return (
            <Link
              key={id}
              href={href}
              aria-current={isCurrent ? "page" : undefined}
              onClick={() => playTactileCue("tick")}
              className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-[11px] px-1.5 py-2 text-[11px] font-bold whitespace-nowrap transition ${
                isCurrent ? "bg-wash text-ink" : "text-muted"
              }`}
            >
              <Icon size={23} className={isCurrent ? "" : "opacity-75"} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
      )}

      {/* Real Registered Players Drawer */}
      {friendsDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[1px] lg:pointer-events-none lg:bg-transparent lg:backdrop-blur-none"
          onClick={() => setFriendsDrawerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Players"
            className="pointer-events-auto flex h-full w-full max-w-[320px] flex-col border-l border-line bg-rail p-5 text-ink shadow-float"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-ink">Players</h3>
                <p className="mt-0.5 text-[11.5px] font-semibold text-muted">
                  {onlineCount > 0 ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-ink">
                      <span className="animate-live-breath h-1.5 w-1.5 rounded-full bg-emerald" />
                      {onlineCount} online now
                    </span>
                  ) : (
                    "The clubroom is quiet right now."
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFriendsDrawerOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[9px] bg-surface-3 text-ink"
              >
                <PlusTileIcon size={15} className="rotate-45" />
              </button>
            </div>

            <div className="relative mt-3">
              <SearchTileIcon
                size={14}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-2"
              />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search handle or name..."
                className="w-full rounded-[10px] border border-line-strong bg-app py-2 pr-3 pl-9 text-xs text-ink placeholder:text-muted-2 focus:border-gold focus:outline-none"
              />
            </div>

            <div className="mt-4 flex-1 space-y-4 overflow-y-auto pb-3">
              {filteredPlayers.length === 0 && extraPlayers.length === 0 ? (
                <p className="rounded-[12px] border border-line bg-surface p-4 text-center text-xs text-muted">
                  {searchingPlayers
                    ? "Searching…"
                    : searchTerm
                      ? `No players match “${searchText.trim()}”.`
                      : "No other registered players yet. Open a seek from the Seeks board to invite someone."}
                </p>
              ) : (
                <>
                  {onlineNow.length > 0 && (
                    <section>
                      <div className="mb-2 flex items-center gap-1.5 text-[10.5px] font-extrabold tracking-wide text-muted-2 uppercase">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald" />
                        Online now
                        <span className="ml-auto tabular-nums text-ink-3">
                          {onlineNow.length}
                        </span>
                      </div>
                      <div className="divide-y divide-line/70">
                        {onlineNow.map(renderRosterRow)}
                      </div>
                    </section>
                  )}

                  {offlineNow.length > 0 && (
                    <section>
                      <div className="mb-2 flex items-center gap-1.5 text-[10.5px] font-extrabold tracking-wide text-muted-2 uppercase">
                        <span className="h-1.5 w-1.5 rounded-full bg-muted-2" />
                        Recently active
                        <span className="ml-auto tabular-nums text-ink-3">
                          {offlineNow.length}
                        </span>
                      </div>
                      <div className="divide-y divide-line/70">
                        {offlineNow.map(renderRosterRow)}
                      </div>
                    </section>
                  )}

                  {extraPlayers.length > 0 && (
                    <section>
                      <div className="mb-2 flex items-center gap-1.5 text-[10.5px] font-extrabold tracking-wide text-muted-2 uppercase">
                        <span className="h-1.5 w-1.5 rounded-full bg-gold" />
                        All players
                        <span className="ml-auto tabular-nums text-ink-3">
                          {extraPlayers.length}
                        </span>
                      </div>
                      <div className="divide-y divide-line/70">
                        {extraPlayers.map(renderRosterRow)}
                      </div>
                    </section>
                  )}

                  {searchingPlayers && (
                    <p className="text-center text-[11px] text-muted-2">Searching…</p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <AuthModal
        open={authModalOpen}
        initialTab={authInitialTab}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(u) => setAuthUser(u)}
      />
    </div>
  );
}
