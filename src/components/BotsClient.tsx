"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { KOALA_BOTS, type KoalaBot } from "@/lib/scrabbleData";
import type { BotMasteryEntry } from "@/server/gameStore";
import { playTactileCue } from "@/lib/soundEffects";
import { AppShell, openAuthModal } from "./AppShell";
import { CountryFlag } from "./CountryFlag";
import { PlayerAvatar } from "./PlayerAvatar";
import { ArrowTileIcon, KoalaIcon, StarSquareIcon, TrophyTileIcon } from "./ScrabbleIcons";
import { ErrorBanner, PageHeader, Panel, RuleLabel } from "./lobby/LobbyBits";
import { TimeControlPicker } from "./lobby/TimeControlPicker";
import { useGameSetup } from "./lobby/useGameSetup";
import { useLobbyData } from "./lobby/useLobbyData";
import {
  CHALLENGE_RULE_OPTIONS,
  DICTIONARY_OPTIONS,
  ensureGuestSession,
  startBotGame,
} from "./lobby/lobbyApi";

export function BotsClient() {
  const router = useRouter();
  const { user } = useLobbyData({
    includeUser: true,
    includeGames: false,
    includeSeeks: false,
    includeChat: false,
    pollMs: 0,
  });
  const setup = useGameSetup();

  const [busyBotId, setBusyBotId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<Record<string, BotMasteryEntry>>({});
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch("/api/bots/progress", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { progress?: Record<string, BotMasteryEntry> };
        if (active && data.progress) setProgress(data.progress);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const challenge = async (bot: KoalaBot) => {
    playTactileCue("start");
    setError(null);
    setBusyBotId(bot.id);
    if (!user) {
      const guestRes = await ensureGuestSession();
      if (!guestRes.ok) {
        setBusyBotId(null);
        openAuthModal("signup");
        return;
      }
      window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: guestRes.data.user }));
    }
    const effectiveSetup =
      bot.id === "baloney" ? { ...setup, challengeRule: "five" as const } : setup;
    if (bot.id === "baloney") setup.setChallengeRule("five");
    const result = await startBotGame(bot.id, effectiveSetup);
    setBusyBotId(null);
    if (!result.ok) {
      if (result.unauthorized) {
        openAuthModal("signup");
        return;
      }
      setError(result.error);
      return;
    }
    if (result.data.gameId) router.push(`/game/${result.data.gameId}`);
    else setError(result.data.error ?? "Could not start the bot game.");
  };

  const defeatedCount = KOALA_BOTS.filter((bot) => progress[bot.id]?.defeated).length;

  return (
    <AppShell active="bots">
      <div className="mx-auto w-full max-w-[1120px] px-5 pt-6 pb-10 sm:px-7 sm:pt-8 lg:pb-14">
        <PageHeader
          title="Play a Koala"
          description="Seven house bots, from first-friendly Pebble and bluffing Baloney to a genuine endgame test. Bot games are rated for registered players, except Santa: his games never touch your rating."
          action={
            <Link
              href="/train"
              onClick={() => playTactileCue("tick")}
              className="inline-flex min-h-[42px] items-center gap-2 text-xs font-bold text-muted transition hover:text-ink"
            >
              <StarSquareIcon size={14} className="text-gold-ink" />
              The Forge
            </Link>
          }
        />

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[310px_minmax(0,1fr)]">
          <Panel className="p-4 sm:p-5 lg:sticky lg:top-4 lg:self-start">
            <button
              type="button"
              onClick={() => setSettingsOpen((value) => !value)}
              className="flex w-full items-center justify-between gap-3 text-left lg:pointer-events-none"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-emerald/16 text-emerald-ink">
                  <KoalaIcon size={17} />
                </span>
                <div>
                  <h2 className="text-[15px] font-bold text-ink">Match settings</h2>
                  <p className="mt-0.5 text-[11.5px] text-muted-2">
                    {setup.dictionary} · {setup.minutes}
                    {setup.incrementSec ? `+${setup.incrementSec}` : "m"} ·{" "}
                    <RuleLabel rule={setup.challengeRule} />
                    {user && !user.isGuest ? (
                      <span className="text-emerald-ink"> · Rated</span>
                    ) : null}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold text-muted lg:hidden">
                {settingsOpen ? "Done" : "Edit"}
              </span>
            </button>

            <div className={`${settingsOpen ? "mt-5 block space-y-4" : "hidden"} lg:mt-5 lg:block lg:space-y-4`}>
              <div>
                <span className="block text-xs font-semibold text-muted">Word list</span>
                <div className="mt-1.5 grid grid-cols-2 rounded-[10px] bg-rail p-1 text-xs font-bold">
                  {DICTIONARY_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        playTactileCue("tick");
                        setup.setDictionary(option.value);
                      }}
                      className={`min-h-[36px] cursor-pointer rounded-[8px] py-1.5 transition ${
                        setup.dictionary === option.value
                          ? "bg-surface-4 text-ink"
                          : "text-muted-2 hover:text-ink"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <TimeControlPicker
                  minutes={setup.minutes}
                  incrementSec={setup.incrementSec}
                  maxOvertimeMin={setup.maxOvertimeMin}
                  onChangeMinutes={setup.setMinutes}
                  onChangeIncrementSec={setup.setIncrementSec}
                  onChangeMaxOvertimeMin={setup.setMaxOvertimeMin}
                  showIncrement
                  showOvertime
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-muted">Challenge rule</span>
                <div className="mt-1.5 grid grid-cols-3 gap-0.5 rounded-[10px] bg-rail p-1 text-xs font-bold">
                  {CHALLENGE_RULE_OPTIONS.map((rule) => (
                    <button
                      key={rule.value}
                      type="button"
                      onClick={() => {
                        playTactileCue("tick");
                        setup.setChallengeRule(rule.value);
                      }}
                      className={`min-h-[36px] cursor-pointer rounded-[8px] px-1 py-1.5 transition ${
                        setup.challengeRule === rule.value
                          ? "bg-surface-4 text-ink"
                          : "text-muted-2 hover:text-ink"
                      }`}
                    >
                      {rule.label}
                    </button>
                  ))}
                </div>
              </div>

              <p className="rounded-[10px] border border-line bg-app px-3 py-2 text-[11px] leading-relaxed text-muted">
                {user && !user.isGuest
                  ? "Bot games are rated, except Santa's. Event and practice games never touch your rating."
                  : "Bot games are casual for guests. Create a free account to make them rated."}
              </p>
            </div>

          </Panel>

          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Compact Bot Mastery Ladder summary */}
            <div className="rounded-[16px] border border-line bg-surface px-5 py-4 sm:col-span-2">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold text-muted-2">Bot ladder</div>
                  <div className="mt-1 text-[15px] font-bold text-ink">
                    {defeatedCount} of {KOALA_BOTS.length} defeated
                  </div>
                </div>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-wash">
                <div
                  className="h-full rounded-full bg-emerald"
                  style={{ width: `${(defeatedCount / KOALA_BOTS.length) * 100}%` }}
                />
              </div>
            </div>

            {KOALA_BOTS.map((bot) => {
              const busy = busyBotId === bot.id;
              const rec = progress[bot.id];
              const totalPlayed = rec ? rec.wins + rec.losses + rec.draws : 0;
              return (
                <article
                  key={bot.id}
                  className="flex min-w-0 flex-col rounded-[16px] border border-line bg-surface p-5 transition hover:border-line-strong"
                >
                  <div className="flex items-start gap-3">
                    <PlayerAvatar src={bot.avatarUrl} name={bot.name} size={46} statusDot="online" />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <h3 className="min-w-0 break-words text-[16px] font-bold text-ink">
                          {bot.name}
                        </h3>
                        <CountryFlag code={bot.countryCode} size={13} />
                      </div>
                      <div className="mt-1 text-[11.5px] text-muted">
                        {bot.rating} · {bot.tag}
                        {rec?.defeated ? (
                          <span className="text-emerald-ink"> · Defeated</span>
                        ) : totalPlayed > 0 && rec ? (
                          ` · ${rec.wins}W–${rec.losses}L`
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-[13px] leading-relaxed text-muted">{bot.blurb}</p>

                  <button
                    type="button"
                    disabled={busyBotId !== null}
                    onClick={() => void challenge(bot)}
                    className="mt-4 inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-wash py-2.5 text-[12.5px] font-bold text-ink transition hover:bg-wash-strong disabled:opacity-60"
                  >
                    <span>{busy ? "Opening board…" : `Play ${bot.name}`}</span>
                    <ArrowTileIcon size={14} direction="right" />
                  </button>
                </article>
              );
            })}

            <div className="rounded-[16px] border border-line bg-surface p-5 sm:col-span-2">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-gold/15 text-gold-ink">
                  <TrophyTileIcon size={18} />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-ink">Want a harder test?</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    The arena runs Santa Koalaus against Dropbear, non-stop. Watch the main event to
                    study their leaves and endgames before you challenge either of them.
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <Link
                      href="/watch"
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold text-gold-ink transition hover:text-gold-ink"
                    >
                      Watch live arena
                      <ArrowTileIcon size={12} direction="right" />
                    </Link>
                    <Link
                      href="/arena"
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold text-muted transition hover:text-ink"
                    >
                      Head-to-head
                      <ArrowTileIcon size={12} direction="right" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
