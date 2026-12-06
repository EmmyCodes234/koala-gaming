"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { PublicUser } from "@/server/authStore";
import { loadTrainingStats, weeklyTrainingAccuracy, type TrainingStats } from "@/lib/trainingStats";
import { playTactileCue } from "@/lib/soundEffects";
import { AppShell } from "./AppShell";
import { useAuth } from "./AuthProvider";
import { CountryFlag } from "./CountryFlag";
import { PlayerAvatar } from "./PlayerAvatar";
import { TrophyTileIcon, StarSquareIcon } from "./ScrabbleIcons";
import { PageHeader } from "./lobby/LobbyBits";

type Category = "cswRapid" | "cswRegular" | "cswBlitz" | "nwlRapid";
type Scope = "club" | "forge";
type RankedPlayer = PublicUser & { rank: number; rating: number };

const CATEGORY_LABELS: { id: Category; label: string; short: string }[] = [
  { id: "cswRapid", label: "CSW Rapid", short: "International" },
  { id: "cswRegular", label: "CSW Regular", short: "International" },
  { id: "cswBlitz", label: "CSW Blitz", short: "International" },
  { id: "nwlRapid", label: "NWL Rapid", short: "North America" },
];

export function RanksClient({ initialScope = "club" }: { initialScope?: Scope }) {
  const { user } = useAuth();
  const [scope, setScope] = useState<Scope>(initialScope);
  const [category, setCategory] = useState<Category>("cswRapid");
  const [players, setPlayers] = useState<RankedPlayer[]>([]);
  const [you, setYou] = useState<RankedPlayer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<TrainingStats | null>(null);

  useEffect(() => {
    setStats(loadTrainingStats());
  }, []);

  const load = useCallback(async (nextScope: Scope, nextCategory: Category) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ scope: nextScope, category: nextCategory });
      const res = await fetch(`/api/ranks?${params.toString()}`, { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as {
        players?: RankedPlayer[];
        you?: RankedPlayer | null;
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.players)) {
        setError(data.error ?? "Could not load the rankings.");
        setPlayers([]);
        setYou(null);
        return;
      }
      setPlayers(data.players);
      setYou(data.you ?? null);
    } catch {
      setError("Could not reach the clubhouse. Try again.");
      setPlayers([]);
      setYou(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(scope, category);
  }, [scope, category, load]);

  const podium = players.slice(0, 3);
  const rest = players.slice(3);
  const activeLabel =
    scope === "forge"
      ? { label: "Forge", short: "Endgame rating" }
      : CATEGORY_LABELS.find((item) => item.id === category);

  return (
    <AppShell active="profile">
      <div className="mx-auto w-full max-w-[1080px] px-5 pt-6 pb-12 sm:px-7 sm:pt-8 lg:pb-16">
        <PageHeader
          title={scope === "forge" ? "Forge ranks" : "Ranks"}
          description={
            scope === "forge"
              ? "The endgame table. Every rated Forge position counts — daily and practice. Recently active members only."
              : "The clubhouse table, sorted by live ratings. Recently active members only — quiet accounts fall off the board until their next game."
          }
          action={
            <Link
              href="/train"
              className="inline-flex min-h-[40px] items-center gap-2 text-[11.5px] font-semibold text-muted transition hover:text-ink"
            >
              <StarSquareIcon size={14} className="text-gold-ink" />
              The Forge
            </Link>
          }
        />

        <div className="mb-3 inline-flex rounded-[11px] border border-line bg-rail p-1">
          {(
            [
              { id: "club" as const, label: "Clubhouse" },
              { id: "forge" as const, label: "Forge" },
            ]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                playTactileCue("tick");
                setScope(tab.id);
              }}
              className={`min-h-[38px] cursor-pointer rounded-[8px] px-3.5 text-[11.5px] font-bold transition ${
                scope === tab.id
                  ? "bg-wash text-ink"
                  : "text-muted hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {scope === "club" && (
          <div className="mb-5 flex items-center gap-1 overflow-x-auto rounded-[11px] border border-line bg-rail p-1">
            {CATEGORY_LABELS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  playTactileCue("tick");
                  setCategory(item.id);
                }}
                className={`min-h-[38px] shrink-0 cursor-pointer rounded-[8px] px-3 text-[11.5px] font-bold transition ${
                  category === item.id
                    ? "bg-wash text-ink"
                    : "text-muted hover:text-ink"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8">
            {loading ? (
              <div className="rounded-[16px] border border-line bg-surface p-8 text-center text-xs text-muted-2">
                Loading the clubhouse table…
              </div>
            ) : error ? (
              <div className="rounded-[16px] border border-crimson/30 bg-surface p-6 text-center">
                <p className="text-sm font-bold text-crimson-ink">{error}</p>
                <button
                  type="button"
                  onClick={() => void load(scope, category)}
                  className="koala-btn-slate mt-3 h-9 cursor-pointer rounded-[9px] px-4 text-xs font-bold"
                >
                  Try again
                </button>
              </div>
            ) : players.length === 0 ? (
              <div className="rounded-[16px] border border-line bg-surface p-6 text-center text-xs text-muted-2">
                {scope === "forge"
                  ? "No rated Forge games yet. Play a position and put the first name on the board."
                  : "No registered players have played recently. Open a seek and put the first name on the board."}
              </div>
            ) : (
              <>
                {podium.length > 0 && (
                  <div className="mb-3 grid grid-cols-3 gap-2">
                    {podium.map((player) => (
                      <PodiumCard key={player.id} player={player} isYou={player.id === user?.id} />
                    ))}
                  </div>
                )}

                <div className="overflow-hidden rounded-[16px] border border-line bg-surface">
                  <div className="flex items-center justify-between border-b border-line px-5 py-4">
                    <span className="text-[12px] font-semibold text-muted">
                      {activeLabel?.label} · {activeLabel?.short}
                    </span>
                    <span className="text-[11.5px] text-muted-2">
                      {players.length} active {players.length === 1 ? "member" : "members"}
                    </span>
                  </div>
                  <div className="divide-y divide-line">
                    {rest.map((player) => (
                      <RankRow key={player.id} player={player} isYou={player.id === user?.id} />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="space-y-3 lg:col-span-4">
            <div className="rounded-[16px] border border-line bg-surface p-4">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-bold text-ink">Forge rating</span>
                <TrophyTileIcon size={18} className="text-gold-ink" />
              </div>
              <div className="mt-1 flex items-end gap-2">
                <span className="text-[34px] leading-none font-extrabold tabular-nums text-ink">
                  {stats?.rating ?? 1200}
                </span>
                <span className="pb-1 text-[11px] font-bold text-muted-2">
                  {stats?.solved ?? 0}/{stats?.attempted ?? 0} won
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-[10px] border border-line bg-rail px-2.5 py-2 text-center">
                  <div className="text-[10px] font-semibold text-muted-2">
                    Forge streak
                  </div>
                  <div className="text-base font-extrabold tabular-nums text-ink">
                    {stats?.streak ?? 0}d
                  </div>
                </div>
                <div className="rounded-[10px] border border-line bg-rail px-2.5 py-2 text-center">
                  <div className="text-[10px] font-semibold text-muted-2">
                    This week
                  </div>
                  <div className="text-base font-extrabold tabular-nums text-ink">
                    {stats && stats.attempted > 0 ? `${weeklyTrainingAccuracy(stats)}%` : "—"}
                  </div>
                </div>
              </div>
              <Link
                href="/train"
                className="mt-4 flex min-h-[40px] items-center justify-center rounded-[9px] bg-wash text-[12px] font-bold text-ink transition hover:bg-wash-strong"
              >
                Train a position
              </Link>
              {!user && (
                <p className="mt-2 text-center text-[10.5px] leading-relaxed text-faint">
                  Forge progress is saved on this device. Sign in to keep clubhouse ratings.
                </p>
              )}
            </div>

            {you && (
              <div className="rounded-[16px] border border-line bg-surface p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold text-emerald-ink">
                    {scope === "forge" ? "Your Forge rank" : "Your clubhouse rank"}
                  </span>
                  <TrophyTileIcon size={16} className="text-emerald-ink" />
                </div>
                <div className="mt-1 flex items-end gap-2">
                  <span className="text-[28px] leading-none font-extrabold tabular-nums text-ink">
                    #{you.rank}
                  </span>
                  <span className="pb-0.5 text-[11px] font-bold text-muted-2">
                    {you.rating} rating
                  </span>
                </div>
                <p className="mt-1 text-[10.5px] text-faint">
                  {activeLabel?.label} · {activeLabel?.short}
                </p>
              </div>
            )}

            <div className="rounded-[16px] border border-line bg-surface p-4">
              <div className="text-[12.5px] font-bold text-ink">How the table works</div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-2">
                Ratings move after rated games. This table shows recently active members, so play
                and you are on it. Forge rating is separate: it tracks how well you win hard
                endgames.
              </p>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function PodiumCard({ player, isYou }: { player: RankedPlayer; isYou: boolean }) {
  const medal =
    player.rank === 1 ? "text-gold-ink" : player.rank === 2 ? "text-ink-3" : "text-bronze-ink";
  return (
    <div
      className={`rounded-[16px] border border-line bg-surface p-3.5 text-center ${
        isYou ? "ring-1 ring-emerald/45" : ""
      }`}
    >
      <div className={`text-[10px] font-extrabold tracking-[0.14em] ${medal}`}>
        {player.rank === 1 ? "1ST" : player.rank === 2 ? "2ND" : "3RD"}
      </div>
      <div className="mt-1.5 flex justify-center">
        <PlayerAvatar
          src={player.avatarUrl}
          name={player.fullName}
          size={38}
          statusDot={player.online ? "online" : null}
        />
      </div>
      <Link
        href={`/u/${encodeURIComponent(player.handle)}`}
        className="mt-2 block min-w-0 break-words text-[11.5px] font-bold text-ink hover:text-gold-ink"
      >
        @{player.handle}
      </Link>
      <div className="mt-0.5 flex items-center justify-center gap-1 text-[10px] text-muted-2">
        <CountryFlag code={player.countryCode} size={11} />
        <span className="break-words">{player.fullName}</span>
      </div>
      <div className={`mt-1.5 text-[18px] font-extrabold tabular-nums ${medal}`}>{player.rating}</div>
      {isYou && (
        <div className="mt-0.5 text-[8.5px] font-extrabold tracking-wide text-emerald-ink uppercase">
          You
        </div>
      )}
    </div>
  );
}

function RankRow({ player, isYou }: { player: RankedPlayer; isYou: boolean }) {
  return (
    <div
      className={`flex min-h-[60px] items-center gap-3 px-5 py-3.5 ${
        isYou ? "bg-emerald/8" : ""
      }`}
    >
      <span className="w-6 shrink-0 text-right text-[11px] font-extrabold tabular-nums text-faint">
        {player.rank}
      </span>
      <PlayerAvatar
        src={player.avatarUrl}
        name={player.fullName}
        size={30}
        statusDot={player.online ? "online" : null}
      />
      <div className="min-w-0 flex-1">
        <Link
          href={`/u/${encodeURIComponent(player.handle)}`}
          className="flex min-w-0 items-center gap-1.5 text-[13px] font-bold text-ink hover:text-gold-ink"
        >
          <span className="break-words">@{player.handle}</span>
          <CountryFlag code={player.countryCode} size={12} />
          {isYou && (
            <span className="rounded-[5px] bg-emerald/18 px-1 py-px text-[8px] font-extrabold text-emerald-ink uppercase">
              You
            </span>
          )}
        </Link>
        <div className="break-words text-[11.5px] text-muted-2">{player.fullName}</div>
      </div>
      <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-gold-ink">
        {player.rating}
      </span>
    </div>
  );
}
