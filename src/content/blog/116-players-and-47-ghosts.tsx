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
  slug: "116-players-and-47-ghosts",
  title: "116 players and 47 ghosts",
  deck: "We thought we had 46 players. Our own code was lying to us. The database had receipts.",
  excerpt:
    "Koala's first week live: 116 registered players, 47 guests, 558 finished games among our first leaderboard — and the day we discovered our own analytics had been undercounting us.",
  category: "Milestone",
  publishedAt: "2026-12-11",
  readingMinutes: 5,
  author: EMMANUEL,
  keywords: [
    "Koala Scrabble community",
    "100 players milestone",
    "build in public",
    "Scrabble club",
    "Santa Koalaus arena",
  ],
};

const WELCOME_POINTS: Record<string, number> = { W: 4, E: 1, L: 1, C: 3, O: 1, M: 3 };

/**
 * Mascot illustration with a foreground rack drawn to its own sampled
 * palette (#F8EAC5 tile cream, #FDC705 rack gold, #33363F ink), matching
 * the hero treatment on the previous post.
 */
function HeroComposite() {
  return (
    <div className="relative overflow-hidden rounded-[24px] border border-[#EDE8DE] bg-white">
      <img
        src="/illustrations/koala-mascot.jpg"
        alt="Koala mascot holding a tile rack"
        className="block w-full"
      />
      <div className="absolute inset-x-0 bottom-[3.5%] flex justify-center">
        <div
          role="img"
          aria-label="A rack spelling WELCOME"
          className="flex -rotate-2 items-center justify-center gap-[6px] rounded-[14px] border-[3px] border-[#33363F] bg-[linear-gradient(180deg,#FFD83D,#FDC705)] px-3 py-2.5 shadow-[0_14px_28px_rgba(35,37,50,0.24)]"
        >
          {"WELCOME".split("").map((char, index) => (
            <span
              key={`${char}-${index}`}
              aria-hidden="true"
              className="relative flex aspect-square w-[clamp(32px,7.5vw,56px)] items-center justify-center rounded-[9px] border-[3px] border-[#33363F] bg-[linear-gradient(180deg,#FCEFD2,#F8EAC5)] pb-[0.35em] text-[clamp(17px,4.5vw,30px)] leading-none font-extrabold text-[#33363F] shadow-[0_3px_0_rgba(51,54,63,0.28)]"
            >
              {char}
              <span className="absolute right-[9%] bottom-[7%] text-[clamp(8px,2vw,10px)] leading-none font-bold">
                {WELCOME_POINTS[char]}
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

const STATS = [
  { value: "116", label: "registered players" },
  { value: "47", label: "guests playing unnamed" },
  { value: "163", label: "accounts in week one" },
];

export default function Post() {
  return (
    <>
      <Lead>
        For the first week of Koala being live, we walked around telling each other a number:{" "}
        <Em>46</Em>.
      </Lead>

      <P>
        That was the size of our first ranked leaderboard. It was also, we assumed, roughly the
        size of our player base. Forty-six people. A club you could fit in a minibus. We&apos;d
        built the whole thing — the clocks, the arena, the bots, the badge wall — for what we
        privately imagined as a group chat with a Scrabble board attached.
      </P>

      <P>
        Then this afternoon, one of us opened the actual users table in the database dashboard and
        counted the rows like a normal person.
      </P>

      <P>
        <Em>163 accounts.</Em>
      </P>

      <P>
        Then we filtered out the guests — every <Em>guest_…</Em> handle, 47 of them — and arrived
        at the number in the title:
      </P>

      <P>
        <Em>116 registered players.</Em> In week one. Seventy more humans than our own analytics
        had been claiming.
      </P>

      <Figure caption="For the first 116. The rack, as ever, is on us.">
        <HeroComposite />
      </Figure>

      <P>
        The embarrassing part, which we are confessing in public because that&apos;s the deal here:
        our player queries cap at the 50 most recently active accounts. We built a product,
        launched it, and then measured it with a ruler that stops at 50. For a week we were
        underselling ourselves <Em>with our own code</Em>, which is a new and personal way for
        software to humble you. The database, meanwhile, was just sitting there the whole time,
        holding all 163 rows, saying nothing.
      </P>

      <Pull>We were underselling ourselves with our own code.</Pull>

      <H2>Who are these 116 people?</H2>

      <P>
        Largely, they are Scrabble players who found a small, free, slightly obsessive new club and
        decided to stay for a game. A loud contingent of Nigerian players arrived first and
        loudest — the lobby chat filled up with flags and greetings at hours that suggested nobody
        involved had a functioning sleep schedule. (Relatable. We checked the timestamps. We also
        have no functioning sleep schedule. This is a two-way mirror.)
      </P>

      <P>
        Among the 46 players on that first leaderboard, their game records alone contain{" "}
        <Em>558 finished games and 11,142 plays</Em>. In those plays — because we cannot help
        ourselves — <Em>26 successfully challenged phonies</Em>. Twenty-six documented crimes. Thirty-one
        challenges thrown at perfectly legal words. The full hall of fame, including CANOLAO, is in{" "}
        <a href="/blog/everyone-has-played-a-phony" className="font-semibold text-[#111111] underline underline-offset-4">
          our previous post
        </a>
        ; the short version is that this player base arrived smarter than our bot and funnier than
        our marketing.
      </P>

      <P>
        And running underneath all of it, non-stop since launch, is the arena: Santa Koalaus vs
        Dropbear, currently <Em>44–6 across 50 games</Em> at an 88% win rate. Santa remains a
        menace. Dropbear remains employed. The other 114 of us are somewhere in between, trying to
        beat them both.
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
            <div className="mt-2 text-[13px] font-semibold text-[#6f675a]">{stat.label}</div>
          </div>
        ))}
      </div>

      <H2>The 47 ghosts</H2>

      <P>
        We have feelings about the guests. Forty-seven accounts where someone showed up, got dealt
        tiles, played (or watched) without ever giving us a name. Some of them played actual games.
        Some of them are surely still out there, holding a rack they never told us about.
      </P>

      <P>
        Every platform has ghosts. Ours just feel more personal, because at this size you can
        almost see them: the guest who played six games in three days, the guest who watched the
        arena final, the guest whose entire identity is a hex string and a grudge against Santa
        Koalaus.
      </P>

      <P>
        So here&apos;s a small, sincere invitation, from a team of roughly one and a half people: if
        you are one of the 47, register. It takes a minute, it&apos;s free, and unlike our player
        counter, it will actually count you. We would like to lose to you under your real name.
      </P>

      <H2>What 116 actually means</H2>

      <P>
        It does not mean we&apos;re big. Big is a different zip code. What it means is that the bet
        underneath Koala survived first contact: build a calm room, stock it with honest bots and
        real clocks, keep it free, and Scrabble players will wander in from the internet and stay
        for games. Week one says the room works.
      </P>

      <P>
        The 116 of you are now permanently in the founding screenshot, whether you planned to be or
        not. Your handles are the first leaderboard. Your phonies are in the record books. Your
        2 a.m. losses to a bot named after Christmas are load-bearing history.
      </P>

      <P>
        We&apos;re going to keep building the board, the bots, and the club around you — and this
        time, we&apos;re measuring with the right ruler.
      </P>

      <Pull>116 players. 47 ghosts. One board. Thank you.</Pull>

      <Divider />

      <Note title="Methodology">
        Counted live on 11 December from the production users table: 163 accounts, 47 of them
        guests (<Em>guest_…</Em> handles), leaving 116 registered players. Game and phony numbers
        are from the 46 leaderboard players&apos; records, as counted in our previous post. The
        arena record (44–6) was current when this was written and is, if anything, getting worse
        for Dropbear.
      </Note>
    </>
  );
}
