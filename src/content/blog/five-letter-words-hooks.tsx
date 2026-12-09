import Link from "next/link";
import { HookQuiz } from "@/components/blog/HookQuiz";
import { HookTable } from "@/components/blog/HookTable";
import { HookHistogram } from "@/components/blog/HookHistogram";
import { DownloadCard } from "@/components/blog/DownloadCard";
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
  slug: "five-letter-words-hooks",
  title: "41% of five-letter words are dead ends",
  deck: "We counted every five-letter word in CSW24 and every letter that can join it. The numbers say the skill most of us practise is the wrong one.",
  excerpt:
    "Every five-letter word in CSW24, tested against all 26 letters in front and behind. Only 25 words have ten or more hooks; 5,335 have none.",
  category: "Word data",
  publishedAt: "2026-12-09",
  readingMinutes: 8,
  author: EMMANUEL,
  keywords: [
    "Scrabble hooks",
    "CSW24 five letter words",
    "five letter words with hooks",
    "front hooks",
    "back hooks",
    "Scrabble word list",
  ],
};

const STATS = [
  { value: "13,018", label: "five-letter words" },
  { value: "5,335", label: "with zero hooks" },
  { value: "25", label: "with ten or more" },
];

export default function Post() {
  return (
    <>
      <Lead>
        Thirteen letters can go in front of <Tiles word="ASHED" size={26} className="mx-1" />.
        Most strong club players can name four before they stall.
      </Lead>

      <P>
        Four is a respectable answer. It is also less than a third of the truth — and the gap
        between what a good player can recall and what the dictionary actually allows is where a
        lot of games are quietly decided.
      </P>

      <div className="my-9 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {STATS.map((stat) => (
          <div
            key={stat.label}
            className="rounded-[20px] border border-[#EDE8DE] bg-[#FBFAF6] px-5 py-5"
          >
            <div
              className="text-[28px] leading-none tracking-[-0.03em] text-[#111111]"
              style={{ fontVariationSettings: '"wght" 780, "ROND" 96' }}
            >
              {stat.value}
            </div>
            <div className="mt-2 text-[13px] font-semibold text-[#7c7365]">{stat.label}</div>
          </div>
        ))}
      </div>

      <HookQuiz />

      <H2 id="method">What we counted</H2>

      <P>
        We pulled every five-letter word out of the CSW24 dictionary — the one Koala&apos;s engine
        plays from — and asked two questions of each. Which letters can sit in front of it? Which
        can sit behind?
      </P>

      <P>
        A letter that works in front is a <Em>front hook</Em>. A letter that works behind is a{" "}
        <Em>back hook</Em>. So for the word <Tiles word="ASTER" size={22} className="mx-1" />, a{" "}
        <Em>B</Em> in front gives you BASTER, and an <Em>N</Em> behind gives you ASTERN. Two hooks,
        two extra words, no extra tiles.
      </P>

      <P>
        The method is not clever: 26 letters, 52 checks per word, 13,018 words. What is new is
        doing it to the entire five-letter space at once and adding up the answer. Hook lists have
        been printed since the 1970s, but they are usually shown one word at a time — a column in a
        book, a line on a card. Nobody tends to look at the shape of the whole list.
      </P>

      <P>Here is the shape of the whole list.</P>

      <H2 id="the-41-percent">The 41%</H2>

      <P>
        <Em>5,335 of the 13,018 words have no hooks at all.</Em> That is 41% of the list sitting
        there with nothing attached to either end.
      </P>

      <P>
        The average is 0.99 hooks per word, which is a strange way of saying the typical
        five-letter word has exactly one, or none. 4,747 have exactly one; 1,761 have two. Then it
        falls off a cliff. 683 have three. 360 have four or five. 68 have six or seven. 39 have
        eight or nine. Twenty-five have ten or more.
      </P>

      <Figure caption="Every five-letter word in CSW24, grouped by how many hooks it has.">
        <HookHistogram />
      </Figure>

      <P>
        That distribution matters more than any single word on it. A hook is not a rare property of
        special words. It is a property of a small minority of words, and the rest of the list is a
        wall.
      </P>

      <H2 id="asymmetry">The asymmetry nobody trains</H2>

      <P>
        <Em>10,907 words — 84% — have no front hook at all.</Em> Back hooks are far more common:
        only 6,668 (51%) have none. So the back of a five-letter word is where you extend, and the
        front is where you almost never get to.
      </P>

      <P>
        Then there is the letter that does most of the work. <Em>S</Em> hooks 5,868 five-letter
        words at the back. It hooks 729 at the front. Eight to one.
      </P>

      <Pull>
        That asymmetry is why &quot;does it take an S?&quot; is a reflex and &quot;can I put a
        letter in front?&quot; is a calculation. One is a scan. The other is a search.
      </Pull>

      <P>
        It also explains a common tournament habit: players rehearse plurals until they are fast,
        then freeze the moment a front hook is the only play on the board. The list is not
        symmetric. The training usually is.
      </P>

      <H2 id="the-25">The twenty-five</H2>

      <P>
        Twenty-five words have ten or more hooks. <Tiles word="ASTER" size={26} className="mx-1" />{" "}
        is the outlier at fifteen: twelve in front (B C E F G L M P R T V W) and three behind (N S
        T). BASTER, CASTER, EASTER, FASTER, MASTER, and on down to ASTERN, ASTERS, ASTERT.
      </P>

      <P>
        ASHED and ASHES come next at thirteen each, and neither takes anything behind. They are the
        same tiles in a different order, which is a useful reminder that a hook set belongs to the
        letter pattern, not to the meaning.
      </P>

      <Figure caption="The eight five-letter CSW24 words with the most hooks. Gold letters are hooks.">
        <HookTable />
      </Figure>

      <H2 id="worth">What a hook is actually worth</H2>

      <P>
        A hook turns one tile into two words. Play <Em>S</Em> behind a word and you score the
        hooked word plus the word you extended, in one turn. It is the cheapest way to add points in
        the game — and the reason a five-letter word with hooks is worth more than a five-letter
        word without.
      </P>

      <P>
        But the positional value is bigger than the score. Every hook you leave behind also belongs
        to your opponent. A front hook is a landing spot; hand one over and the next player can use
        it for a play considerably larger than the one you just made.
      </P>

      <P>
        That is why strong players count hooks in both directions. Not &quot;what can I attach?&quot;
        but &quot;what am I leaving?&quot; The 41% is not a list of bad words. It is a map of where
        the board stops moving.
      </P>

      <Note title="The fine print">
        Hooks are optionality, not points. A hookless word can still be the best play on the board,
        and a word with fifteen hooks can be the worst. This post counts what the dictionary allows,
        not what a position rewards.
      </Note>

      <Divider />

      <H2 id="the-list">The list</H2>

      <P>
        We laid all 13,018 words out with their hooks: 106 pages, three columns, front hooks on one
        side and back hooks on the other. It is free, and it is dedicated to Femi Awowade —{" "}
        <Em>&quot;The Champ&quot;</Em> — one of the players who made this game worth building for.
      </P>

      <DownloadCard
        href="/downloads/koala-five-letter-words-csw24.pdf"
        title="Every five-letter word, with its hooks"
        detail="CSW24 · 106 pages · PDF · 0.5 MB"
      />

      <P>
        If this is useful, the NWL23 edition is next. After that we want to do six-letter words,
        where the hook counts stop behaving themselves entirely.
      </P>

      <div className="mt-12 flex flex-col gap-3 rounded-[26px] bg-[#111111] px-6 py-7 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div>
          <div
            className="text-[22px] leading-tight tracking-[-0.02em] text-white sm:text-[26px]"
            style={{ fontVariationSettings: '"wght" 750, "ROND" 90' }}
          >
            Test the thirteen on a real board.
          </div>
          <p className="mt-1.5 text-[14px] text-white/65">
            Free, no download, works on any phone.
          </p>
        </div>
        <Link
          href="/play"
          className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#FFD200] px-6 py-3 text-[14px] font-bold text-[#111111] transition hover:bg-[#FFDE4D] active:scale-[0.98]"
        >
          Play a game
        </Link>
      </div>

      <P>
        Written by Emmanuel Enyi, who built the dictionary walk behind this post and then spent an
        evening trying to name all thirteen from memory. He got nine.
      </P>
    </>
  );
}
