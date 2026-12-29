import type { Metadata } from "next";
import Link from "next/link";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { AppShell } from "@/components/AppShell";
import { getUserById } from "@/server/authStore";
import { convexPublicQuery } from "@/server/convex";
import { getCurrentUser } from "@/server/httpAuth";
import { listMyBouts, type BoutDoc } from "@/server/vegasStore";

export const metadata: Metadata = {
  title: "Koala Vegas — Every Biggie Counts",
  description:
    "Head-to-head Scrabble bouts with automatic Biggie tracking: J, K, Q, X, Z, both blanks, and both bingos counted from the game itself. Watch a public bout or create your own.",
};

function fmtNaira(kobo: number): string {
  return `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(kobo / 100)}`;
}

function fmtDate(ms: number): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(ms));
}

const STATUS_WORDS: Record<string, string> = {
  awaiting_opponent: "Waiting for opponent",
  ready: "Ready to start",
  in_progress: "Live now",
  completed: "Finished",
  cancelled: "Cancelled",
};

const STATUS_DOTS: Record<string, string> = {
  awaiting_opponent: "bg-gold",
  ready: "bg-emerald",
  in_progress: "bg-emerald animate-live-breath",
  completed: "bg-faint",
  cancelled: "bg-crimson",
};

const BIGGIE_TILES: { face: string; label: string; points?: number }[] = [
  { face: "J", label: "J", points: 10 },
  { face: "K", label: "K", points: 5 },
  { face: "Q", label: "Q", points: 10 },
  { face: "X", label: "X", points: 8 },
  { face: "Z", label: "Z", points: 10 },
  { face: "?", label: "Blank 1" },
  { face: "?", label: "Blank 2" },
  { face: "7", label: "Bingo 1" },
  { face: "7", label: "Bingo 2" },
];

type PublicBout = {
  id: string;
  title?: string;
  formatBestOf: number;
  matchStakeKobo: number;
  biggieValueKobo: number;
  status: string;
  playerOneWins: number;
  playerTwoWins: number;
  updatedAt: number;
  players: [{ handle: string } | null, { handle: string } | null];
};

function BoutCard({
  href,
  title,
  matchup,
  status,
  score,
  terms,
  meta,
}: {
  href: string;
  title: string;
  matchup?: string;
  status: string;
  score?: string;
  terms: string;
  meta: string;
}) {
  return (
    <Link
      href={href}
      className="block rounded-[20px] border border-line-strong bg-surface p-5 shadow-card transition-colors hover:border-gold/60"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 text-[12.5px] font-bold text-muted">
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOTS[status] ?? "bg-faint"}`} aria-hidden="true" />
          <span className="truncate">{STATUS_WORDS[status] ?? status.replace(/_/g, " ")}</span>
        </span>
        {score ? <span className="shrink-0 text-[16px] font-black tabular-nums text-ink">{score}</span> : null}
      </div>
      <h3 className="mt-2.5 text-[17px] leading-tight font-extrabold text-ink [overflow-wrap:anywhere]">{title}</h3>
      {matchup ? <p className="mt-1 text-[14px] font-semibold text-muted [overflow-wrap:anywhere]">{matchup}</p> : null}
      <p className="mt-3 text-[13.5px] font-medium text-muted tabular-nums">{terms}</p>
      <p className="mt-1 text-[12.5px] text-faint">{meta}</p>
    </Link>
  );
}

export default async function VegasHubPage() {
  const user = await getCurrentUser().catch(() => null);
  const registeredUser = user && !user.isGuest ? user : null;

  const myBouts: BoutDoc[] = registeredUser ? await listMyBouts(registeredUser.id).catch(() => []) : [];
  const handleById = new Map<string, string>();
  if (registeredUser) {
    const ids = new Set<string>();
    for (const b of myBouts) {
      ids.add(b.playerOneId);
      if (b.playerTwoId) ids.add(b.playerTwoId);
    }
    await Promise.all(
      [...ids].map(async (id) => {
        const u = await getUserById(id).catch(() => null);
        if (u) handleById.set(id, u.handle);
      }),
    );
  }
  const opponentLabel = (b: BoutDoc): string => {
    if (!registeredUser) return "Bout";
    const otherId = b.playerOneId === registeredUser.id ? b.playerTwoId : b.playerOneId;
    const handle = otherId ? handleById.get(otherId) : undefined;
    return otherId ? `vs @${handle ?? "…"}` : b.invitedPlayerId ? "Opponent invited" : "Open invite";
  };
  const matchupFor = (b: BoutDoc): string => {
    const p1 = handleById.get(b.playerOneId) ?? "Player 1";
    const p2 = b.playerTwoId ? (handleById.get(b.playerTwoId) ?? "Player 2") : "Waiting…";
    return `@${p1} vs @${p2}`;
  };
  const termsFor = (b: { formatBestOf: number; matchStakeKobo: number; biggieValueKobo: number }): string =>
    `${b.formatBestOf === 1 ? "One game" : `Best of ${b.formatBestOf}`} · ${fmtNaira(b.matchStakeKobo)} each · ${fmtNaira(b.biggieValueKobo)} per Biggie`;
  const scoreFor = (b: { playerOneWins: number; playerTwoWins: number }): string | undefined =>
    b.playerOneWins + b.playerTwoWins > 0 ? `${b.playerOneWins}–${b.playerTwoWins}` : undefined;

  const publicBouts = await convexPublicQuery<PublicBout[]>(api.vegas.listPublicBouts, {}).catch(() => []);
  const challenges = registeredUser
    ? myBouts.filter((b) => b.status === "awaiting_opponent" && b.playerTwoId === registeredUser.id && b.acceptedVersionP2 < b.conditionsVersion)
    : [];

  return (
    <AppShell active="vegas">
      <div className="mx-auto w-full max-w-[1080px] px-5 pb-16 pt-8 sm:px-7 sm:pt-10 lg:pb-20">
        <div className="max-w-2xl">
          <h1 className="text-[38px] leading-[1.08] font-black tracking-tight text-ink sm:text-5xl">Every Biggie counts.</h1>
          <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-muted">
            Head-to-head Scrabble matches on Koala. Play a J, K, Q, X or Z — or still be holding it when the game ends — and Koala
            counts it for you. Both blanks and both bingos count too.
          </p>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link href="/vegas/new" className="koala-btn-amber inline-flex min-h-[50px] items-center rounded-full px-6 text-[15px] font-extrabold">
            Create a bout
          </Link>
          <a href="#biggies" className="text-[14px] font-bold text-muted underline-offset-4 hover:text-ink hover:underline">
            How Biggies work
          </a>
        </div>

        <section id="biggies" className="mt-10 scroll-mt-24" aria-label="The nine Biggies">
          <h2 className="text-[15px] font-extrabold text-ink">The nine Biggies</h2>
          <div className="mt-3.5 flex flex-wrap gap-x-4 gap-y-3">
            {BIGGIE_TILES.map((t) => (
              <div key={t.label} className="flex w-[52px] flex-col items-center gap-1.5">
                <span className="koala-tile-ivory relative grid h-11 w-11 place-items-center rounded-[9px] text-[18px] leading-none font-black">
                  {t.face}
                  {t.points ? <span className="absolute right-1 bottom-0.5 text-[8px] font-bold text-[#7a6d53]">{t.points}</span> : null}
                </span>
                <span className="text-[11px] font-semibold text-muted">{t.label}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 max-w-xl text-[13.5px] leading-relaxed text-faint">
            Each Biggie can be won once per game: by playing the tile, or by holding it on your rack when the game ends. The two bingos
            are the first two 7-tile plays.
          </p>
        </section>

        {!registeredUser ? (
          <section className="mt-10 rounded-[20px] border border-line-strong bg-surface p-6 shadow-card">
            <h2 className="text-xl font-extrabold text-ink">Log in to play a bout</h2>
            <p className="mt-2 max-w-xl text-[14.5px] leading-relaxed text-muted">
              You need a Koala account to agree the terms and play. Watching a public bout needs no account — open any bout below.
            </p>
            <Link href="/" className="koala-btn-amber mt-4 inline-flex min-h-[46px] items-center rounded-full px-5 text-sm font-extrabold">
              Log in to play
            </Link>
          </section>
        ) : null}

        {registeredUser && challenges.length > 0 ? (
          <section className="mt-10">
            <h2 className="text-xl font-extrabold text-ink">Challenges for you</h2>
            <p className="mt-1 text-[14px] text-muted">Someone is waiting for you to accept these terms.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {challenges.map((b) => (
                <BoutCard
                  key={b._id}
                  href={`/vegas/bout/${b._id}`}
                  title={b.title || matchupFor(b)}
                  matchup={b.title ? matchupFor(b) : undefined}
                  status={b.status}
                  terms={termsFor(b)}
                  meta="Waiting for your acceptance"
                />
              ))}
            </div>
          </section>
        ) : null}

        {registeredUser ? (
          <section className="mt-10">
            <h2 className="text-xl font-extrabold text-ink">Your bouts</h2>
            {myBouts.length === 0 ? (
              <p className="mt-2 max-w-lg text-[14.5px] leading-relaxed text-muted">
                None yet.{" "}
                <Link href="/vegas/new" className="font-bold text-gold-ink underline-offset-4 hover:underline">
                  Create your first bout
                </Link>{" "}
                — Koala does the counting.
              </p>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {myBouts.map((b) => (
                  <BoutCard
                    key={b._id}
                    href={`/vegas/bout/${b._id}`}
                    title={b.title || `Bout ${opponentLabel(b)}`}
                    matchup={b.title && b.playerTwoId ? matchupFor(b) : undefined}
                    status={b.status}
                    score={scoreFor(b)}
                    terms={termsFor(b)}
                    meta={`Updated ${fmtDate(b.updatedAt)}`}
                  />
                ))}
              </div>
            )}
          </section>
        ) : null}

        <section className="mt-10">
          <h2 className="text-xl font-extrabold text-ink">Public bouts</h2>
          {publicBouts.length === 0 ? (
            <p className="mt-2 max-w-lg text-[14.5px] leading-relaxed text-muted">
              No public bouts yet. The first one might as well be yours.
            </p>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {publicBouts.map((b) => (
                <BoutCard
                  key={b.id}
                  href={`/vegas/bout/${b.id}`}
                  title={b.title || `@${b.players[0]?.handle ?? "Player 1"} vs @${b.players[1]?.handle ?? "Waiting…"}`}
                  matchup={
                    b.title ? `@${b.players[0]?.handle ?? "Player 1"} vs @${b.players[1]?.handle ?? "Waiting…"}` : undefined
                  }
                  status={b.status}
                  score={scoreFor(b)}
                  terms={termsFor(b)}
                  meta={`Updated ${fmtDate(b.updatedAt)}`}
                />
              ))}
            </div>
          )}
        </section>

        <p className="mt-10 max-w-2xl text-[13px] leading-relaxed text-faint">
          Koala records the terms both players agree to and counts the Biggies from the games themselves. Koala does not hold, move,
          or guarantee stake money — players settle between themselves.
        </p>
      </div>
    </AppShell>
  );
}
