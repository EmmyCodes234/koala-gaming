import type { Metadata } from "next";
import { Tiles } from "@/components/blog/Prose";
import { listLeagueRegistrationsPublic, type PublicLeagueTeam } from "@/server/leagueStore";

const title = "The Koala League — Season 1 (2027)";
const description =
  "12 teams. Squads of six. Four boards a tie, every board a best-of-3. Fixed Sunday matchdays, a live table, and one trophy: The Krown. Signups close 10 January.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/leagues" },
  openGraph: {
    type: "website",
    siteName: "Koala League",
    title,
    description,
    url: "/leagues",
    images: [{ url: "/og/koala-league-2026.jpg", width: 1200, height: 630, alt: title }],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/og/koala-league-2026.jpg"],
  },
};

function initialsOf(name: string): string {
  const letters = name
    .replace(/[^a-zA-Z0-9 ]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("");
  return letters || "K";
}

const SPLIT: [string, string][] = [
  ["Champion", "30%"],
  ["Runner-up", "18%"],
  ["Semi-final losers", "10% each"],
  ["Quarter-final losers", "5% each"],
  ["Shield teams", "3% each"],
];

const TICKER =
  "SIGNUPS OPEN ✦ 12 TEAMS ✦ SQUADS OF 6 ✦ FREE ENTRY ✦ CLOSE 10 JAN ✦ DRAW 15 JAN ✦ MATCHDAY 1 · 24 JAN ✦ ";

function TeamCard({ team, index }: { team: PublicLeagueTeam; index: number }) {
  const waitlist = team.status === "waitlist";
  return (
    <article
      className="lg-card relative bg-white p-5"
      style={{ transform: `rotate(${index % 2 === 0 ? -0.6 : 0.6}deg)` }}
    >
      <span
        className={`absolute right-4 top-4 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide text-white ${
          waitlist ? "bg-[#732500]" : "bg-[#005A37]"
        }`}
      >
        {waitlist ? "WAITLIST" : `STICKER No. ${index + 1}`}
      </span>
      <div className="flex items-center gap-3 pr-24">
        <Tiles word={initialsOf(team.teamName)} size={36} />
        <h3 className="lg-display text-[22px] leading-tight">{team.teamName}</h3>
      </div>
      <p className="mt-3 text-[13px] font-semibold text-[#111111]/60">
        Captain <span className="text-[#111111]">@{team.captainHandle}</span>
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {team.playerHandles.map((h) => (
          <span
            key={h}
            className={`rounded-full border border-[#111111]/10 px-2 py-0.5 text-xs font-semibold ${
              h.toLowerCase() === team.captainHandle.toLowerCase()
                ? "bg-[#FFF3C4] text-[#732500]"
                : "bg-[#FCFCFC] text-[#111111]/70"
            }`}
          >
            @{h}
          </span>
        ))}
      </div>
    </article>
  );
}

export default async function LeaguesPage() {
  const teams = await listLeagueRegistrationsPublic();
  const registeredCount = teams.filter((t) => t.status === "registered").length;
  const emptySlots = Math.max(0, 12 - registeredCount);

  return (
    <main>
      {/* Hero — text first, framed collage beside/below. Never text over art. */}
      <section id="top" className="mx-auto w-full max-w-6xl px-4 pb-14 pt-12 sm:px-6 lg:pt-16">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div className="max-w-xl">
            <span className="lg-burst inline-block -rotate-3 bg-[#005A37] px-5 py-3 text-xs font-bold tracking-widest text-white">
              SEASON 1 · 2027
            </span>
            <h1 className="lg-display mt-6 text-6xl leading-[0.95] sm:text-7xl">
              The Koala
              <br />
              League<span className="text-[#FF3980]">.</span>
            </h1>
            <p className="mt-5 text-lg font-semibold leading-relaxed">
              12 teams. Six players a squad. Four boards a tie. One trophy — The Krown.
            </p>
            <p className="mt-3 text-[16px] leading-relaxed text-[#111111]/70">
              Club Scrabble, done properly: fixed Sunday matchdays, home and away, a live table,
              and best-of-3 board battles where deciders are worth shouting about.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href="/leagues/register"
                className="rounded-full bg-[#F1D100] px-6 py-3 text-[15px] font-bold text-[#111111] shadow-[0_0_0_3px_#ffffff,0_2px_8px_rgba(17,17,17,0.2)] transition-transform hover:-rotate-1"
              >
                Register your team — free
              </a>
              <a
                href="/leagues/format"
                className="rounded-full border border-[#111111]/15 bg-white px-6 py-3 text-[15px] font-bold transition-transform hover:rotate-1"
              >
                How it works
              </a>
            </div>
            <p className="mt-6 text-[11px] font-bold tracking-[0.18em] text-[#732500]">
              CSW24 · OPEN BOOK · DRAWN TIES STAND · SIGNUPS CLOSE 10 JAN
            </p>
          </div>
          <img
            src="/illustrations/league-hero-collage.jpg"
            alt="Koala League sticker collage — the captain koala holding The Krown trophy, surrounded by league stickers"
            className="lg-card w-full bg-white object-cover"
            style={{ borderRadius: 26 }}
          />
        </div>
      </section>

      {/* Ticker */}
      <div className="overflow-hidden bg-[#08251A] py-2.5 text-white" aria-hidden="true">
        <div className="lg-ticker-track text-[13px] font-bold tracking-[0.2em]">
          <span className="whitespace-nowrap px-2">{TICKER}</span>
          <span className="whitespace-nowrap px-2">{TICKER}</span>
        </div>
      </div>

      {/* Album */}
      <section id="album" className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="lg-display text-4xl sm:text-5xl">The Album</h2>
            <p className="mt-2 max-w-lg text-[15px] leading-relaxed text-[#111111]/65">
              Every confirmed squad, stuck in place. First 12 complete teams take the league —
              after that, you’re on the waitlist.
            </p>
          </div>
          <span className="lg-sticker -rotate-2 rounded-full bg-[#F1D100] px-4 py-2 text-sm font-bold">
            {registeredCount} of 12 stuck
          </span>
        </div>
        <div className="mt-5 h-3 overflow-hidden rounded-full bg-[#111111]/10" role="progressbar" aria-valuenow={registeredCount} aria-valuemin={0} aria-valuemax={12}>
          <div className="h-full rounded-full bg-[#005A37] transition-all" style={{ width: `${Math.min(100, (registeredCount / 12) * 100)}%` }} />
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {teams.map((team, i) => (
            <TeamCard key={`${team.teamName}-${i}`} team={team} index={i} />
          ))}
          {Array.from({ length: emptySlots }).map((_, i) => (
            <div
              key={`empty-${i}`}
              className="flex min-h-[150px] flex-col items-start justify-between rounded-[26px] border-2 border-dashed border-[#111111]/15 p-5 text-[#111111]/35"
            >
              <span className="lg-display text-2xl">No. {teams.length + i + 1}</span>
              <p className="text-sm font-semibold">Empty — for now. Be sticker No. {teams.length + i + 1}.</p>
            </div>
          ))}
        </div>
        {teams.length === 0 ? (
          <p className="mt-6 text-[15px] text-[#111111]/60">
            The album is still blank — the first captain to register gets sticker No. 1 and permanent bragging rights.
          </p>
        ) : null}
      </section>

      {/* Krown / money band */}
      <section className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6" aria-label="Prize pool">
        <div className="grid gap-6 rounded-[26px] bg-[#08251A] p-6 text-white sm:p-8 lg:grid-cols-2">
          <div>
            <span className="lg-burst inline-block -rotate-2 bg-[#F1D100] px-5 py-3 text-xs font-bold tracking-widest text-[#111111]">
              THE KROWN
            </span>
            <p className="lg-display mt-4 text-3xl leading-tight">Free to enter. Worth winning.</p>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-white/70">
              Season 1 entry is free. The prize pool is Koala-funded from a ₦100,000 base —
              a sponsor joining before Matchday 1 can only make it bigger. The final figure
              is published and locked at the draw. No mid-season renegotiation; we learned that at Christmas.
            </p>
          </div>
          <ul className="space-y-2 self-center">
            {SPLIT.map(([label, pct]) => (
              <li key={label} className="flex items-center justify-between rounded-full bg-white/10 px-4 py-2 text-sm font-semibold">
                <span>{label}</span>
                <span className="lg-num font-bold text-[#F1D100]">{pct}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Explore */}
      <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6" aria-label="Explore the league">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            ["/leagues/format", "How it works", "Pots, matchdays, the table, playoffs and the Shield — the whole format on one page.", "#005A37"],
            ["/leagues/format#calendar", "Calendar & rules", "Every Sunday that matters, from signups on 29 Dec to Final Day on 2 May.", "#006470"],
            ["/leagues/register", "Register your squad", "Captains only: six handles, one form, sticker No. next — free entry.", "#FF3980"],
          ].map(([href, titleText, body, accent]) => (
            <a key={titleText} href={href} className="lg-card group bg-white p-6 transition-transform hover:-rotate-1">
              <span className="inline-block rounded-full px-3 py-1 text-[11px] font-bold tracking-wide text-white" style={{ background: accent }}>
                {titleText.toUpperCase()}
              </span>
              <p className="mt-3 text-[15px] leading-relaxed text-[#111111]/70">{body}</p>
              <p className="mt-4 text-[15px] font-bold">Open →</p>
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}
