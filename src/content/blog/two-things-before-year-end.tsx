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
} from "@/components/blog/Prose";
import { EMMANUEL, type BlogPostMeta } from "./types";

export const meta: BlogPostMeta = {
  slug: "two-things-before-year-end",
  title: "Two things before the year ended",
  deck: "We gave ourselves one target before the end of the year: get Vegas scoring and Clubs onto Koala. Both are live.",
  excerpt:
    "Vegas scoring and Clubs were our year-end target. Vegas is now a toggle on normal games and tournaments, with scorecards and Biggies tracked properly. Clubs are real rooms for real Scrabble groups, with house rules, directors, announcements, and club nights.",
  category: "Product",
  publishedAt: "2026-12-30",
  ogImage: "/og/year-end-vegas-and-clubs.jpg",
  readingMinutes: 4,
  author: EMMANUEL,
  keywords: [
    "Koala Clubs",
    "Vegas scoring Scrabble",
    "Koala update",
    "Scrabble club room",
    "Biggies scorecard",
    "Koala tournament clubs",
  ],
};

export default function Post() {
  return (
    <>
      <Lead>
        Before the year ended, we wanted two things on Koala: <Em>Vegas scoring</Em> and{" "}
        <Em>Clubs</Em>. Not mockups. Not &ldquo;coming soon&rdquo;. Actually live, on the same
        table people already play on.
      </Lead>

      <Figure caption="Vegas scoring and Clubs — the year-end target, shipped.">
        <img
          src="/illustrations/year-end-vegas-and-clubs.jpg"
          alt="Koala year-end update: Vegas scoring and Clubs shipped"
          width={1600}
          height={900}
          className="block w-full rounded-[24px] border border-[#EDE8DE] bg-white"
        />
      </Figure>

      <P>
        This is the kind of update we like: not a pile of tiny tweaks pretending to be a launch,
        but two real things we said we would finish before the year ran out. They are both in now.
      </P>

      <H2>Vegas scoring, where you already play</H2>

      <P>
        Vegas is not a separate mode with a different entrance and a different personality. It is a
        toggle. When you create a normal friend game or a tournament, you can turn Vegas scoring
        on. That is it.
      </P>

      <P>
        Once it is on, Koala tracks the side record properly. Every player gets a scorecard with
        round-by-round rows, the score, the spread, Biggies, and a running net. Tournaments get a
        Biggies leaderboard too, and directors can export scorecards. Tournament standings still
        follow game score &mdash; Biggies stay a side record, exactly where they belong.
      </P>

      <P>
        We also fixed the part that matters most: when Vegas scoring is on, spectators cannot see
        racks during or after play. The game stays a game.
      </P>

      <H2>Clubs, for the people who keep showing up</H2>

      <P>
        A Scrabble club is more than a link to a game. It needs a room. So Clubs on Koala now have
        one: a name, a crest, a motto, house rules, directors, members, announcements, and chat.
      </P>

      <P>
        Clubs can be public or private. Private clubs stay private on the server, not just in the
        UI. Directors can approve members, post and edit announcements, manage roles, upload a real
        club crest, and set the table rules the club usually plays with.
      </P>

      <P>
        And because a club should be able to actually play, club directors can start a club night
        straight from the club room. That opens the normal tournament setup, prefilled with the
        club&apos;s defaults, and the event comes back as a club event &mdash; hosted by the club,
        not floating around with no home.
      </P>

      <Pull>We wanted clubs to feel like somewhere people belong, not just another settings page.</Pull>

      <H2>The small fixes that mattered too</H2>

      <P>
        A good week of shipping also means closing the annoying gaps. Premove now behaves properly
        when an opponent takes the square you queued on: the tiles go back to your rack instead of
        hanging in limbo. Tournament caps are optional now too, so a club night does not have to
        pretend it is exactly 16 people before it even starts.
      </P>

      <P>
        We also added a small <Em>Beta Tester</Em> badge for the people who have been helping us
        find the rough edges early. If you have one, you earned it.
      </P>

      <H2>What this sets up</H2>

      <P>
        Vegas gives serious games a proper record. Clubs give communities a proper home. Together,
        they make Koala feel less like a place where games happen and more like a place where
        Scrabble people can actually settle in.
      </P>

      <P>
        That was the target before the year ended. We hit it.
      </P>

      <Note title="Try it" tone="gold">
        <p>
          Start a game and turn on <Em>Vegas scoring</Em>, or create a club from{" "}
          <Link href="/clubs" className="font-bold text-[#111111] underline underline-offset-4">
            Clubs
          </Link>
          . If you run a club night, the setup now starts from your club room.
        </p>
      </Note>

      <Divider />

      <Note title="Footnotes">
        <p>
          [1] “Vegas scoring” on Koala records the agreed side game around a normal Scrabble
          game. Koala does not hold, move, or guarantee stake money.
        </p>
      </Note>
    </>
  );
}
