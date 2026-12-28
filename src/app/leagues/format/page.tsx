import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Format — The Koala League",
  description:
    "How the Koala League works: 12 pre-formed teams, seeding pots, the draw, Sunday matchdays, best-of-3 board series, the table, playoffs, the Shield, and Final Day.",
  alternates: { canonical: "/leagues/format" },
};

const TIEBREAKS: string[] = [
  "League points (3 for a tie win, 1 for a draw)",
  "Cumulative spread across every game played all season",
  "Boards won across the league phase",
  "Ties won",
  "Head-to-head points, then head-to-head boards won, in the tied group",
  "System coin toss — seeding only, never decides a trophy",
];

const SPLIT: [string, string][] = [
  ["Champion", "30%"],
  ["Runner-up", "18%"],
  ["Semi-final losers", "10% each"],
  ["Quarter-final losers", "5% each"],
  ["Shield teams", "3% each"],
];

function SectionHeading({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="lg-sticker -rotate-2 rounded-full bg-[#08251A] px-3 py-1 text-[11px] font-bold tracking-widest text-[#F1D100]">
        {kicker}
      </span>
      <h2 className="lg-display text-3xl leading-tight sm:text-4xl">{title}</h2>
    </div>
  );
}

export default function LeagueFormatPage() {
  return (
    <main>
      {/* Hero */}
      <section className="mx-auto w-full max-w-6xl px-4 pb-6 pt-12 sm:px-6 lg:pt-16">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div className="max-w-xl">
            <span className="lg-burst inline-block -rotate-3 bg-[#005A37] px-5 py-3 text-xs font-bold tracking-widest text-white">
              THE FORMAT
            </span>
            <h1 className="lg-display mt-6 text-6xl leading-[0.95] sm:text-7xl">
              How the
              <br />
              league works<span className="text-[#FF3980]">.</span>
            </h1>
            <p className="mt-5 text-lg font-semibold leading-relaxed">
              Eight ties. One table. One road to the Krown.
            </p>
            <p className="mt-3 text-[16px] leading-relaxed text-[#111111]/70">
              Twelve pre-formed teams, seeded into pots, playing a Champions League-shaped league
              phase on fixed Sundays — then playoffs, quarter-finals, and a Final Day under lights.
              Every decision from the rulebook lives on this page and the Rules page.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href="/leagues/register" className="rounded-full bg-[#F1D100] px-6 py-3 text-[15px] font-bold text-[#111111] shadow-[0_0_0_3px_#ffffff,0_2px_8px_rgba(17,17,17,0.2)] transition-transform hover:-rotate-1">
                Register your team
              </a>
              <a href="/leagues/rules" className="rounded-full border border-[#111111]/15 bg-white px-6 py-3 text-[15px] font-bold transition-transform hover:rotate-1">
                Read the Laws
              </a>
            </div>
          </div>
          <img
            src="/illustrations/league-format-art.jpg"
            alt="The captain koala holding a tournament bracket board, surrounded by league stickers"
            className="lg-card w-full bg-white object-cover"
            style={{ borderRadius: 26 }}
          />
        </div>
      </section>

      {/* Squads + pots */}
      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <SectionHeading kicker="01 · ENTRY" title="Squads, pots, and the draw" />
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <article className="lg-card bg-white p-6">
            <h3 className="lg-display text-2xl">Squads of six</h3>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-[#111111]/75">
              <li>12 pre-formed teams. Koala does not draft for you — bring people you trust.</li>
              <li>Exactly six registered Koala players, captain included. Guest accounts cannot play.</li>
              <li>One registration per captain, one squad per player. Signups close Sunday 10 January.</li>
              <li>First 12 complete squads are in. After that, you’re on the waitlist in order — if a spot opens before the draw, the director promotes the next team and messages its captain.</li>
            </ul>
          </article>
          <article className="lg-card bg-white p-6">
            <h3 className="lg-display text-2xl">Pots by coefficient</h3>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-[#111111]/75">
              <li>A team’s <strong>coefficient</strong> is the average Rapid rating of its four highest-rated players, taken at the draw.</li>
              <li>Four pots of three teams, strongest coefficients in Pot 1.</li>
              <li>The draw gives every team 8 opponents: both other teams in its own pot, plus two from each other pot — 4 home ties, 4 away ties, balanced for everyone.</li>
              <li>Fixtures for the whole season publish at the draw on Friday 15 January. No surprises later.</li>
            </ul>
          </article>
        </div>
      </section>

      {/* Matchday anatomy */}
      <section className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <SectionHeading kicker="02 · MATCHDAY" title="Anatomy of a Sunday" />
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            ["THURSDAY", "Lineups lock", "Away captain submits board order blind by 19:00. Home captain counters by 20:00. Bench of two named. By 21:00 the Matchday Centre publishes every kickoff time and watch link.", "#005A37"],
            ["SUNDAY", "Ties kick off", "Slots at 14:00, 16:00 and 18:00 — two ties per slot, all four boards together. One tie per matchday is the 18:00 marquee, rotated so every team is featured.", "#FF3980"],
            ["MONDAY", "Table settles", "Results lock, the table updates with its animation, and the week’s deciders get their GIFs. Appeals window runs 24 hours from publish.", "#006470"],
          ].map(([kick, titleText, body, accent]) => (
            <article key={titleText} className="lg-card bg-white p-5">
              <span className="inline-block rounded-full px-3 py-1 text-[11px] font-bold tracking-wide text-white" style={{ background: accent }}>
                {kick}
              </span>
              <h3 className="lg-display mt-3 text-2xl">{titleText}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-[#111111]/75">{body}</p>
            </article>
          ))}
        </div>

        <article className="lg-card mt-4 bg-white p-6">
          <h3 className="lg-display text-2xl">Every board is a best-of-3 — and all three games are played</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-[#111111]/75">
            <li>Game 1: home player moves first. Game 2: away player moves first. Game 3: first move by system coin toss before Game 1, logged in the match feed.</li>
            <li>Board won = first to 2 game wins. A mandatory dead rubber cannot flip a decided board — but its spread still counts everywhere.</li>
            <li>Captains may swap in a bench player between games (max one sub per board, two per tie, swapped-out players don’t return).</li>
            <li>10-minute clocks + 60-second overtime, five-point challenge, CSW24. Open book all season.</li>
          </ul>
        </article>
      </section>

      {/* Table */}
      <section className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <SectionHeading kicker="03 · THE TABLE" title="Points, draws, and the spread" />
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <article className="lg-card bg-white p-6">
            <h3 className="lg-display text-2xl">How a tie scores</h3>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-[#111111]/75">
              <li>Win the tie on boards won: <strong>3 points</strong>. Draw it 2–2: <strong>1 point each</strong>. Lose: 0. No bonus points — like the competition we’re nodding to.</li>
              <li>Drawn ties stand in the league phase. Nobody replaying a 2–2 on a Wednesday night.</li>
              <li>Every game’s spread feeds one season-long number per team: <strong>cumulative spread</strong>. It is our goal difference, and it never stops mattering — even dead rubbers move it.</li>
            </ul>
          </article>
          <article className="lg-card bg-white p-6">
            <h3 className="lg-display text-2xl">When teams are level</h3>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-[#111111]/75">
              {TIEBREAKS.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ol>
          </article>
        </div>
      </section>

      {/* Knockouts */}
      <section className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <SectionHeading kicker="04 · KNOCKOUTS" title="The road narrows" />
        <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {[
            ["PLAYOFFS", "5th–12th, two-legged", "5v12 · 6v11 · 7v10 · 8v9 over two Sundays. Four winners join the top 4 in the Quarter-finals; four losers drop into the Shield.", "#FF7D00"],
            ["QUARTER-FINALS", "Top 4 enter, reseeded", "1st–4th face the four playoff winners, reseeded by league position: 1st against the lowest-ranked winner, 4th against the highest. Single tie each, Sunday 11 April.", "#005A37"],
            ["SEMIFINALS", "Two legs", "Four teams, two ties, two Sundays. Same aggregate rules as the playoffs.", "#006470"],
            ["THE KROWN FINAL", "2 May, 18:00", "One tie under lights. 2–2 on boards means a fifth-board decider for the trophy itself. The Shield final runs earlier the same day.", "#FF3980"],
          ].map(([kick, titleText, body, accent]) => (
            <article key={titleText} className="lg-card bg-white p-5">
              <span className="inline-block rounded-full px-3 py-1 text-[11px] font-bold tracking-wide text-white" style={{ background: accent }}>
                {kick}
              </span>
              <h3 className="lg-display mt-3 text-[22px] leading-tight">{titleText}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-[#111111]/75">{body}</p>
            </article>
          ))}
        </div>
        <p className="mt-4 max-w-3xl text-[15px] leading-relaxed text-[#111111]/70">
          <strong className="text-[#111111]">The Shield:</strong> the four playoff losers drop into
          single-tie semifinals alongside the quarter-finals on Sunday 11 April, with the final on
          Final Day afternoon. Nobody’s season ends early — the Shield gets its own road, its own
          deciders, and its slice of the pool.
        </p>
      </section>

      {/* Money + watching */}
      <section className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <div className="grid gap-4 lg:grid-cols-2">
          <article className="rounded-[26px] bg-[#08251A] p-6 text-white sm:p-8">
            <span className="lg-burst inline-block -rotate-2 bg-[#F1D100] px-4 py-2.5 text-xs font-bold tracking-widest text-[#111111]">
              FREE ENTRY
            </span>
            <h3 className="lg-display mt-4 text-3xl">The money</h3>
            <p className="mt-3 text-[15px] leading-relaxed text-white/70">
              Entry is free. The pool is Koala-funded from a ₦100,000 base; a sponsor joining before
              Matchday 1 can only increase it. The final figure is published and locked at the draw,
              then paid out by stage reached. Koala pays each winning captain after Final Day —
              captains are responsible for sharing with their squads. No mid-season renegotiation.
            </p>
            <ul className="mt-4 space-y-2">
              {SPLIT.map(([label, pct]) => (
                <li key={label} className="flex items-center justify-between rounded-full bg-white/10 px-4 py-2 text-sm font-semibold">
                  <span>{label}</span>
                  <span className="lg-num font-bold text-[#F1D100]">{pct}</span>
                </li>
              ))}
            </ul>
          </article>
          <article className="lg-card bg-white p-6 sm:p-8">
            <h3 className="lg-display text-3xl">Watching it live</h3>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-[#111111]/75">
              <li>Fixed Sundays and published kickoff times mean fans always know what’s on and when.</li>
              <li>The Match Centre carries live tie scores, board scores, and the moving table — with the marquee tie pinned and deciders promoted automatically.</li>
              <li>Spectators see live racks. The broadcast analyzer is on tap in Board Watch (eval bar, top lines, move grades) — fans only, never in a player’s client.</li>
              <li>Follow your team or your favourite players for decider alerts. Bench players are visible on tie cards, subs included.</li>
            </ul>
            <a href="/leagues/calendar" className="mt-5 inline-block rounded-full bg-[#08251A] px-5 py-2.5 text-sm font-bold text-white">
              See the calendar →
            </a>
          </article>
        </div>
      </section>
    </main>
  );
}
