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
              className="inline-flex min-h-[40px] items-center gap-2 text-[11.5px] font-semibold text-[#9E998E] transition hover:text-white"
            >
              <StarSquareIcon size={14} className="text-[#F5B800]" />
              The Forge
            </Link>
          }
        />

        <div className="mb-3 inline-flex rounded-[11px] border border-white/[0.05] bg-[#21201D] p-1">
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
                  ? "bg-white/[0.06] text-white"
                  : "text-[#9E998E] hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {scope === "club" && (
          <div className="mb-5 flex items-center gap-1 overflow-x-auto rounded-[11px] border border-white/[0.05] bg-[#21201D] p-1">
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
                    ? "bg-white/[0.06] text-white"
                    : "text-[#9E998E] hover:text-white"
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
              <div className="rounded-[16px] border border-white/[0.05] bg-[#262421] p-8 text-center text-xs text-[#8C877D]">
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
              <div className="rounded-[16px] border border-white/[0.05] bg-[#262421] p-6 text-center text-xs text-[#8C877D]">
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

                <div className="overflow-hidden rounded-[16px] border border-white/[0.05] bg-[#262421]">
                  <div className="flex items-center justify-between border-b border-white/[0.05] px-5 py-4">
                    <span className="text-[12px] font-semibold text-[#9E998E]">
                      {activeLabel?.label} · {activeLabel?.short}
                    </span>
                    <span className="text-[11.5px] text-[#8C877D]">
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
            <div className="rounded-[16px] border border-white/[0.05] bg-[#262421] p-4">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-bold text-white">Forge rating</span>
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
                  <div className="text-[10px] font-semibold text-[#8C877D]">
                    Forge streak
                  </div>
                  <div className="text-base font-extrabold tabular-nums text-white">
                    {stats?.streak ?? 0}d
                  </div>
                </div>
                <div className="rounded-[10px] border border-white/[0.06] bg-[#21201D] px-2.5 py-2 text-center">
                  <div className="text-[10px] font-semibold text-[#8C877D]">
                    This week
                  </div>
                  <div className="text-base font-extrabold tabular-nums text-white">
                    {stats && stats.attempted > 0 ? `${weeklyTrainingAccuracy(stats)}%` : "—"}
                  </div>
                </div>
              </div>
              <Link
                href="/train"
                className="mt-4 flex min-h-[40px] items-center justify-center rounded-[9px] bg-white/[0.06] text-[12px] font-bold text-white transition hover:bg-white/[0.1]"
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
              <div className="rounded-[16px] border border-white/[0.05] bg-[#262421] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold text-[#6AD1A3]">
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

            <div className="rounded-[16px] border border-white/[0.05] bg-[#262421] p-4">
              <div className="text-[12.5px] font-bold text-white">How the table works</div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#8C877D]">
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
    player.rank === 1 ? "text-[#F5B800]" : player.rank === 2 ? "text-[#C8C3B8]" : "text-[#C98B5A]";
  return (
    <div
      className={`rounded-[16px] border border-white/[0.05] bg-[#262421] p-3.5 text-center ${
        isYou ? "ring-1 ring-[#4EE2A4]/45" : ""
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
        className="mt-2 block min-w-0 break-words text-[11.5px] font-bold text-white hover:text-[#F5B800]"
      >
        @{player.handle}
      </Link>
      <div className="mt-0.5 flex items-center justify-center gap-1 text-[10px] text-[#8C877D]">
        <CountryFlag code={player.countryCode} size={11} />
        <span className="break-words">{player.fullName}</span>
      </div>
      <div className={`mt-1.5 text-[18px] font-extrabold tabular-nums ${medal}`}>{player.rating}</div>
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
      className={`flex min-h-[60px] items-center gap-3 px-5 py-3.5 ${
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
          className="flex min-w-0 items-center gap-1.5 text-[13px] font-bold text-white hover:text-[#F5B800]"
        >
          <span className="break-words">@{player.handle}</span>
          <CountryFlag code={player.countryCode} size={12} />
          {isYou && (
            <span className="rounded-[5px] bg-[#229968]/18 px-1 py-px text-[8px] font-extrabold text-[#6AD1A3] uppercase">
              You
            </span>
          )}
        </Link>
        <div className="break-words text-[11.5px] text-[#8C877D]">{player.fullName}</div>
      </div>
      <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-[#F5B800]">
        {player.rating}
      </span>
    </div>
  );
}
