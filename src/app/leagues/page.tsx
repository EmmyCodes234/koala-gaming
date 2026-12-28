import type { Metadata } from "next";
import { Tiles } from "@/components/blog/Prose";
import { RegisterTeamForm } from "@/components/leagues/RegisterTeamForm";
import { getCurrentUser } from "@/server/httpAuth";
import { listLeagueRegistrationsPublic, type PublicLeagueTeam } from "@/server/leagueStore";
import "./leagues.css";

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

const CALENDAR: [string, string, string, string][] = [
  ["29", "DEC", "Announce", "Captains stake their claim in the group chat."],
  ["10", "JAN", "Registration closes", "Complete squads of six — captain included."],
  ["13", "JAN", "Logo deadline", "Approved logos lock for the season. No logo? A tile crest is assigned."],
  ["15", "JAN", "The draw", "Pots by team coefficient. Fixtures for the whole season, published."],
  ["17", "JAN", "Rehearsal ties", "Non-competitive test ties on the new matchday system."],
  ["24", "JAN", "Matchday 1", "League phase opens. Sundays, 14:00 / 16:00 / 18:00 slots."],
  ["15–17", "FEB", "Transfer window", "Captains swap players with director approval. Rosters lock Wed 17 Feb."],
  ["21", "MAR", "Playoffs begin", "3rd–8th, two-legged — straddling Easter on purpose."],
  ["2", "MAY", "Final Day", "Shield final in the afternoon. The Krown final at 18:00."],
];

const RULES: [string, string, string][] = [
  ["Open book", "Tools allowed and declared — your own eyes, your own screen. Spectators may not relay engine lines to a player live.", "#005A37"],
  ["Clocks", "10 minutes + 60-second overtime. Five-point challenge. CSW24, same as the Christmas Tourney.", "#006470"],
  ["Draws stand", "A 2–2 tie is a draw. Cumulative spread across every game breaks table ties and two-legged aggregates.", "#732500"],
  ["Deciders", "Every board plays all 3 games. Game 3 first move is a coin toss, logged in the match feed.", "#FF3980"],
  ["Subs", "Two bench players named Thursday. Captains swap between games — max one per board, no returns that tie.", "#FF7D00"],
  ["Rain check", "One per team per phase, moved to the Wednesday 19:00 catch-up slot. An unplayed board is conceded 50–0.", "#08251A"],
];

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
  const user = await getCurrentUser();
  const teams = await listLeagueRegistrationsPublic();
  const registeredCount = teams.filter((t) => t.status === "registered").length;
  const captainTeam = user
    ? teams.find((t) => t.captainHandle.toLowerCase() === user.handle.toLowerCase()) ?? null
    : null;
  const emptySlots = Math.max(0, 12 - registeredCount);

  return (
    <main className="league-scope min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-[#111111]/10 bg-[#FCFCFC]/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <a href="#top" className="flex items-center gap-2">
            <span className="rounded-lg bg-[#F1D100] px-2.5 py-1 text-[17px] font-black leading-none text-[#111111]">Koala.</span>
            <span className="lg-sticker -rotate-2 rounded-full bg-[#FF3980] px-2.5 py-1 text-[13px] font-bold tracking-wide text-white">
              LEAGUE
            </span>
          </a>
          <nav className="hidden items-center gap-2 md:flex" aria-label="League sections">
            {[
              ["#album", "Album"],
              ["#format", "Format"],
              ["#calendar", "Calendar"],
              ["#rules", "Rules"],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="rounded-full border border-[#111111]/12 bg-white px-3.5 py-1.5 text-[13px] font-bold transition hover:-rotate-1 hover:border-[#005A37]"
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <a href="https://koalas.lol/" className="hidden text-[13px] font-semibold text-[#111111]/60 underline-offset-4 hover:underline sm:inline">
              Back to Koala
            </a>
            <a
              href="#register"
              className="rounded-full bg-[#08251A] px-4 py-2 text-[13px] font-bold text-white shadow-[0_0_0_3px_#ffffff,0_2px_8px_rgba(17,17,17,0.18)] transition-transform hover:-rotate-1"
            >
              Register
            </a>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section id="top" className="relative overflow-hidden">
        <img
          src="/illustrations/league-hero-collage.jpg"
          alt="Koala League sticker collage — the captain koala holding The Krown trophy, surrounded by league stickers"
          className="absolute inset-0 h-full w-full object-cover object-[72%_50%]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#FCFCFC] via-[#FCFCFC]/85 to-transparent" aria-hidden="true" />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#FCFCFC] to-transparent sm:hidden" aria-hidden="true" />
        <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-24 pt-14 sm:px-6 lg:py-28">
          <div className="max-w-xl">
            <span className="lg-burst inline-block -rotate-3 bg-[#005A37] px-5 py-3 text-xs font-bold tracking-widest text-white">
              SEASON 1 · 2027
            </span>
            <h1 className="lg-display mt-6 text-[15vw] leading-[0.95] sm:text-6xl lg:text-7xl">
              The Koala
              <br />
              League<span className="text-[#FF3980]">.</span>
            </h1>
            <p className="mt-5 text-lg font-semibold leading-relaxed">
              12 teams. Six players a squad. Four boards a tie. One trophy — The Krown.
            </p>
            <p className="mt-3 max-w-md text-[16px] leading-relaxed text-[#111111]/70">
              Club Scrabble, done properly: fixed Sunday matchdays, home and away, a live table,
              and best-of-3 board battles where deciders are worth shouting about.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href="#register"
                className="rounded-full bg-[#F1D100] px-6 py-3 text-[15px] font-bold text-[#111111] shadow-[0_0_0_3px_#ffffff,0_2px_8px_rgba(17,17,17,0.2)] transition-transform hover:-rotate-1"
              >
                Register your team — free
              </a>
              <a
                href="#format"
                className="rounded-full border border-[#111111]/15 bg-white px-6 py-3 text-[15px] font-bold transition-transform hover:rotate-1"
              >
                How it works
              </a>
            </div>
            <p className="mt-6 text-[11px] font-bold tracking-[0.18em] text-[#732500]">
              CSW24 · OPEN BOOK · DRAWN TIES STAND · SIGNUPS CLOSE 10 JAN
            </p>
          </div>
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

      {/* Format */}
      <section id="format" className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 pb-16 sm:px-6">
        <div className="rounded-[26px] bg-[#FBF0D3] p-6 sm:p-10">
          <h2 className="lg-display text-4xl sm:text-5xl">How the league works</h2>
          <div className="mt-7 grid gap-4 md:grid-cols-3">
            {[
              ["The draw", "12 pre-formed teams into seeding pots by average rating. Everyone faces 8 different opponents — 4 home, 4 away.", "#005A37"],
              ["Matchday", "Sundays. Four boards kick off together; every board is a best-of-3 series. Away sets its order blind Thursday, home counters.", "#FF3980"],
              ["The table", "3 points for a win, 1 for a draw — 2–2 ties stand. Cumulative spread is the goal difference that settles everything.", "#006470"],
            ].map(([titleText, body, accent]) => (
              <article key={titleText} className="lg-card bg-white p-5">
                <span className="inline-block rounded-full px-3 py-1 text-[11px] font-bold tracking-wide text-white" style={{ background: accent }}>
                  {titleText.toUpperCase()}
                </span>
                <p className="mt-3 text-[15px] leading-relaxed text-[#111111]/75">{body}</p>
              </article>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {["1st–2nd → Quarter-finals", "3rd–8th → Playoffs, two-legged", "9th–12th → Shield", "Final Day · 2 May"].map((label) => (
              <span key={label} className="rounded-full bg-[#08251A] px-4 py-2 text-[13px] font-bold text-white">
                {label}
              </span>
            ))}
          </div>

          {/* Money / Krown band */}
          <div className="mt-8 grid gap-6 rounded-[26px] bg-[#08251A] p-6 text-white sm:p-8 lg:grid-cols-2">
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
        </div>
      </section>

      {/* Calendar */}
      <section id="calendar" className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 pb-16 sm:px-6">
        <h2 className="lg-display text-4xl sm:text-5xl">The road to the Krown</h2>
        <ol className="mt-7 space-y-3">
          {CALENDAR.map(([day, month, titleText, detail]) => (
            <li key={`${day}-${titleText}`} className="lg-card flex items-center gap-4 bg-white p-4 sm:p-5">
              <span className="min-w-[74px] rounded-2xl bg-[#08251A] px-3 py-2 text-center text-white">
                <span className="lg-display block text-xl leading-none">{day}</span>
                <span className="mt-1 block text-[10px] font-bold tracking-[0.2em] text-[#F1D100]">{month}</span>
              </span>
              <span>
                <span className="block text-[16px] font-bold">{titleText}</span>
                <span className="mt-0.5 block text-[14px] leading-relaxed text-[#111111]/65">{detail}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* Rules */}
      <section id="rules" className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 pb-16 sm:px-6">
        <h2 className="lg-display text-4xl sm:text-5xl">House rules</h2>
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {RULES.map(([titleText, body, accent]) => (
            <article key={titleText} className="lg-card bg-white p-5">
              <span className="inline-block rounded-full px-3 py-1 text-[11px] font-bold tracking-wide text-white" style={{ background: accent }}>
                {titleText.toUpperCase()}
              </span>
              <p className="mt-3 text-[15px] leading-relaxed text-[#111111]/75">{body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Register */}
      <section id="register" className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 pb-20 sm:px-6">
        <div className="grid gap-8 rounded-[26px] bg-[#08251A] p-6 sm:p-10 lg:grid-cols-2">
          <div className="text-white">
            <span className="lg-burst inline-block -rotate-2 bg-[#F1D100] px-5 py-3 text-xs font-bold tracking-widest text-[#111111]">
              FREE ENTRY
            </span>
            <h2 className="lg-display mt-5 text-5xl leading-[0.95] sm:text-6xl">
              Bring
              <br />
              your six<span className="text-[#FF3980]">.</span>
            </h2>
            <ul className="mt-6 space-y-3 text-[15px] leading-relaxed text-white/75">
              <li>• A complete squad of six registered Koala players — captain included.</li>
              <li>• One registration per captain. First 12 complete squads take the spots.</li>
              <li>• Logos due by 13 January, locked at the draw — or we assign you a tile crest, permanently.</li>
              <li>• Captain contact stays private. It’s never published on this site.</li>
            </ul>
          </div>
          <RegisterTeamForm
            captainHandle={user && !user.isGuest ? user.handle : null}
            isGuest={Boolean(user?.isGuest)}
            registeredTeamName={captainTeam?.teamName ?? null}
            registeredStatus={captainTeam?.status ?? null}
          />
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#111111]/10">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-[13px] text-[#111111]/55 sm:px-6">
          <p>
            <span className="font-bold text-[#111111]">Koala League · Season 1</span> — part of{" "}
            <a className="font-semibold underline underline-offset-4" href="https://koalas.lol/">
              koalas.lol
            </a>
          </p>
          <p>
            Set in <a className="underline underline-offset-4" href="https://allo.joshpuckett.me" target="_blank" rel="noreferrer">Allo by Josh Puckett</a> · Lift The Krown
          </p>
        </div>
      </footer>
    </main>
  );
}
