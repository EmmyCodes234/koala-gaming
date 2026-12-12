"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DEFAULT_RATING } from "@/lib/elo";
import { getEloDelta } from "@/lib/gameFormat";
import { playTactileCue } from "@/lib/soundEffects";
import type { OpenSeekRecord } from "@/server/seekStore";
import { AppShell, openAuthModal } from "./AppShell";
import { CountryFlag } from "./CountryFlag";
import { PlayerAvatar } from "./PlayerAvatar";
import { AccountStrip, ErrorBanner, Panel } from "./lobby/LobbyBits";
import { SeekFormatLine } from "./lobby/SeekFormatLine";
import { SkeletonList } from "./skeleton/Skeleton";
import { SeekModal, type SeekAudience } from "./lobby/LobbyModals";
import { useGameSetup } from "./lobby/useGameSetup";
import { useLobbyData } from "./lobby/useLobbyData";
import { cancelOpenTable, joinOpenTable, publishOpenTable } from "./lobby/lobbyApi";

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
    <div className="flex items-start justify-between gap-3 px-5 py-4 transition duration-150 hover:bg-surface-3">
      <div className="flex min-w-0 items-start gap-2.5">
        <PlayerAvatar
          src={seek.avatarUrl}
          name={seek.hostName}
          size={34}
          statusDot={direct ? "online" : null}
        />
        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
            <Link
              href={`/u/${encodeURIComponent(seek.hostHandle)}`}
              className="min-w-0 break-words text-[14px] font-bold text-ink hover:text-gold-ink"
            >
              @{seek.hostHandle}
            </Link>
            <CountryFlag code={seek.countryCode} size={12} />
            <span className="text-[11.5px] font-bold tabular-nums text-muted-2">
              · {seek.rating}
            </span>
            {duplicates > 1 ? (
              <span
                title={`Also open: ${hosts.map((h) => `@${h}`).join(", ")}`}
                className="text-[11px] font-bold tabular-nums text-muted-2"
              >
                · ×{duplicates}
              </span>
            ) : null}
          </div>
          <div className="mt-1 text-[11.5px] leading-relaxed tabular-nums text-muted">
            <SeekFormatLine seek={seek} />
            {seek.targetHandle
              ? direct
                ? " · Direct to you"
                : ` · Direct → @${seek.targetHandle}`
              : ""}
            {!mine ? ` · +${delta.win}/-${delta.loss}` : ""}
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
  const count = groups.reduce((sum, g) => sum + g.duplicates, 0);
  return (
    <section className="min-w-0">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <h2 className="text-[15px] font-bold text-ink">{title}</h2>
        {hint ? <span className="text-[11.5px] text-muted-2">{hint}</span> : null}
        {count > 0 ? (
          <span className="text-[11.5px] font-bold tabular-nums text-muted-2">({count})</span>
        ) : null}
      </div>
      <div className="mt-2 divide-y divide-line border-t border-line">
        {groups.length === 0 ? (
          <p className="py-3 text-[12.5px] text-muted">{empty}</p>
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
    </section>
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

  const myRating = user?.ratings.cswRapid ?? DEFAULT_RATING;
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
      <div className="mx-auto w-full max-w-[1120px] px-5 pt-6 pb-10 sm:px-7 sm:pt-8 lg:pb-14">
        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          {ready ? <AccountStrip user={user} /> : <div className="h-10 w-48 rounded-[10px] bg-wash-soft" />}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openSetup("anyone")}
              className="koala-btn-amber inline-flex min-h-[38px] cursor-pointer items-center rounded-[10px] px-3.5 py-1.5 text-xs font-extrabold"
            >
              Open a table
            </button>
            <button
              type="button"
              onClick={() => openSetup("direct")}
              className="inline-flex min-h-[38px] cursor-pointer items-center px-1 text-xs font-bold text-muted transition hover:text-ink"
            >
              Challenge a handle
            </button>
          </div>
        </div>

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        {notice ? (
          <div className="mb-4 flex items-start justify-between gap-3 rounded-[10px] border border-emerald/40 bg-emerald/15 px-3.5 py-2.5 text-[11.5px] font-semibold text-emerald-ink">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="cursor-pointer text-[10.5px] font-bold text-emerald-ink/80 hover:text-ink"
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
          <section className="px-1 py-2">
            <h2 className="text-lg font-bold text-ink">Sign in to join the seek board</h2>
            <p className="mt-2 max-w-sm text-xs leading-relaxed text-muted">
              Seeks are open tables and direct handle challenges posted by club members. Sign in to
              accept one or publish your own.
            </p>
            <div className="mt-3 flex gap-2">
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
          </section>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-8">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-0.5">
                <span className="text-[11px] font-bold tracking-[0.08em] text-muted-2 uppercase">
                  Filters
                </span>
                <div className="flex items-center gap-3.5">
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
                      className={`min-h-[38px] cursor-pointer px-0.5 text-[12px] transition ${
                        ratedFilter === opt.id
                          ? "font-bold text-ink underline decoration-gold decoration-2 underline-offset-4"
                          : "font-semibold text-muted hover:text-ink"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <span className="flex items-center gap-2 text-[12px] text-muted">
                  Rating between
                  <input
                    value={minRating}
                    onChange={(e) => setMinRating(e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
                    inputMode="numeric"
                    placeholder="Min"
                    aria-label="Minimum opponent rating"
                    className="w-14 border-b border-line-strong bg-transparent pb-0.5 text-center text-[12px] font-bold tabular-nums text-ink placeholder:font-semibold placeholder:text-faint focus:border-gold focus:outline-none"
                  />
                  and
                  <input
                    value={maxRating}
                    onChange={(e) => setMaxRating(e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
                    inputMode="numeric"
                    placeholder="Max"
                    aria-label="Maximum opponent rating"
                    className="w-14 border-b border-line-strong bg-transparent pb-0.5 text-center text-[12px] font-bold tabular-nums text-ink placeholder:font-semibold placeholder:text-faint focus:border-gold focus:outline-none"
                  />
                </span>
                {filtersActive ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRatedFilter("all");
                      setMinRating("");
                      setMaxRating("");
                    }}
                    className="min-h-[38px] cursor-pointer px-0.5 text-[12px] font-semibold text-muted transition hover:text-ink"
                  >
                    Clear
                  </button>
                ) : null}
              </div>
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

            <div className="flex min-w-0 flex-col gap-8">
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

              <div>
                <h2 className="text-[15px] font-bold text-ink">How seeks work</h2>
                <div className="mt-2 space-y-2.5 text-[12.5px] leading-relaxed text-muted">
                  <p>
                    <strong className="font-bold text-ink">Open seek.</strong> Publish your settings
                    and any online player can take the seat.
                  </p>
                  <p>
                    <strong className="font-bold text-ink">Direct seek.</strong> Search a handle and
                    send a private table only that player can accept.
                  </p>
                  <p>Seeks expire after 30 minutes so old tables never clutter the board.</p>
                </div>
              </div>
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
