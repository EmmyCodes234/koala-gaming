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

// DRAFT — register in posts.ts and publish at the 26 Dec 00:00 UTC podium lock.
// Re-verify every figure against the live leaderboard before publishing.
export const meta: BlogPostMeta = {
  slug: "mumin-joins-koala",
  title: "Meet Mumin.",
  deck: "Jimoh Abdulmumin took four series off Santa Koalaus — more than anyone else, by a distance. His prize was a permanent Koala bot in his name. He chose Mumin, and you can play him now.",
  excerpt:
    "Santa's Twelve Doors is over. Abdulmumin won it with four series taken from 12 doors opened; Tiles and cryptictranquilo complete the podium. First prize was a permanent Koala bot named after the winner. Meet Mumin.",
  category: "Santa's Twelve Doors",
  publishedAt: "2026-12-26",
  readingMinutes: 4,
  author: EMMANUEL,
  keywords: [
    "Mumin Koala bot",
    "Jimoh Abdulmumin",
    "Santa's Twelve Doors winner",
    "Koala bots",
    "meet Mumin",
  ],
};

export default function Post() {
  return (
    <>
      <Lead>
        The last door has closed. Santa Koalaus finishes the Twelve Doors at{" "}
        <Em>246&ndash;53</Em>, and the human who beat him most often now plays for Koala.
      </Lead>

      <Figure caption="Mumin — named by Jimoh Abdulmumin, winner of Santa's Twelve Doors. He plays at Santa-tier strength, permanently.">
        <img
          src="/illustrations/mumin-reveal.jpg"
          alt="Meet Mumin — Jimoh Abdulmumin, winner of Santa's Twelve Doors, now a permanent Koala bot"
          width={1600}
          height={900}
          className="block w-full rounded-[24px] border border-[#EDE8DE] bg-white"
        />
      </Figure>

      <P>
        <Tiles word="MUMIN" size={30} className="mx-1" /> Jimoh Abdulmumin (<Em>@Abdulmumin</Em>)
        opened all twelve doors and took <Em>four series</Em> off Santa &mdash; the African
        champion, and the only player to take more than one. Across 51 games he won 21, lost 30,
        and kept the point margin at &minus;947, which in this event counts as keeping Santa
        honest. Nobody else was close: Kingsley Marvel (<Em>@Tiles</Em>) took one series and
        finishes second, and cryptictranquilo &mdash; twelve doors opened, twelve wins, no series
        yet &mdash; takes third.[1]
      </P>

      <H2>The prize, honoured literally</H2>

      <P>
        First place in Santa&apos;s Twelve Doors was always going to become a permanent Koala bot
        named after the winner. We asked Jimoh what he wanted it called. He chose{" "}
        <Em>Mumin</Em>. So Mumin is on the bots page now, rated between Dropbear and Santa, playing
        the full table read &mdash; the same honest, sampled-rack endgame Santa plays, no peeking.
        He keeps the points, like Santa. He is, in every meaningful sense, the trophy that fights
        back.
      </P>

      <Pull>He took four doors off Santa. Now he guards the rest of them.</Pull>

      <H2>The final standings, briefly</H2>

      <P>
        Three hundred and two games were played across the twelve days: 246 to Santa, 53 to the
        humans, three drawn. Thirty-five players showed up; three took series off Santa at all.
        Tiles is second with one series taken and the second-best set of wins against Santa;
        cryptictranquilo is third on twelve wins from twelve doors opened, the hardest-working
        record in the event. Both receive their podium trophies &mdash; runner-up and third-place
        &mdash; with the lock at 00:00 UTC on 26 December.[1]
      </P>

      <H2>Play him</H2>

      <P>
        Mumin is live on the{" "}
        <Link href="/bots" className="font-semibold text-[#111111] underline underline-offset-4">
          bots page
        </Link>{" "}
        now, between Dropbear and Santa, which is exactly where he earned the right to sit. He
        will not be easier than Santa was. He was, after all, the one who kept beating him.
      </P>

      <Note title="Play Mumin" tone="gold">
        <p>
          Find Mumin on the{" "}
          <Link href="/bots" className="font-bold text-[#111111] underline underline-offset-4">
            bots page
          </Link>{" "}
          &mdash; 2500, Champion tier, permanently. Losses to him count double in bragging rights
          only.
        </p>
      </Note>

      <Divider />

      <Note title="Footnotes">
        <p>
          [1] Final figures at the 26 December 2026, 00:00 UTC lock, from the live leaderboard:
          302 finished Santa series games (246 Santa wins, 53 human wins, 3 draws). Abdulmumin:
          4 series taken, 12 doors opened, 21&ndash;30 against Santa in 51 games. Tiles: 1 series,
          7 wins. cryptictranquilo: 0 series, 12 wins, 12 doors opened. Re-verify against{" "}
          <Link href="/santa" className="font-semibold text-[#111111] underline underline-offset-4">
            koalas.lol/santa
          </Link>{" "}
          before publishing.
        </p>
        <p className="mt-2">
          [2] Santa Koalaus has read this post and declined to comment, beyond noting that Mumin
          was &ldquo;always going to win one eventually&rdquo; and four is not eventually.
        </p>
      </Note>
    </>
  );
}
