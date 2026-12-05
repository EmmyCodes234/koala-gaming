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
import { ErrorBanner, PageHeader, Panel } from "./lobby/LobbyBits";
import { TimeControlPicker } from "./lobby/TimeControlPicker";
import { useGameSetup } from "./lobby/useGameSetup";
import { useLobbyData } from "./lobby/useLobbyData";
import { ensureGuestSession, startBotGame } from "./lobby/lobbyApi";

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
    const result = await startBotGame(bot.id, setup);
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

  return (
    <AppShell active="bots">
      <div className="mx-auto w-full max-w-[1100px] px-4 pt-4 pb-5 sm:px-6 sm:pt-5 lg:pb-10">
        <PageHeader
          title="Play a Koala"
          description="Four house bots, from friendly club play to a genuine endgame test. Pick a level and jump straight onto a board — bot games never touch your rating."
          action={
            <div className="flex items-center gap-2">
              <Link
                href="/train"
                onClick={() => playTactileCue("tick")}
                className="koala-btn-amber inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[11px] px-4 py-2 text-xs font-extrabold"
              >
                <StarSquareIcon size={14} />
                The Forge
              </Link>
              <Link
                href="/watch"
                onClick={() => playTactileCue("tick")}
                className="koala-btn-slate inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[11px] px-4 py-2 text-xs font-bold"
              >
                <TrophyTileIcon size={14} className="text-[#F5B800]" />
                Watch live arena
              </Link>
            </div>
          }
        />

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[310px_minmax(0,1fr)]">
          <Panel className="p-4 sm:p-5 lg:sticky lg:top-4 lg:self-start">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#229968]/20 text-[#3AD093]">
                <KoalaIcon size={16} />
              </span>
              <div>
                <h2 className="text-sm font-bold text-white">Match settings</h2>
                <p className="text-[10.5px] text-[#8C877D]">Applies to every challenge below.</p>
              </div>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <span className="block text-xs font-semibold text-[#9E998E]">Word list</span>
                <div className="mt-1.5 grid grid-cols-2 rounded-[10px] bg-[#21201D] p-1 text-xs font-bold">
                  {(["CSW24", "NWL23"] as const).map((dictionary) => (
                    <button
                      key={dictionary}
                      type="button"
                      onClick={() => {
                        playTactileCue("tick");
                        setup.setDictionary(dictionary);
                      }}
                      className={`min-h-[36px] cursor-pointer rounded-[8px] py-1.5 transition ${
                        setup.dictionary === dictionary
                          ? "bg-[#383531] text-white"
                          : "text-[#8C877D] hover:text-white"
                      }`}
                    >
                      {dictionary}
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
                <span className="block text-xs font-semibold text-[#9E998E]">Challenge rule</span>
                <div className="mt-1.5 grid grid-cols-3 gap-0.5 rounded-[10px] bg-[#21201D] p-1 text-xs font-bold">
                  {(
                    [
                      { id: "void", label: "Void" },
                      { id: "single", label: "Single" },
                      { id: "double", label: "Double" },
                      { id: "five", label: "+5 pts" },
                      { id: "ten", label: "+10 pts" },
                      { id: "triple", label: "Triple" },
                    ] as const
                  ).map((rule) => (
                    <button
                      key={rule.id}
                      type="button"
                      onClick={() => {
                        playTactileCue("tick");
                        setup.setChallengeRule(rule.id);
                      }}
                      className={`min-h-[36px] cursor-pointer rounded-[8px] px-1 py-1.5 transition ${
                        setup.challengeRule === rule.id
                          ? "bg-[#383531] text-white"
                          : "text-[#8C877D] hover:text-white"
                      }`}
                    >
                      {rule.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-[10px] border border-[#229968]/25 bg-[#229968]/10 px-3 py-2.5 text-[11px] leading-relaxed text-[#9CCBB8]">
              <span className="font-bold text-[#4EE2A4]">Unrated.</span> Bot games never move your
              rating, so you can experiment with openings and endgames freely.
            </div>
          </Panel>

          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Compact Bot Mastery Ladder summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-white/[0.08] bg-[#262421] px-4 py-3 sm:col-span-2">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <span>Bot Ladder</span>
                <span className="text-[11px] font-semibold text-[#8C877D]">
                  {KOALA_BOTS.filter((b) => progress[b.id]?.defeated).length} / {KOALA_BOTS.length} defeated
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {KOALA_BOTS.map((b, idx) => {
                  const beaten = Boolean(progress[b.id]?.defeated);
                  return (
                    <span
                      key={b.id}
                      className={`inline-flex items-center gap-1 rounded-[7px] border px-2 py-0.5 text-[11px] font-bold ${
                        beaten
                          ? "border-[#229968]/40 bg-[#229968]/15 text-[#6AD1A3]"
                          : "border-white/[0.08] bg-[#21201D] text-[#9E998E]"
                      }`}
                    >
                      <span>{idx + 1}.</span>
                      <span>{b.name}</span>
                      {beaten && <span>✓</span>}
                    </span>
                  );
                })}
              </div>
            </div>

            {KOALA_BOTS.map((bot) => {
              const busy = busyBotId === bot.id;
              const rec = progress[bot.id];
              const totalPlayed = rec ? rec.wins + rec.losses + rec.draws : 0;
              return (
                <article
                  key={bot.id}
                  className="flex min-w-0 flex-col rounded-[14px] border border-white/[0.07] bg-[#262421] p-4 transition hover:border-white/20"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PlayerAvatar src={bot.avatarUrl} name={bot.name} size={44} statusDot="online" />
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <h3 className="truncate text-base font-bold text-white">{bot.name}</h3>
                          <CountryFlag code={bot.countryCode} size={13} />
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1">
                          <span className="inline-block rounded-[5px] bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-bold text-[#D8D3C8]">
                            {bot.tag}
                          </span>
                          {rec?.defeated ? (
                            <span className="inline-block rounded-[5px] bg-[#229968]/20 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#6AD1A3]">
                              Defeated ✓ · {rec.wins}W–{rec.losses}L
                            </span>
                          ) : totalPlayed > 0 ? (
                            <span className="inline-block rounded-[5px] bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#9E998E]">
                              {rec.wins}W–{rec.losses}L
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-[7px] bg-[#F5B800] px-2 py-1 text-[11px] font-extrabold tabular-nums text-[#181715]">
                      {bot.rating}
                    </span>
                  </div>

                  <p className="mt-3 min-h-[2.4em] text-xs leading-relaxed text-[#A8A39A]">
                    {bot.blurb}
                  </p>

                  <button
                    type="button"
                    disabled={busyBotId !== null}
                    onClick={() => void challenge(bot)}
                    className="koala-btn-emerald mt-3 inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] py-2.5 text-xs font-extrabold disabled:opacity-60"
                  >
                    <span>{busy ? "Opening board…" : `Challenge ${bot.name}`}</span>
                    <ArrowTileIcon size={14} direction="right" />
                  </button>
                </article>
              );
            })}

            <div className="rounded-[14px] border border-dashed border-white/[0.1] bg-[#21201D]/60 p-4 sm:col-span-2">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F5B800]/15 text-[#F5B800]">
                  <TrophyTileIcon size={18} />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white">Want a harder test?</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#9E998E]">
                    The arena runs Dropbear, Gumleaf and Bramble against each other non-stop. Watch
                    the boards to study their leaves and endgames before you challenge them.
                  </p>
                  <Link
                    href="/watch"
                    className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-[#F5B800] transition hover:text-[#FFD347]"
                  >
                    Watch live arena
                    <ArrowTileIcon size={12} direction="right" />
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
