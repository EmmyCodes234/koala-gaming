import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Rules — The Koala League",
  description:
    "The Laws of the Koala League: squads, logos, matchdays, best-of-3 series, coin tosses, subs, rain checks, concessions, transfers, prizes, appeals, and fair play. When in doubt, this page wins.",
  alternates: { canonical: "/leagues/rules" },
};

type Law = { no: string; title: string; accent: string; points: string[] };

const LAWS: Law[] = [
  {
    no: "01",
    title: "Squads & registration",
    accent: "#005A37",
    points: [
      "Season 1 has 12 pre-formed teams. Koala does not draft squads for you.",
      "A squad is exactly six registered Koala accounts. The captain is one of the six and registers the team from their own login — one team per captain, one squad per player.",
      "Guest accounts cannot play league matches. Handles are validated at registration; if a handle can’t be found, the signup stops there.",
      "First 12 complete squads are in. Later signups join the waitlist in order; if a place opens before the draw, the director promotes the next team and messages its captain.",
      "Registration closes Sunday 10 January, 23:59 WAT. No partial squads, no late additions — the draw needs settled teams.",
      "A captain may withdraw their team before the draw, which frees the name, the places, and every squad member. After the draw, rosters only change in the transfer window.",
    ],
  },
  {
    no: "02",
    title: "Names, logos & identities",
    accent: "#732500",
    points: [
      "Team names are 2–40 characters, family-friendly, and must not impersonate real football clubs or other squads. The director may ask for a tweak before the draw.",
      "Logos are optional at signup and compulsory by Wednesday 13 January, 20:00 WAT: square, transparent background, readable at 32px, no real club badges, no offensive marks.",
      "The director approves logos within 48 hours. Pending, rejected, or missing logos default to the official tile crest — two initials as Scrabble tiles in your team colour.",
      "At the draw, every identity locks for the whole season: name, logo or crest, and assigned colour. Broken files are the only exception, fixed with director approval.",
      "Player photos are opt-in and approved before display (see Law 11). No photo ever delays a signup.",
    ],
  },
  {
    no: "03",
    title: "The tie is best-of-3 — all three games count",
    accent: "#FF3980",
    points: [
      "A tie is four boards. Every board pairing plays a best-of-3 series, and all three games are mandatory — no skipped dead rubbers.",
      "Board won goes to the first player to 2 game wins. A mandatory third game after a 2–0 sweep cannot flip the board, but its spread and rating consequences are real.",
      "First move: home player in Game 1, away player in Game 2, Game 3 by system coin toss conducted before Game 1 and logged in the match feed.",
      "A drawn individual game counts for neither player and is replayed in place of a counted game. If three counted games still leave the series level, a fourth decider is played.",
      "All four boards of a tie kick off together in the tie’s published slot. Board pairings never change mid-series except by Laws 6 (subs).",
    ],
  },
  {
    no: "04",
    title: "Clocks, dictionary & challenges",
    accent: "#006470",
    points: [
      "CSW24 dictionary. 10 minutes per side plus 60-second overtime. Five-point challenge rule — the Christmas Tourney settings, kept on purpose.",
      "Time-out loses the game under the normal Koala engine rules; the table and cumulative spread take the result as settled.",
      "League games are rated. Every game — dead rubbers included — affects ratings as a normal rated game does.",
    ],
  },
  {
    no: "05",
    title: "Open book — and its one boundary",
    accent: "#005A37",
    points: [
      "The league is open book all season: dictionary and analyzer tools on your own screen are allowed, declared by the format itself.",
      "Spectators also get a broadcast analyzer in Board Watch (on tap). That is for fans’ eyes only.",
      "The boundary: spectators must not relay live engine lines, best moves, or rack advice to a player during play. Your tools are for you — nobody else’s screen is your coach.",
      "Suspected live relay can be slowed or muted by the director in that tie’s lounge, and repeats are a conduct matter under Law 12.",
    ],
  },
  {
    no: "06",
    title: "Lineups & substitutions",
    accent: "#FF7D00",
    points: [
      "Thursday choreography: away captain submits starting four, bench two, and board order by 19:00 WAT (blind). Home captain counters by 20:00 knowing the away order. The director publishes the Matchday Centre by 21:00.",
      "Home advantage is real but bounded: counter-picking the order, and moving first in Games 1 and 3 of every board (subject to the Game 3 coin toss).",
      "Between games only: a captain may activate a bench player for a board series. Max one sub per board, both bench players max per tie, swapped-out players do not return that tie.",
      "Substitutions are captain-activated in the match room and logged in the feed. No director approval is needed mid-match — transparency does the policing.",
      "Emergency exception: if light or connection kills a player mid-game, the director may allow a bench swap before the next game, or concede remaining games under Law 7.",
    ],
  },
  {
    no: "07",
    title: "Rain checks, concessions & walkovers",
    accent: "#732500",
    points: [
      "Each team gets one rain check per phase (league phase, then knockouts). A rain check moves the whole tie to the Wednesday 19:00 catch-up slot the same week, announced in the Matchday Centre.",
      "Rain checks are requested from the director before the tie’s kickoff slot. Using one is never held against a team in the table.",
      "An unplayed board conceded before it starts is lost 0–2 in games, −100 cumulative spread. Abandoning mid-series concedes every remaining game 50–0.",
      "Light and data are part of Nigerian Scrabble life: squads of six exist so one bad evening doesn’t kill a tie. Use your bench before you use excuses.",
      "Repeated walkovers by the same player may lead the director to eject that player from the squad’s remaining fixtures; the team plays on with eligible squad members.",
    ],
  },
  {
    no: "08",
    title: "Scoring & tiebreaks",
    accent: "#006470",
    points: [
      "Tie win on boards won: 3 points. 2–2: 1 point each. Loss: 0. There are no bonus points.",
      "Cumulative spread sums every game played all season — sweeps, deciders, and mandatory third games alike. It is the league’s goal difference.",
      "Table order: points → cumulative spread → boards won → ties won → head-to-head (points, then boards won, within the tied group) → system coin toss for seeding only.",
      "Two-legged knockouts aggregate boards first, then cumulative spread across both legs. Still level: a fifth-board decider — captains pick any squad member, coin toss for first move.",
      "Playoff ties are seeded 5v12, 6v11, 7v10, 8v9 — winners join the top 4 seeds in the Quarter-finals, reseeded by league position: 1st faces the lowest-ranked winner, 4th the highest.",
    ],
  },
  {
    no: "09",
    title: "Transfers & roster locks",
    accent: "#FF3980",
    points: [
      "One transfer window: after Matchday 4, closing Wednesday 17 February at 20:00 WAT, before Matchday 5 lineups.",
      "Moves need both captains’ agreement (or a release plus a signing) with director approval. Squads stay at six — swaps are one-for-one unless the director approves otherwise.",
      "A transferred player is immediately eligible for their new team from Matchday 5. A player who has played for one team cannot play for another in the same window.",
      "After the window, rosters are locked. Injuries and travel are handled by bench rotation and rain checks, not fresh signings.",
    ],
  },
  {
    no: "10",
    title: "Money, honestly handled",
    accent: "#F1D100",
    points: [
      "Entry is free. The prize pool is Koala-funded from a ₦100,000 base; a sponsor joining before Matchday 1 can only increase it.",
      "The final pool figure is published and locked at the draw (15 January). It never changes downward, and the split never changes at all.",
      "Split by stage reached: Champion 30% · Runner-up 18% · Semi-final losers 10% each · Quarter-final losers 5% each · Shield teams 3% each.",
      "Tied money places are split by the engine to the naira. Koala pays each winning captain after Final Day; captains are responsible for sharing with their squads.",
      "There is no entry-fee pot to protect and no stake to lose — you can only lose the match, never cash.",
    ],
  },
  {
    no: "11",
    title: "Photos & profiles",
    accent: "#006470",
    points: [
      "Player photos on league pages are opt-in and director-approved before display. No approval, no photo — the DiceBear avatar shows instead.",
      "Photos are public on leagues.koalas.lol for the season. A player may withdraw their photo at any time; the avatar returns instantly, no announcement made.",
      "Photos cannot change on matchday. New approvals take effect from the next matchday.",
    ],
  },
  {
    no: "12",
    title: "Directors, appeals & fair play",
    accent: "#08251A",
    points: [
      "Baner is welcome; abuse is not. Directors may mute or remove lounge chat that crosses into harassment, and repeated conduct issues can lead to a player’s removal from the league.",
      "Any manual result adjustment by a director — especially on their own table — requires a written reason, logged in the audit feed. No exceptions, no quiet fixes.",
      "Appeals run for 24 hours from published results. Anyone conflicted on a tie (their team, their board, their player) recuses; the remaining directors decide, and the decision is final.",
      "The director may delay a slot or broadcast a postponement banner for genuine emergencies (network, power, platform). If the Centre says delayed, it’s delayed — captains don’t freelance new times.",
      "When in doubt, this page wins over chat arguments, screenshots, and folklore. If the Laws don’t cover it, the directors rule on the day and it becomes precedent for the next matchday.",
    ],
  },
];

export default function LeagueRulesPage() {
  return (
    <main>
      <section className="mx-auto w-full max-w-6xl px-4 pb-6 pt-12 sm:px-6 lg:pt-16">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div className="max-w-xl">
            <span className="lg-burst inline-block -rotate-3 bg-[#FF3980] px-5 py-3 text-xs font-bold tracking-widest text-white">
              THE LAW BOOK
            </span>
            <h1 className="lg-display mt-6 text-6xl leading-[0.95] sm:text-7xl">
              Rules<span className="text-[#FF3980]">.</span>
            </h1>
            <p className="mt-5 text-lg font-semibold leading-relaxed">
              Everything every captain, player, and fan needs to know — in twelve Laws.
            </p>
            <p className="mt-3 text-[16px] leading-relaxed text-[#111111]/70">
              Written down before Matchday 1, so nothing gets negotiated at 20:40 on a Sunday
              with a decider on Board 3. Banter is encouraged. Ambiguity is not.
            </p>
          </div>
          <img
            src="/illustrations/league-rules-art.jpg"
            alt="The referee koala holding the league rulebook, surrounded by rule stickers"
            className="lg-card w-full bg-white object-cover"
            style={{ borderRadius: 26 }}
          />
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 pb-20 pt-6 sm:px-6" aria-label="The Laws of the League">
        <div className="space-y-4">
          {LAWS.map((law) => (
            <article key={law.no} className="lg-card bg-white p-6 sm:p-8">
              <div className="flex flex-wrap items-baseline gap-4">
                <span className="lg-display text-5xl leading-none" style={{ color: law.accent }}>
                  {law.no}
                </span>
                <h2 className="lg-display text-3xl leading-tight">{law.title}</h2>
              </div>
              <ul className="mt-4 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-[#111111]/75">
                {law.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <p className="mt-8 text-[15px] font-semibold text-[#111111]/70">
          Something missing? That’s what the 24-hour appeal window is for.{" "}
          <a href="/leagues/register" className="text-[#111111] underline decoration-[#F1D100] decoration-[3px] underline-offset-4">
            Register your squad →
          </a>
        </p>
      </section>
    </main>
  );
}
