"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { playTactileCue } from "@/lib/soundEffects";
import type { OpenSeekRecord } from "@/server/seekStore";
import { AppShell, openAuthModal } from "./AppShell";
import { CountryFlag } from "./CountryFlag";
import { PlayerAvatar } from "./PlayerAvatar";
import { PlusTileIcon } from "./ScrabbleIcons";
import { AccountStrip, ErrorBanner, LexiconBadge, Panel, RuleLabel } from "./lobby/LobbyBits";
import { SkeletonList } from "./skeleton/Skeleton";
import { SeekModal, type SeekAudience } from "./lobby/LobbyModals";
import { useGameSetup } from "./lobby/useGameSetup";
import { useLobbyData } from "./lobby/useLobbyData";
import { cancelOpenTable, joinOpenTable, publishOpenTable } from "./lobby/lobbyApi";

function getEloDelta(myRating: number, opponentRating: number) {
  const expected = 1 / (1 + Math.pow(10, (opponentRating - myRating) / 400));
  return {
    win: Math.max(2, Math.round(24 * (1 - expected))),
    loss: Math.max(2, Math.round(24 * expected)),
  };
}

interface SeekGroup {
  seek: OpenSeekRecord;
  duplicates: number;
  hosts: string[];
}

function collapseIdenticalSeeks(seeks: OpenSeekRecord[]): SeekGroup[] {
  const groups = new Map<string, SeekGroup>();
  for (const seek of seeks) {
    const key = [
      seek.dictionary,
      seek.minutesPerSide,
      seek.incrementSec ?? 0,
      seek.overtimeMinutes ?? 5,
      seek.challengeRule,
      seek.rated ? "rated" : "casual",
      Math.round(seek.rating / 100),
    ].join("|");
    const existing = groups.get(key);
    if (existing) {
      existing.duplicates += 1;
      existing.hosts.push(seek.hostHandle);
    } else {
      groups.set(key, { seek, duplicates: 1, hosts: [seek.hostHandle] });
    }
  }
  return [...groups.values()];
}

function SeekCard({
  seek,
  mine,
  direct,
  myRating,
  busy,
  duplicates = 1,
  hosts = [],
  onJoin,
  onCancel,
}: {
  seek: OpenSeekRecord;
  mine: boolean;
  direct: boolean;
  myRating: number;
  busy: boolean;
  duplicates?: number;
  hosts?: string[];
  onJoin: () => void;
  onCancel: () => void;
}) {
  const delta = getEloDelta(myRating, seek.rating);

  return (
    <div className="flex items-start justify-between gap-3 px-4 py-3 transition duration-150 hover:bg-[#33312D]">
      <div className="flex min-w-0 items-start gap-2.5">
        <PlayerAvatar
          src={seek.avatarUrl}
          name={seek.hostName}
          size={34}
          statusDot={direct ? "online" : null}
        />
        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <Link
              href={`/u/${encodeURIComponent(seek.hostHandle)}`}
              className="truncate text-sm font-bold text-white hover:text-[#F5B800]"
            >
              @{seek.hostHandle}
            </Link>
            <CountryFlag code={seek.countryCode} size={12} />
            <span className="text-[11px] font-bold tabular-nums text-[#C8C3B8]">
              {seek.rating}
            </span>
            {duplicates > 1 ? (
              <span
                title={`Also open: ${hosts.map((h) => `@${h}`).join(", ")}`}
                className="rounded-[5px] bg-[#F5B800]/15 px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-[#F5C642]"
              >
                ×{duplicates}
              </span>
            ) : null}
            {seek.targetHandle ? (
              <span className="rounded-[5px] bg-[#E03E52]/18 px-1.5 py-0.5 text-[10px] font-bold text-[#FF8A98]">
                {direct ? "Direct to you" : `Direct → @${seek.targetHandle}`}
              </span>
            ) : null}
            {!mine ? (
              <span className="hidden rounded-[5px] bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#F5B800] sm:inline-block">
                +{delta.win} / -{delta.loss}
              </span>
            ) : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <LexiconBadge dictionary={seek.dictionary} />
            <span className="rounded-[5px] bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#D8D3C8]">
              {seek.minutesPerSide}
              {seek.incrementSec ? `+${seek.incrementSec}` : "m"}
            </span>
            <span className="rounded-[5px] bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#9E998E]">
              +{seek.overtimeMinutes ?? 5}m OT
            </span>
            <span className="rounded-[5px] bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold text-[#9E998E]">
              <RuleLabel rule={seek.challengeRule} />
            </span>
            <span
              className={`rounded-[5px] px-1.5 py-0.5 text-[10px] font-bold ${
                seek.rated
                  ? "bg-[#229968]/18 text-[#8BE3BD]"
                  : "bg-white/[0.06] text-[#9E998E]"
              }`}
            >
              {seek.rated ? "Rated" : "Casual"}
            </span>
          </div>
        </div>
      </div>

      {mine ? (
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="koala-btn-slate min-h-[34px] shrink-0 cursor-pointer rounded-[9px] px-3.5 py-1.5 text-xs font-bold disabled:opacity-60"
        >
          Cancel
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={onJoin}
          className="koala-btn-emerald min-h-[34px] shrink-0 cursor-pointer rounded-[9px] px-4 py-1.5 text-xs font-extrabold disabled:opacity-60"
        >
          Accept
        </button>
      )}
    </div>
  );
}

function SeekSection({
  title,
  hint,
  groups,
  empty,
  userId,
  myRating,
  busy,
  onJoin,
  onCancel,
}: {
  title: string;
  hint?: string;
  groups: SeekGroup[];
  empty: string;
  userId?: string;
  myRating: number;
  busy: boolean;
  onJoin: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  return (
    <Panel className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2.5">
        <div>
          <h2 className="text-sm font-bold text-white">{title}</h2>
          {hint ? <p className="mt-0.5 text-[10.5px] text-[#8C877D]">{hint}</p> : null}
        </div>
        <span className="rounded-[6px] bg-white/[0.06] px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-[#9E998E]">
          {groups.reduce((sum, g) => sum + g.duplicates, 0)}
        </span>
      </div>
      <div className="divide-y divide-white/[0.05]">
        {groups.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-[#9E998E]">{empty}</p>
        ) : (
          groups.map((group) => (
            <SeekCard
              key={group.seek.id}
              seek={group.seek}
              mine={group.seek.creatorUserId === userId}
              direct={Boolean(group.seek.targetUserId) && group.seek.creatorUserId !== userId}
              myRating={myRating}
              busy={busy}
              duplicates={group.duplicates}
              hosts={group.hosts}
              onJoin={() => onJoin(group.seek.id)}
              onCancel={() => onCancel(group.seek.id)}
            />
          ))
        )}
      </div>
    </Panel>
  );
}

export function SeeksClient() {
  const router = useRouter();
  const { user, openSeeks, ready, refresh } = useLobbyData({
    includeUser: true,
    includeGames: false,
    includeSeeks: true,
    includeChat: false,
  });

  const setup = useGameSetup();
  const [modalOpen, setModalOpen] = useState(false);
  const [audience, setAudience] = useState<SeekAudience>("anyone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ratedFilter, setRatedFilter] = useState<"all" | "rated" | "casual">("all");
  const [minRating, setMinRating] = useState("");
  const [maxRating, setMaxRating] = useState("");

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  const openSetup = (next: SeekAudience) => {
    playTactileCue("tick");
    if (!user || user.isGuest) {
      openAuthModal("signup");
      return;
    }
    setError(null);
    setAudience(next);
    setModalOpen(true);
  };

  const handleCreate = async (targetHandle?: string) => {
    if (!user) {
      setModalOpen(false);
      openAuthModal("signup");
      return;
    }
    playTactileCue("start");
    setBusy(true);
    setError(null);
    const result = await publishOpenTable(setup, targetHandle);
    setBusy(false);
    if (!result.ok) {
      if (result.unauthorized) {
        setModalOpen(false);
        openAuthModal("signup");
        return;
      }
      setError(result.error);
      return;
    }
    setModalOpen(false);
    setNotice(
      targetHandle
        ? `Direct challenge sent to @${targetHandle.replace(/^@/, "")}.`
        : "Your seek is live — anyone online can accept it.",
    );
    await refresh();
  };

  const handleJoin = async (seekId: string) => {
    if (!user || user.isGuest) {
      openAuthModal("signup");
      return;
    }
    playTactileCue("start");
    setBusy(true);
    setError(null);
    const result = await joinOpenTable(seekId);
    setBusy(false);
    if (!result.ok) {
      if (result.unauthorized) {
        openAuthModal("signup");
        return;
      }
      setError(result.error);
      await refresh();
      return;
    }
    if (result.data.gameId) router.push(`/game/${result.data.gameId}`);
    else setError(result.data.error ?? "Could not accept that seek.");
  };

  const handleCancel = async (seekId: string) => {
    playTactileCue("tick");
    setError(null);
    const result = await cancelOpenTable(seekId);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    await refresh();
  };

  const myRating = user?.ratings.cswRapid ?? 1500;
  const mine = openSeeks.filter((seek) => seek.creatorUserId === user?.id);
  const direct = openSeeks.filter(
    (seek) => seek.targetUserId && seek.targetUserId === user?.id && seek.creatorUserId !== user?.id,
  );
  const publicSeeks = openSeeks.filter(
    (seek) => !seek.targetUserId && seek.creatorUserId !== user?.id,
  );

  const minRatingNum = minRating.trim() === "" ? null : Number(minRating);
  const maxRatingNum = maxRating.trim() === "" ? null : Number(maxRating);
  const filteredPublic = publicSeeks.filter((seek) => {
    if (ratedFilter === "rated" && !seek.rated) return false;
    if (ratedFilter === "casual" && seek.rated) return false;
    if (minRatingNum !== null && Number.isFinite(minRatingNum) && seek.rating < minRatingNum) {
      return false;
    }
    if (maxRatingNum !== null && Number.isFinite(maxRatingNum) && seek.rating > maxRatingNum) {
      return false;
    }
    return true;
  });

  const directGroups = useMemo<SeekGroup[]>(
    () => direct.map((seek) => ({ seek, duplicates: 1, hosts: [seek.hostHandle] })),
    [direct],
  );
  const publicGroups = useMemo(() => collapseIdenticalSeeks(filteredPublic), [filteredPublic]);
  const mineGroups = useMemo<SeekGroup[]>(
    () => mine.map((seek) => ({ seek, duplicates: 1, hosts: [seek.hostHandle] })),
    [mine],
  );
  const filtersActive =
    ratedFilter !== "all" || minRating.trim() !== "" || maxRating.trim() !== "";

  return (
    <AppShell active="seeks">
      <div className="mx-auto w-full max-w-[1160px] px-4 pt-4 pb-5 sm:px-6 sm:pt-5 lg:pb-10">
        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          {ready ? <AccountStrip user={user} /> : <div className="h-10 w-48 rounded-[10px] bg-white/[0.04]" />}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openSetup("anyone")}
              className="koala-btn-amber inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[10px] px-3.5 py-1.5 text-xs font-extrabold"
            >
              <PlusTileIcon size={13} />
              Open seek
            </button>
            <button
              type="button"
              onClick={() => openSetup("direct")}
              className="koala-btn-slate inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[10px] px-3.5 py-1.5 text-xs font-bold"
            >
              Challenge a handle
            </button>
          </div>
        </div>

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        {notice ? (
          <div className="mb-4 flex items-start justify-between gap-3 rounded-[10px] border border-[#229968]/40 bg-[#229968]/15 px-3.5 py-2.5 text-[11.5px] font-semibold text-[#9BE7C4]">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="cursor-pointer text-[10.5px] font-bold text-[#9BE7C4]/80 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {!ready ? (
          <Panel className="p-4 sm:p-5">
            <SkeletonList rows={3} />
          </Panel>
        ) : !user ? (
          <Panel className="flex flex-col items-center justify-center gap-3 px-5 py-10 text-center">
            <h2 className="text-lg font-bold text-white">Sign in to join the seek board</h2>
            <p className="max-w-sm text-xs leading-relaxed text-[#9E998E]">
              Seeks are open tables and direct handle challenges posted by club members. Sign in to
              accept one or publish your own.
            </p>
            <div className="mt-1 flex gap-2">
              <button
                type="button"
                onClick={() => openAuthModal("signin")}
                className="koala-btn-slate min-h-[38px] cursor-pointer rounded-[9px] px-3.5 py-1.5 text-xs font-bold"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => openAuthModal("signup")}
                className="koala-btn-amber min-h-[38px] cursor-pointer rounded-[9px] px-3.5 py-1.5 text-xs font-extrabold"
              >
                Create account
              </button>
            </div>
          </Panel>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              <Panel className="p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#9E998E]">
                    Seek filters
                  </span>
                  <div className="flex items-center gap-1 rounded-[9px] bg-[#21201D] p-0.5">
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "rated", label: "Rated" },
                        { id: "casual", label: "Casual" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRatedFilter(opt.id)}
                        className={`min-h-[32px] cursor-pointer rounded-[7px] px-2.5 text-[11px] font-bold transition ${
                          ratedFilter === opt.id
                            ? "bg-[#383531] text-white"
                            : "text-[#8C877D] hover:text-white"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <label className="flex min-h-[34px] items-center gap-1.5 rounded-[8px] border border-white/[0.08] bg-[#21201D] px-2 text-[11px] font-semibold text-[#9E998E]">
                    Rating
                    <input
                      value={minRating}
                      onChange={(e) => setMinRating(e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
                      inputMode="numeric"
                      placeholder="Min"
                      aria-label="Minimum opponent rating"
                      className="w-12 bg-transparent text-center font-bold tabular-nums text-white placeholder:text-[#6E6A61] focus:outline-none"
                    />
                    <span aria-hidden>–</span>
                    <input
                      value={maxRating}
                      onChange={(e) => setMaxRating(e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
                      inputMode="numeric"
                      placeholder="Max"
                      aria-label="Maximum opponent rating"
                      className="w-12 bg-transparent text-center font-bold tabular-nums text-white placeholder:text-[#6E6A61] focus:outline-none"
                    />
                  </label>
                  {filtersActive ? (
                    <button
                      type="button"
                      onClick={() => {
                        setRatedFilter("all");
                        setMinRating("");
                        setMaxRating("");
                      }}
                      className="min-h-[34px] cursor-pointer rounded-[8px] border border-white/[0.08] bg-[#21201D] px-2.5 text-[11px] font-semibold text-[#C8C3B8] hover:bg-[#33312D]"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </Panel>
              <SeekSection
                title="Direct challenges"
                hint="Private seeks aimed at your handle."
                groups={directGroups}
                empty="No direct challenges waiting for you."
                userId={user.id}
                myRating={myRating}
                busy={busy}
                onJoin={handleJoin}
                onCancel={handleCancel}
              />
              <SeekSection
                title="Open tables"
                hint="Any online player can accept these."
                groups={publicGroups}
                empty={
                  filtersActive
                    ? "No open tables match these filters."
                    : "No public seeks right now. Open one and let the club know."
                }
                userId={user.id}
                myRating={myRating}
                busy={busy}
                onJoin={handleJoin}
                onCancel={handleCancel}
              />
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <SeekSection
                title="Your seeks"
                hint="Live until someone accepts or you cancel."
                groups={mineGroups}
                empty="You have no active seeks."
                userId={user.id}
                myRating={myRating}
                busy={busy}
                onJoin={handleJoin}
                onCancel={handleCancel}
              />

              <Panel className="p-4 sm:p-5">
                <h2 className="text-sm font-bold text-white">How seeks work</h2>
                <ul className="mt-2.5 space-y-2 text-[11.5px] leading-relaxed text-[#B6B1A6]">
                  <li>
                    <span className="font-bold text-[#F5B800]">Open seek</span> — publish your
                    settings and any online player can take the seat.
                  </li>
                  <li>
                    <span className="font-bold text-[#FF8A98]">Direct seek</span> — search a handle
                    and send a private table only that player can accept.
                  </li>
                  <li>
                    Seeks expire after 30 minutes so old tables never clutter the board.
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={() => openSetup("anyone")}
                  className="koala-btn-emerald mt-4 inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] py-2 text-xs font-extrabold"
                >
                  <PlusTileIcon size={13} />
                  Create a seek
                </button>
              </Panel>
            </div>
          </div>
        )}
      </div>

      <SeekModal
        open={modalOpen}
        initialAudience={audience}
        setup={setup}
        busy={busy}
        user={user}
        error={error}
        onClose={() => {
          setModalOpen(false);
          setError(null);
        }}
        onCreate={(targetHandle) => void handleCreate(targetHandle)}
      />
    </AppShell>
  );
}
