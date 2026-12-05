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
  { id: "cswRapid", label: "Rapid", short: "International" },
  { id: "cswRegular", label: "Regular", short: "International" },
  { id: "cswBlitz", label: "Blitz", short: "International" },
  { id: "nwlRapid", label: "Rapid", short: "North America" },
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
              className="koala-btn-amber inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] px-3 text-xs font-extrabold"
            >
              <StarSquareIcon size={14} />
              The Forge
            </Link>
          }
        />

        <div className="mb-2.5 inline-flex rounded-[12px] border border-white/[0.08] bg-[#21201D] p-1">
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
              className={`min-h-[36px] cursor-pointer rounded-[9px] px-3 text-xs font-extrabold transition ${
                scope === tab.id
                  ? "bg-[#F5B800] text-[#181715]"
                  : "text-[#C8C3B8] hover:bg-[#2E2C28] hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {scope === "club" && (
          <div className="mb-4 flex items-center gap-1.5 overflow-x-auto rounded-[12px] border border-white/[0.08] bg-[#21201D] p-1">
            {CATEGORY_LABELS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  playTactileCue("tick");
                  setCategory(item.id);
                }}
                className={`min-h-[38px] shrink-0 cursor-pointer rounded-[9px] px-3 text-left transition ${
                  category === item.id
                    ? "bg-[#F5B800] text-[#181715]"
                    : "text-[#C8C3B8] hover:bg-[#2E2C28] hover:text-white"
                }`}
              >
                <span className="block text-[11.5px] font-extrabold leading-tight">
                  {item.label}
                </span>
                <span
                  className={`block text-[9px] font-bold leading-tight ${
                    category === item.id ? "text-[#181715]/70" : "text-[#6E6A61]"
                  }`}
                >
                  {item.short}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8">
            {loading ? (
              <div className="rounded-[16px] border border-white/[0.08] bg-[#262421] p-8 text-center text-xs text-[#8C877D]">
                Loading the clubhouse table…
              </div>
            ) : error ? (
              <div className="rounded-[16px] border border-[#E03E52]/30 bg-[#262421] p-6 text-center">
                <p className="text-sm font-bold text-[#FF8A98]">{error}</p>
                <button
                  type="button"
                  onClick={() => void load(scope, category)}
                  className="koala-btn-slate mt-3 h-9 cursor-pointer rounded-[9px] px-4 text-xs font-bold"
                >
                  Try again
                </button>
              </div>
            ) : players.length === 0 ? (
              <div className="rounded-[16px] border border-white/[0.08] bg-[#262421] p-6 text-center text-xs text-[#8C877D]">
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

                <div className="overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#262421]">
                  <div className="flex items-center justify-between border-b border-white/[0.07] px-3.5 py-2.5">
                    <span className="text-[11px] font-bold tracking-wide text-[#8C877D] uppercase">
                      {activeLabel?.label} · {activeLabel?.short}
                    </span>
                    <span className="text-[10.5px] text-[#6E6A61]">
                      {players.length} active {players.length === 1 ? "member" : "members"}
                    </span>
                  </div>
                  <div className="divide-y divide-white/[0.05]">
                    {rest.map((player) => (
                      <RankRow key={player.id} player={player} isYou={player.id === user?.id} />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="space-y-3 lg:col-span-4">
            <div className="rounded-[16px] border border-white/[0.08] bg-[#262421] p-4">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-bold tracking-wide text-[#8C877D] uppercase">
                  Your Forge rating
                </span>
                <TrophyTileIcon size={18} className="text-[#F5B800]" />
              </div>
              <div className="mt-1 flex items-end gap-2">
                <span className="text-[34px] leading-none font-extrabold tabular-nums text-white">
                  {stats?.rating ?? 1200}
                </span>
                <span className="pb-1 text-[11px] font-bold text-[#8C877D]">
                  {stats?.solved ?? 0}/{stats?.attempted ?? 0} won
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-[10px] border border-white/[0.06] bg-[#21201D] px-2.5 py-2 text-center">
                  <div className="text-[9px] font-bold tracking-wide text-[#6E6A61] uppercase">
                    Forge streak
                  </div>
                  <div className="text-base font-extrabold tabular-nums text-white">
                    {stats?.streak ?? 0}d
                  </div>
                </div>
                <div className="rounded-[10px] border border-white/[0.06] bg-[#21201D] px-2.5 py-2 text-center">
                  <div className="text-[9px] font-bold tracking-wide text-[#6E6A61] uppercase">
                    This week
                  </div>
                  <div className="text-base font-extrabold tabular-nums text-white">
                    {stats && stats.attempted > 0 ? `${weeklyTrainingAccuracy(stats)}%` : "—"}
                  </div>
                </div>
              </div>
              <Link
                href="/train"
                className="koala-btn-emerald mt-3 flex min-h-[38px] items-center justify-center rounded-[9px] text-xs font-extrabold"
              >
                Train a position
              </Link>
              {!user && (
                <p className="mt-2 text-center text-[10.5px] leading-relaxed text-[#6E6A61]">
                  Forge progress is saved on this device. Sign in to keep clubhouse ratings.
                </p>
              )}
            </div>

            {you && (
              <div className="rounded-[14px] border border-[#229968]/30 bg-[#229968]/8 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-bold tracking-wide text-[#6AD1A3] uppercase">
                    {scope === "forge" ? "Your Forge rank" : "Your clubhouse rank"}
                  </span>
                  <TrophyTileIcon size={16} className="text-[#4EE2A4]" />
                </div>
                <div className="mt-1 flex items-end gap-2">
                  <span className="text-[28px] leading-none font-extrabold tabular-nums text-white">
                    #{you.rank}
                  </span>
                  <span className="pb-0.5 text-[11px] font-bold text-[#8C877D]">
                    {you.rating} rating
                  </span>
                </div>
                <p className="mt-1 text-[10.5px] text-[#6E6A61]">
                  {activeLabel?.label} · {activeLabel?.short}
                </p>
              </div>
            )}

            <div className="rounded-[14px] border border-white/[0.08] bg-[#21201D] p-3.5">
              <div className="text-xs font-bold text-white">How the table works</div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#8C877D]">
                Ratings move after rated games. This page shows the most recently active
                registered members, so the table stays honest: play, and you are on it.
              </p>
              <p className="mt-2 text-[11px] leading-relaxed text-[#8C877D]">
                The Forge rating is separate. It tracks how well you win hard endgames, not how
                often you play.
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
    player.rank === 1 ? "text-[#F5B800]" : player.rank === 2 ? "text-[#C8C3B8]" : "text-[#C98B5A]";
  const border =
    player.rank === 1
      ? "border-[#F5B800]/35 bg-[#F5B800]/8"
      : player.rank === 2
        ? "border-white/[0.14] bg-white/[0.03]"
        : "border-[#C98B5A]/30 bg-[#C98B5A]/8";
  return (
    <div className={`rounded-[14px] border p-2.5 text-center ${border} ${isYou ? "ring-1 ring-[#4EE2A4]/45" : ""}`}>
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
        className="mt-1.5 block truncate text-[11px] font-extrabold text-white hover:text-[#F5B800]"
      >
        @{player.handle}
      </Link>
      <div className="mt-0.5 flex items-center justify-center gap-1 text-[10px] text-[#8C877D]">
        <CountryFlag code={player.countryCode} size={11} />
        <span className="truncate">{player.fullName}</span>
      </div>
      <div className={`mt-1 text-lg font-extrabold tabular-nums ${medal}`}>{player.rating}</div>
      {isYou && (
        <div className="mt-0.5 text-[8.5px] font-extrabold tracking-wide text-[#4EE2A4] uppercase">
          You
        </div>
      )}
    </div>
  );
}

function RankRow({ player, isYou }: { player: RankedPlayer; isYou: boolean }) {
  return (
    <div
      className={`flex min-h-[52px] items-center gap-2.5 px-3.5 py-2 ${
        isYou ? "bg-[#229968]/8" : ""
      }`}
    >
      <span className="w-6 shrink-0 text-right text-[11px] font-extrabold tabular-nums text-[#6E6A61]">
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
          className="flex items-center gap-1.5 truncate text-xs font-bold text-white hover:text-[#F5B800]"
        >
          <span className="truncate">@{player.handle}</span>
          <CountryFlag code={player.countryCode} size={12} />
          {isYou && (
            <span className="rounded-[5px] bg-[#229968]/18 px-1 py-px text-[8px] font-extrabold text-[#6AD1A3] uppercase">
              You
            </span>
          )}
        </Link>
        <div className="truncate text-[10px] text-[#6E6A61]">{player.fullName}</div>
      </div>
      <span className="shrink-0 text-sm font-extrabold tabular-nums text-[#F5B800]">
        {player.rating}
      </span>
    </div>
  );
}
