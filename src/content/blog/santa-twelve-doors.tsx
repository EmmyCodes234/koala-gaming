import Link from "next/link";
import {
  Divider,
  Em,
  Figure,
  H2,
  Lead,
  Note,
  P,
  Pull,
  Tiles,
} from "@/components/blog/Prose";
import { EMMANUEL, type BlogPostMeta } from "./types";

export const meta: BlogPostMeta = {
  slug: "santa-twelve-doors",
  title: "Santa is 205\u201337. He is not cheating.",
  deck: "Santa's Twelve Doors ends tomorrow: twelve days, one series a day, and a scoreline that says more about Santa than about any peeking. Here's the score, the humans fighting back, and the final podium.",
  excerpt:
    "Santa Koalaus leads 205\u201337 across 243 finished games, checked on 24 December. How a door works, why he keeps winning, who has actually taken series off him, and how the podium is decided when the last door closes.",
  category: "Santa's Twelve Doors",
  publishedAt: "2026-12-24",
  readingMinutes: 5,
  author: EMMANUEL,
  keywords: [
    "Santa's Twelve Doors",
    "Santa Koalaus",
    "Koala Scrabble Christmas event",
    "play Santa Koalaus",
    "Koala bots",
    "CSW24 series",
  ],
};

export default function Post() {
  return (
    <>
      <Lead>
        Eleven days in, Santa is winning <Em>205&ndash;37</Em> (with one draw, across 243 finished
        games). He is very good. He is not cheating.
      </Lead>

      <P>
        Santa&apos;s Twelve Doors is our Christmas event, running from 14 to 25 December. Each day
        opens one door: one series against <Tiles word="SANTA" size={30} className="mx-1" />.
        Play that day&apos;s series and you have opened the door. Win the series and you have taken
        it from Santa. There are twelve doors, and tomorrow the last one opens.
      </P>

      <Figure caption="Santa Koalaus, boss of the Twelve Doors. The score above was checked on 24 December 2026 — it will have moved by the time you read this, slightly, in his favour.">
        <img
          src="/illustrations/santa-twelve-doors.jpg"
          alt="Santa's Twelve Doors — Santa Koalaus in a Santa hat, with the score Santa 205, humans 37, checked eleven days into the event"
          width={1600}
          height={900}
          className="block w-full rounded-[24px] border border-[#EDE8DE] bg-white"
        />
      </Figure>

      <H2>How a door works</H2>

      <P>
        One series a day, per player. First to three wins takes the series; if nobody gets there,
        it stops at five games. Five minutes a side, CSW24, the five-point challenge rule, and
        completely unrated &mdash; so losing to Santa costs you nothing but pride, which frankly
        most of us were going to lose anyway.
      </P>

      <P>
        Thirty-five players have shown up so far. Most of them have the same story: a respectable
        first game, a second game that goes sideways, and a third game they would rather forget in
        writing. We know, because we watched. We built the event and we still mostly watched.
      </P>

      <H2>So is he cheating?</H2>

      <P>
        No. Same board, same dictionary, same clock, same bag &mdash; and he does not see your rack.
        What he does do is search. He weighs his candidate plays properly, he keeps track of what
        is still unseen in the endgame, and he very rarely hands you a free challenge. That is most
        of Scrabble at this level, just done by someone who never gets tired, never gets hungry,
        and never tilts after losing a 40-point word to a phony he talked himself into.
      </P>

      <P>
        Every one of these games is recorded and reviewable, which is the part we are proudest of
        and the part that keeps us honest. If a move looks impossible, open the game at{" "}
        <Link href="/santa" className="font-semibold text-[#111111] underline underline-offset-4">
          koalas.lol/santa
        </Link>{" "}
        and check the board. You will find a good player, not a magic trick.
      </P>

      <Pull>Same board. Same clock. He just searches better.</Pull>

      <H2>The humans fighting back</H2>

      <P>
        Thirty-seven human wins is not nothing, and three series have actually been taken from
        Santa in total. Jimoh Abdulmumin (<Em>@Abdulmumin</Em>) has taken two &mdash; he is the
        African champion, which makes Santa&apos;s overall lead slightly less embarrassing and
        Abdulmumin&apos;s series slightly more expected.[1] Kingsley Marvel (<Em>@Tiles</Em>) has
        taken one. Everyone else is still hunting for their first: cryptictranquilo has won 10 of
        39 games without yet taking a series, which is either grinding or optimism, and honestly
        both are how you get good at this game.
      </P>

      <P>
        My favourite line in the whole event belongs to Kjamiu: five games played, one win, and a
        point margin of <Em>+9</Em> &mdash; the only positive margin near the top of the board.
        In a 205&ndash;37 event, going five games and coming out nine points ahead is basically a
        heist.
      </P>

      <H2>The podium</H2>

      <P>
        When the last door closes on Christmas Day, the top three eligible players make the podium.
        Ranking follows the leaderboard order: series taken first, then total wins, then win&ndash;loss
        difference, then point margin. To qualify you need to open at least three doors or play at
        least ten games, so one lucky afternoon cannot walk off with a trophy that took everybody
        else eleven days. The podium locks at <Em>00:00 UTC on 26 December</Em>.[2]
      </P>

      <P>
        First place becomes a permanent Koala bot, named after the winner &mdash; you will be able
        to lose to yourself, properly, forever. Second and third get Santa&apos;s Twelve Doors
        trophies. As of this morning&apos;s check the podium order is Abdulmumin, Tiles, and
        cryptictranquilo, all three on ten doors opened. One door left. It can still move, and the
        live order is always at{" "}
        <Link href="/santa" className="font-semibold text-[#111111] underline underline-offset-4">
          koalas.lol/santa
        </Link>
        .
      </P>

      <H2>Should you play the last door?</H2>

      <P>
        Yes. It is unrated, it takes about as long as a coffee, and opening all twelve doors earns
        you the Twelve Days badge whether Santa beats you or not. Worst case, he gets one more line
        in next year&apos;s post. Best case, you take the last door off him on Christmas Day, and
        we will write about that with genuine respect and a small amount of outrage on his behalf.
      </P>

      <Note title="Play Santa" tone="gold">
        <p>
          Door twelve opens on 25 December (UTC). One series, first to three, five minutes a side,
          unrated. Take it at{" "}
          <Link href="/santa" className="font-bold text-[#111111] underline underline-offset-4">
            koalas.lol/santa
          </Link>
          .
        </p>
      </Note>

      <Divider />

      <Note title="Footnotes">
        <p>
          [1] The African champion detail came from our own patron-drive post, where we had just
          watched Abdulmumin take the first door of the event. Some facts age well.
        </p>
        <p className="mt-2">
          [2] All figures in this post &mdash; 205&ndash;37, 243 games, series and door counts, the
          podium order &mdash; were checked against the live leaderboard on 24 December 2026. The
          final door on 25 December will change the totals; the podium in the record book is the
          one locked at 00:00 UTC on 26 December.
        </p>
        <p className="mt-2">
          [3] No racks were peeked at in the making of this event. We checked. He&apos;s just like
          that.
        </p>
      </Note>
    </>
  );
}
