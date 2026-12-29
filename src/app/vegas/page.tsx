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
    "Best-of-X Scrabble bouts with automatic Biggie tracking: J, K, Q, X, Z, both blanks, and both bingos scored live from the game itself. Spectate any public bout, or create your own.",
};

function fmtNaira(kobo: number): string {
  return `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(kobo / 100)}`;
}

function fmtDate(ms: number): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(ms));
}

const STATUS_STYLES: Record<string, string> = {
  awaiting_opponent: "border-gold/50 text-gold-ink",
  ready: "border-emerald/50 text-emerald-ink",
  in_progress: "border-emerald/50 text-emerald-ink",
  completed: "border-line text-muted",
  cancelled: "border-crimson/40 text-crimson-ink",
};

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

function BoutCard({ href, title, subtitle, status, meta }: { href: string; title: string; subtitle: string; status: string; meta: string }) {
  return (
    <Link href={href} className="block rounded-[18px] border border-line bg-surface p-5 transition hover:-translate-y-0.5 hover:border-gold/60">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-[17px] font-extrabold leading-tight text-ink">{title}</h3>
        <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[10.5px] font-bold tracking-wide ${STATUS_STYLES[status] ?? "border-line text-muted"}`}>
          {status.replace("_", " ").toUpperCase()}
        </span>
      </div>
      <p className="mt-1.5 text-[13.5px] text-muted">{subtitle}</p>
      <p className="mt-3 text-[12.5px] font-semibold text-faint">{meta}</p>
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

  const publicBouts = await convexPublicQuery<PublicBout[]>(api.vegas.listPublicBouts, {}).catch(() => []);
  const challenges = registeredUser
    ? myBouts.filter((b) => b.status === "awaiting_opponent" && b.playerTwoId === registeredUser.id && b.acceptedVersionP2 < b.conditionsVersion)
    : [];

  return (
    <AppShell active="vegas">
      <div className="mx-auto w-full max-w-[1080px] px-5 pb-16 pt-8 sm:px-7 sm:pt-10 lg:pb-20">
        <span className="inline-block rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-[11px] font-bold tracking-[0.18em] text-gold-ink">
          KOALA VEGAS
        </span>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-4xl font-black leading-[1.05] tracking-tight text-ink sm:text-5xl">
              Every bout has a story. Every Biggie counts.
            </h1>
            <p className="mt-3 text-[16px] leading-relaxed text-muted">
              Best-of-X Scrabble bouts with automatic Biggie tracking — played or held at the end,
              every category counted, no scorekeeper in the group chat.
            </p>
          </div>
          <Link href="/vegas/new" className="koala-btn-amber inline-flex min-h-[48px] items-center rounded-full px-6 text-[15px] font-extrabold">
            Create a bout
          </Link>
        </div>

        <div className="mt-8 flex flex-wrap gap-2" aria-label="The nine Biggies">
          {["J", "K", "Q", "X", "Z", "Blank 1", "Blank 2", "Bingo 1", "Bingo 2"].map((label) => (
            <span key={label} className="rounded-[10px] border border-line bg-surface px-3 py-2 text-[13px] font-extrabold text-ink lg-num tabular-nums">
              {label}
            </span>
          ))}
          <span className="px-1 py-2 text-[13px] text-muted">Play it or finish holding it — that’s how a Biggie is won.</span>
        </div>

        {!registeredUser ? (
          <section className="mt-10 rounded-[18px] border border-line bg-surface p-6">
            <h2 className="text-xl font-extrabold text-ink">Log in to play a bout</h2>
            <p className="mt-2 max-w-xl text-[14.5px] leading-relaxed text-muted">
              Bouts are agreement-based: both players need registered Koala accounts so conditions,
              acceptances, and scorecards are tied to real identities. Spectating public bouts needs no account at all.
            </p>
            <Link href="/" className="koala-btn-amber mt-4 inline-flex min-h-[44px] items-center rounded-full px-5 text-sm font-extrabold">
              Create free account / Log in
            </Link>
          </section>
        ) : null}

        {registeredUser && challenges.length > 0 ? (
          <section className="mt-10">
            <h2 className="text-xl font-extrabold text-ink">Challenges for you</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {challenges.map((b) => (
                <BoutCard
                  key={b._id}
                  href={`/vegas/bout/${b._id}`}
                  title={b.title || `Bout ${opponentLabel(b)}`}
                  subtitle={`Best of ${b.formatBestOf} · Stake ${fmtNaira(b.matchStakeKobo)} · Biggie ${fmtNaira(b.biggieValueKobo)}`}
                  status={b.status}
                  meta={`Conditions v${b.conditionsVersion} · waiting for your acceptance`}
                />
              ))}
            </div>
          </section>
        ) : null}

        {registeredUser ? (
          <section className="mt-10">
            <h2 className="text-xl font-extrabold text-ink">My bouts</h2>
            {myBouts.length === 0 ? (
              <p className="mt-3 text-[14.5px] text-muted">None yet. Create one — it takes a minute, and the Biggies engine does the accounting.</p>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {myBouts.map((b) => (
                  <BoutCard
                    key={b._id}
                    href={`/vegas/bout/${b._id}`}
                    title={b.title || `Bout ${opponentLabel(b)}`}
                    subtitle={`Best of ${b.formatBestOf} · Stake ${fmtNaira(b.matchStakeKobo)} · Biggie ${fmtNaira(b.biggieValueKobo)}`}
                    status={b.status}
                    meta={`${b.playerOneWins}—${b.playerTwoWins} · updated ${fmtDate(b.updatedAt)}`}
                  />
                ))}
              </div>
            )}
          </section>
        ) : null}

        <section className="mt-10">
          <h2 className="text-xl font-extrabold text-ink">Public bouts — live & recent</h2>
          {publicBouts.length === 0 ? (
            <p className="mt-3 text-[14.5px] text-muted">No public bouts yet. The first one might as well be yours.</p>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {publicBouts.map((b) => (
                <BoutCard
                  key={b.id}
                  href={`/vegas/bout/${b.id}`}
                  title={b.title || `Bout vs @${b.players[1]?.handle ?? "…"}`}
                  subtitle={`@${b.players[0]?.handle ?? "P1"} vs @${b.players[1]?.handle ?? "P2"} · Best of ${b.formatBestOf}`}
                  status={b.status}
                  meta={`${b.playerOneWins}—${b.playerTwoWins} · Stake ${fmtNaira(b.matchStakeKobo)} · Biggie ${fmtNaira(b.biggieValueKobo)}`}
                />
              ))}
            </div>
          )}
        </section>

        <p className="mt-10 max-w-2xl text-[13px] leading-relaxed text-faint">
          Koala Vegas calculates the conditions both players agree to and the Biggies advantage from the games
          themselves. Koala never holds stakes, moves money, or guarantees settlement between players.
        </p>
      </div>
    </AppShell>
  );
}
