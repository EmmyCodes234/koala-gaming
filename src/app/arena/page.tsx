import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { PageHeader, Panel } from "@/components/lobby/LobbyBits";
import { arenaStreak, arenaWinner } from "@/lib/arena";
import { getArenaHeadToHead } from "@/server/gameStore";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "The Arena, Santa Koalaus vs Dropbear",
  description:
    "The all-time head-to-head between Santa Koalaus and Dropbear. Wins, points, biggest margin and every recent result from Koala's arena.",
};

function formatWhen(at: number): string {
  if (!at) return ", ";
  return `${new Date(at).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })} UTC`;
}

export default async function ArenaPage() {
  const { summary, live } = await getArenaHeadToHead();
  const games = summary.games;
  const winRate = games > 0 ? Math.round((summary.santaWins / games) * 100) : 0;
  const santaAvg = games > 0 ? Math.round(summary.santaPoints / games) : 0;
  const dropbearAvg = games > 0 ? Math.round(summary.dropbearPoints / games) : 0;
  const streak = arenaStreak(summary);
  const biggest = summary.biggestMarginWinner
    ? `${summary.biggestMarginWinner === "santa" ? "Santa" : "Dropbear"} by ${summary.biggestMargin}`
    : ", ";

  return (
    <AppShell active="watch">
      <div className="mx-auto w-full max-w-[1120px] px-5 pt-6 pb-12 sm:px-7 sm:pt-8">
        <PageHeader
          title="The Arena"
          description="One board, two house bots, non-stop. Every finished game is kept in the all-time record."
          action={
            <Link
              href="/watch/arena-1"
              className="inline-flex min-h-[42px] items-center text-xs font-bold text-muted transition hover:text-ink"
            >
              Watch live
            </Link>
          }
        />

        <Panel className="p-5 sm:p-6">
          <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-[1fr_auto_1fr]">
            <div className="min-w-0">
              <div className="text-[15px] font-bold text-ink">Santa Koalaus</div>
              <div className="mt-1 text-[11.5px] font-semibold text-muted">2600 · House bot</div>
            </div>
            <div className="text-center tabular-nums">
              <div className="text-[34px] leading-none font-bold tracking-[-0.02em] text-ink">
                {summary.santaWins}
                <span className="px-2 text-muted-2">-</span>
                {summary.dropbearWins}
              </div>
              <div className="mt-1 text-[11px] font-semibold text-muted">
                {games} game{games === 1 ? "" : "s"}
                {summary.draws > 0 ? ` · ${summary.draws} drawn` : ""}
              </div>
            </div>
            <div className="min-w-0 sm:text-right">
              <div className="text-[15px] font-bold text-ink">Dropbear</div>
              <div className="mt-1 text-[11.5px] font-semibold text-muted">2400 · House bot</div>
            </div>
          </div>

          <div className="mt-5 border-t border-line pt-4">
            {live ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
                  <span className="animate-live-breath h-1.5 w-1.5 rounded-full bg-emerald" />
                  Live now
                  <span className="tabular-nums text-muted">
                    Santa {live.santaScore} - {live.dropbearScore} Dropbear
                  </span>
                </div>
                <Link
                  href={`/watch/${live.id}`}
                  className="text-[12px] font-bold text-ink-3 transition hover:text-ink"
                >
                  Open the board →
                </Link>
              </div>
            ) : (
              <div className="text-[12px] font-semibold text-muted">
                The next board is being set up.
              </div>
            )}
          </div>
        </Panel>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Panel className="p-3.5">
            <div className="text-[11px] font-semibold text-muted">Santa win rate</div>
            <div className="mt-1 text-[18px] leading-none font-bold tabular-nums text-ink">
              {winRate}%
            </div>
          </Panel>
          <Panel className="p-3.5">
            <div className="text-[11px] font-semibold text-muted">Average score</div>
            <div className="mt-1 text-[18px] leading-none font-bold tabular-nums text-ink">
              {santaAvg}
              <span className="text-[12px] font-semibold text-muted"> - {dropbearAvg}</span>
            </div>
          </Panel>
          <Panel className="p-3.5">
            <div className="text-[11px] font-semibold text-muted">Biggest win</div>
            <div className="mt-1 text-[14px] leading-tight font-bold text-ink">{biggest}</div>
          </Panel>
          <Panel className="p-3.5">
            <div className="text-[11px] font-semibold text-muted">Current streak</div>
            <div className="mt-1 text-[14px] leading-tight font-bold text-ink">
              {streak.winner
                ? `${streak.winner === "santa" ? "Santa" : "Dropbear"} × ${streak.count}`
                : ", "}
            </div>
          </Panel>
        </div>

        <section className="mt-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-[13px] font-bold text-ink">Recent results</h2>
            <span className="text-[11px] font-semibold text-muted">
              Last {summary.lastResults.length || 0}
            </span>
          </div>
          <Panel>
            {summary.lastResults.length === 0 ? (
              <p className="px-4 py-6 text-center text-[12.5px] text-muted">
                No finished games recorded yet. The first result lands here when this board ends.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {summary.lastResults.map((result) => {
                  const winner = arenaWinner(result);
                  return (
                    <li key={result.id}>
                      <Link
                        href={`/watch/${result.id}`}
                        className="group flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-surface-2"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`inline-flex h-1.5 w-1.5 shrink-0 rounded-full ${
                              winner === "santa"
                                ? "bg-gold"
                                : winner === "dropbear"
                                  ? "bg-sky"
                                  : "bg-muted-2"
                            }`}
                            aria-hidden
                          />
                          <span className="truncate text-[12.5px] font-bold text-ink">
                            {winner === "santa"
                              ? "Santa Koalaus"
                              : winner === "dropbear"
                                ? "Dropbear"
                                : "Draw"}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-3 tabular-nums">
                          <span className="text-[12.5px] font-bold text-ink">
                            {result.santaScore} - {result.dropbearScore}
                          </span>
                          <span className="text-[11px] font-semibold text-muted">
                            {formatWhen(result.at)}
                          </span>
                          <span
                            className="text-[12px] font-bold text-faint transition group-hover:text-ink"
                            aria-hidden
                          >
                            →
                          </span>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
            Arena games are unrated.
          </p>
        </section>
      </div>
    </AppShell>
  );
}
