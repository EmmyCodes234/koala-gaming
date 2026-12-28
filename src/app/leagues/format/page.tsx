import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Format, calendar & rules — The Koala League",
  description:
    "12 teams, Sunday matchdays, best-of-3 board series, cumulative-spread tiebreaks, playoffs and the Shield — and one trophy: The Krown. Full Season 1 format, calendar, and house rules.",
  alternates: { canonical: "/leagues/format" },
};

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

export default function LeagueFormatPage() {
  return (
    <main>
      <section className="mx-auto w-full max-w-6xl px-4 pt-12 sm:px-6">
        <span className="lg-burst inline-block -rotate-2 bg-[#005A37] px-4 py-2.5 text-xs font-bold tracking-widest text-white">
          THE FORMAT
        </span>
        <h1 className="lg-display mt-5 max-w-2xl text-5xl leading-[0.95] sm:text-6xl">
          Proper league rules, short version<span className="text-[#FF3980]">.</span>
        </h1>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pb-14 pt-10 sm:px-6" aria-label="How the league works">
        <div className="rounded-[26px] bg-[#FBF0D3] p-6 sm:p-10">
          <div className="grid gap-4 md:grid-cols-3">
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
          <p className="mt-5 max-w-3xl text-[15px] leading-relaxed text-[#111111]/70">
            Knockout ties are two-legged: aggregate boards won first, then cumulative spread across
            both legs. The Krown final is a single tie under lights — if boards finish 2–2, a
            fifth-board decider settles it, captains’ pick, coin toss for first move.
          </p>
        </div>
      </section>

      <section id="calendar" className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 pb-14 sm:px-6">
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

      <section id="rules" className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 pb-20 sm:px-6">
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
        <p className="mt-8 text-[15px] font-semibold">
          Ready?{" "}
          <a href="/leagues/register" className="underline decoration-[#F1D100] decoration-[3px] underline-offset-4">
            Bring your six →
          </a>
        </p>
      </section>
    </main>
  );
}
