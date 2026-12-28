import type { Metadata } from "next";
import { LeagueCalendar } from "@/components/leagues/LeagueCalendar";

export const metadata: Metadata = {
  title: "Calendar — The Koala League",
  description:
    "Every date that matters in Koala League Season 1: registration, the draw, Sunday matchdays, playoffs, and Final Day on 2 May 2027. Tap any date for the detail.",
  alternates: { canonical: "/leagues/calendar" },
};

export default function LeagueCalendarPage() {
  return (
    <main>
      <section className="mx-auto w-full max-w-6xl px-4 pb-8 pt-12 sm:px-6 lg:pt-16">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div className="max-w-xl">
            <span className="lg-burst inline-block -rotate-3 bg-[#006470] px-5 py-3 text-xs font-bold tracking-widest text-white">
              SEASON CALENDAR
            </span>
            <h1 className="lg-display mt-6 text-6xl leading-[0.95] sm:text-7xl">
              Every Sunday<span className="text-[#FF3980]">.</span>
              <br />
              One road<span className="text-[#FF3980]">.</span>
            </h1>
            <p className="mt-5 text-lg font-semibold leading-relaxed">
              From the January draw to Final Day on 2 May — tap any date in the calendar below.
            </p>
            <p className="mt-3 text-[16px] leading-relaxed text-[#111111]/70">
              Matchdays are always Sundays, kickoffs at 14:00, 16:00, and 18:00 (the marquee slot).
              Lineups lock Thursdays, the Matchday Centre publishes Thursday night, and the table
              settles every Monday morning.
            </p>
          </div>
          <img
            src="/illustrations/league-calendar-art.jpg"
            alt="The koala holding a giant calendar page circled with a gold star, surrounded by date ticket stubs"
            className="lg-card w-full bg-white object-cover"
            style={{ borderRadius: 26 }}
          />
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6" aria-label="Season calendar 2027">
        <LeagueCalendar />
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6" aria-label="Calendar notes">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            ["Valentine’s slot", "Matchday 4 lands on Sunday 14 February. Captains: take the late kickoff and survive. The late slot exists for a reason.", "#FF3980"],
            ["Easter, respected", "No games on Easter Sunday (28 March). Playoff legs sit either side of it — a built-in breather, not a scheduling accident.", "#005A37"],
            ["Final Day · 2 May", "Shield final in the afternoon, The Krown final at 18:00. Awards for Best Crest, Best Team Name, and Best Captain’s Quote in between.", "#F1D100"],
          ].map(([titleText, body, accent]) => (
            <article key={titleText} className="lg-card bg-white p-5">
              <span className="inline-block h-3 w-3 rounded-full" style={{ background: accent }} aria-hidden="true" />
              <h3 className="lg-display mt-3 text-2xl">{titleText}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-[#111111]/75">{body}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
