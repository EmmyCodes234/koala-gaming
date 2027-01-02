import Link from "next/link";
import {
  Divider,
  Em,
  H2,
  Lead,
  Note,
  P,
  Pull,
  Tiles,
} from "@/components/blog/Prose";
import { EMMANUEL, type BlogPostMeta } from "./types";

// Ten-game audit figures computed from the stored game records for the two
// 1 January 2027 Vegas series against MJ07 (game ids in the footnotes).
// Settlement figures from Koala's own Biggie derivation (src/lib/vegasBiggies.ts).
export const meta: BlogPostMeta = {
  slug: "the-tiles-are-not-rigged",
  title: "The tiles are not rigged.",
  deck: "I built Koala, then beat MJ07 in two Vegas best-of-sevens on 1 January. He suggested the bag favours its maker. So I audited all ten games tile by tile and simulated 200,000 deals. The receipts are below.",
  excerpt:
    "After losing two Vegas best-of-seven series to the Koala founder, MJ07 suggested the tiles might favour the man who built the site. This post publishes the drawing code path, a 200,000-deal simulation, and a tile-by-tile audit of all ten games.",
  category: "Fair play",
  publishedAt: "2027-01-02",
  readingMinutes: 8,
  author: EMMANUEL,
  keywords: [
    "Koala tile drawing algorithm",
    "fair play",
    "Vegas scoring",
    "MJ07",
    "Woogles comparison",
    "Scrabble shuffle fairness",
    "rigged tiles",
  ],
};

export default function Post() {
  return (
    <>
      <Lead>
        On 1 January I played two Vegas best-of-seven series against MJ07 and won both,{" "}
        <Em>4-2</Em> and <Em>4-0</Em>, at &Nzg;1,000 per game plus &Nzg;500 for
        every Biggie. Afterwards he suggested, politely but unmistakably, that the tiles might
        favour me because I am the one who built Koala, and said he would rather we played on
        Woogles. This is my answer: not &ldquo;trust me&rdquo;, but the code, a simulation,
        and an audit of those exact ten games, tile by tile.
      </Lead>

      <H2>The series, briefly</H2>

      <P>
        I won eight of the ten games and outscored him 3,937 points to 3,050, an average of
        394 to 305. My two losses were close: 399-421 in the first game of the first
        series and 365-392 in game three. Koala&apos;s own scorecard settles the day at
        &Nzg;14,000 to me: &Nzg;6,000 on games (a combined difference of six games at
        &Nzg;1,000) and &Nzg;8,000 on Biggies (a difference of eight Biggies in each series at
        &Nzg;500).[3]
      </P>

      <P>
        One structural fact matters before any tile talk. Under the rematch rules these series
        used, the starter alternates every game. Across the ten games I moved first five times
        and he moved first five times. The player who moved first won only three of the ten
        games. Whatever else the audit shows, nobody was handed the opening move all afternoon.
      </P>

      <H2>How Koala draws tiles</H2>

      <P>
        Koala uses the official 100-tile English distribution (twelve E&apos;s, nine A&apos;s
        and nine I&apos;s, two blanks, one Q, one Z, and so on) in a single server-side bag per
        game. Tiles are drawn without replacement, so by construction no letter can ever appear
        more times than the distribution allows. The bag is shuffled with a full Fisher-Yates
        shuffle in which every swap index comes from <Em>crypto.randomInt</Em>, the operating
        system backed cryptographic random generator Node exposes. Seat zero is dealt the first
        seven tiles of the shuffled bag, seat one the next seven, and every refill takes the
        next tiles in shuffled order. You can read all of this in the public repository, in{" "}
        <Link
          href="https://github.com/EmmyCodes234/koala-gaming/blob/main/src/server/gameStore.ts"
          className="font-semibold text-[#111111] underline underline-offset-4"
        >
          gameStore.ts
        </Link>
        .
      </P>

      <Pull>The draw function is never told who is who. It is told a number.</Pull>

      <P>
        That last point is the whole design. The dealing and drawing code takes a count of
        tiles, never a player, a handle, or an account. There is no branch anywhere in the
        deal, draw, or refill path that knows whose rack is being filled, let alone that one of
        the accounts belongs to me. Exchanges follow the rules physically: replacement tiles
        are drawn first, then the exchanged tiles go back and the remaining bag is reshuffled
        with the same cryptographic shuffle, so exchanged tiles cannot bounce straight back and
        the remaining order stays uniform. On an upheld challenge the played tiles return to
        the rack and the tiles drawn after that play go back into the bag. One honest nit: those
        drawn tiles are appended to the back of the bag rather than restored to their exact
        original positions. Tile counts are conserved either way, but I would rather restore
        them exactly, and I will.
      </P>

      <P>
        First move has its own history, so let me be precise. Until today, the creator of a
        first seek or friend game moved first, while rematches alternated the starter (which
        is why the series above split starts five and five). Tournaments balance firsts across
        rounds, counting who has started fewest times so far, and Vegas bouts randomise the
        first starter and then alternate. Starting today, 2 January, first games in seeks and
        friend invites coin-flip who moves first. Single-game seeks no longer hand the starter
        to whoever posted the seek.
      </P>

      <H2>The audit: ten games, every tile</H2>

      <P>
        I reconstructed both racks on every turn of all ten games from the stored records:
        each move snapshot carries the mover&apos;s rack before playing, and each play records
        the letters drawn afterwards. Two caveats, stated up front. Replacement tiles for
        exchanges are not recorded letter by letter (MJ07 exchanged four times in these games,
        I exchanged none), so the per-drawn-tile averages below cover play draws only. And ten
        games is a small sample, which is precisely why this audit sits next to a simulation
        instead of replacing one.[2]
      </P>

      <div className="my-6 overflow-x-auto">
        <table className="w-full text-left text-[15px] leading-relaxed">
          <thead>
            <tr>
              <th className="border-b-2 border-[#E3DCCB] py-2 pr-3 font-bold">Game</th>
              <th className="border-b-2 border-[#E3DCCB] py-2 pr-3 font-bold">Started</th>
              <th className="border-b-2 border-[#E3DCCB] py-2 pr-3 font-bold">
                Opening rack points (me / MJ07)
              </th>
              <th className="border-b-2 border-[#E3DCCB] py-2 pr-3 font-bold">Score (me / MJ07)</th>
              <th className="border-b-2 border-[#E3DCCB] py-2 pr-3 font-bold">
                Biggies (me / MJ07)
              </th>
            </tr>
          </thead>
          <tbody>
            <tr><td className="border-b border-[#EDE8DE] py-2 pr-3">Series 1, game 1</td><td className="border-b border-[#EDE8DE] py-2 pr-3">Me</td><td className="border-b border-[#EDE8DE] py-2 pr-3">9 / 8</td><td className="border-b border-[#EDE8DE] py-2 pr-3">399 / 421</td><td className="border-b border-[#EDE8DE] py-2 pr-3">5 / 4</td></tr>
            <tr><td className="border-b border-[#EDE8DE] py-2 pr-3">Series 1, game 2</td><td className="border-b border-[#EDE8DE] py-2 pr-3">MJ07</td><td className="border-b border-[#EDE8DE] py-2 pr-3">8 / 18</td><td className="border-b border-[#EDE8DE] py-2 pr-3">468 / 310</td><td className="border-b border-[#EDE8DE] py-2 pr-3">6 / 3</td></tr>
            <tr><td className="border-b border-[#EDE8DE] py-2 pr-3">Series 1, game 3</td><td className="border-b border-[#EDE8DE] py-2 pr-3">Me</td><td className="border-b border-[#EDE8DE] py-2 pr-3">14 / 10</td><td className="border-b border-[#EDE8DE] py-2 pr-3">365 / 392</td><td className="border-b border-[#EDE8DE] py-2 pr-3">6 / 3</td></tr>
            <tr><td className="border-b border-[#EDE8DE] py-2 pr-3">Series 1, game 4</td><td className="border-b border-[#EDE8DE] py-2 pr-3">MJ07</td><td className="border-b border-[#EDE8DE] py-2 pr-3">16 / 11</td><td className="border-b border-[#EDE8DE] py-2 pr-3">374 / 361</td><td className="border-b border-[#EDE8DE] py-2 pr-3">5 / 4</td></tr>
            <tr><td className="border-b border-[#EDE8DE] py-2 pr-3">Series 1, game 5</td><td className="border-b border-[#EDE8DE] py-2 pr-3">Me</td><td className="border-b border-[#EDE8DE] py-2 pr-3">10 / 8</td><td className="border-b border-[#EDE8DE] py-2 pr-3">407 / 335</td><td className="border-b border-[#EDE8DE] py-2 pr-3">3 / 6</td></tr>
            <tr><td className="border-b border-[#EDE8DE] py-2 pr-3">Series 1, game 6</td><td className="border-b border-[#EDE8DE] py-2 pr-3">MJ07</td><td className="border-b border-[#EDE8DE] py-2 pr-3">9 / 15</td><td className="border-b border-[#EDE8DE] py-2 pr-3">317 / 192</td><td className="border-b border-[#EDE8DE] py-2 pr-3">6 / 3</td></tr>
            <tr><td className="border-b border-[#EDE8DE] py-2 pr-3">Series 2, game 1</td><td className="border-b border-[#EDE8DE] py-2 pr-3">Me</td><td className="border-b border-[#EDE8DE] py-2 pr-3">17 / 13</td><td className="border-b border-[#EDE8DE] py-2 pr-3">346 / 255</td><td className="border-b border-[#EDE8DE] py-2 pr-3">6 / 3</td></tr>
            <tr><td className="border-b border-[#EDE8DE] py-2 pr-3">Series 2, game 2</td><td className="border-b border-[#EDE8DE] py-2 pr-3">MJ07</td><td className="border-b border-[#EDE8DE] py-2 pr-3">21 / 9</td><td className="border-b border-[#EDE8DE] py-2 pr-3">463 / 173</td><td className="border-b border-[#EDE8DE] py-2 pr-3">7 / 2</td></tr>
            <tr><td className="border-b border-[#EDE8DE] py-2 pr-3">Series 2, game 3</td><td className="border-b border-[#EDE8DE] py-2 pr-3">Me</td><td className="border-b border-[#EDE8DE] py-2 pr-3">18 / 14</td><td className="border-b border-[#EDE8DE] py-2 pr-3">403 / 355</td><td className="border-b border-[#EDE8DE] py-2 pr-3">4 / 5</td></tr>
            <tr><td className="border-b border-[#EDE8DE] py-2 pr-3">Series 2, game 4</td><td className="border-b border-[#EDE8DE] py-2 pr-3">MJ07</td><td className="border-b border-[#EDE8DE] py-2 pr-3">8 / 25</td><td className="border-b border-[#EDE8DE] py-2 pr-3">395 / 256</td><td className="border-b border-[#EDE8DE] py-2 pr-3">5 / 4</td></tr>
          </tbody>
        </table>
      </div>

      <P>
        <Em>The dealt racks</Em> are the purest luck measure in the audit, because they are dealt
        before anyone plays a tile. Opening rack points across the ten games totalled 130 to me
        and 131 to MJ07. The premium points (J, K, Q, X, Z) in those opening racks went 36 to
        him against 28 to me, he was dealt three of the five opening blanks against my two, and
        the two biggest opening racks of the match were both his: an 18-point rack holding the X
        in series 1 game 2, and a 25-point rack holding the Q in series 2 game 4.{" "}
        <Tiles word="ACFIKQT" size={26} className="mx-1" /> He lost both games. My consolation
        in the deal was vowels: 31 dealt to me against 26 to him.
      </P>

      <P>
        <Em>The tilt that did happen</Em> showed up after the deal. On my turns my rack averaged
        13.35 points against his 12.51, and I drew 431 tiles to his 373. That gap is mostly
        arithmetic, not favour: I played more tiles, including 19 bingos to his 11, and every
        tile played is a tile replaced from the bag. Per drawn tile he actually averaged slightly
        more points than me (1.898 against 1.875), while the premium points inside my draws ran
        denser (0.462 per drawn tile against 0.394). Of the 20 blanks across ten games, 12 passed
        through my rack at some point and 8 through his. A split that lopsided or worse happens
        by chance about one time in four, and in a sample this small that is the honest headline:
        the aggregates leaned my way on some measures, his way on others, and ten games cannot
        convict a shuffle.
      </P>

      <P>
        <Em>Conservation</Em> closes the loop. The premium tiles in ten bags carry 410 points in
        total (J8 plus K5 plus Q10 plus X8 plus Z10 is 41 per game). Counting the deal and every
        recorded draw, 227 of those points passed through my rack and 183 through his. Every
        premium point is accounted for exactly once. Nothing was created, nothing was duplicated,
        and no tile ever reached a rack it was not dealt to by the bag order.
      </P>

      <H2>200,000 simulated deals</H2>

      <P>
        Ten games can only take an audit so far, so I also replicated the exact deal in a script:
        the same distribution, the same Fisher-Yates shuffle driven by{" "}
        <Em>crypto.randomInt</Em>, first seven tiles against the next seven, played 200,000
        times. Mean opening rack: 13.09 points for the first seat, 13.11 for the second. Holding
        a blank in the opening rack: 13.56% against 13.73%. A no-vowel opening rack: 1.86%
        against 1.89%. Being dealt first from the shuffled bag buys nothing measurable, in
        either direction, in two hundred thousand tries.[4]
      </P>

      <H2>How this compares with Woogles</H2>

      <P>
        Woogles faced the same accusation about its bots and answered it in January 2024, in a
        post I am happy to steal the structure of. Their bag code (in the open-source macondo
        engine) draws by partial Fisher-Yates from the end of the bag: pick a random index from
        a cryptographically secure generator, swap it to the end, repeat for the number of tiles
        drawn. The draw function takes only a count, never a player. They also record, to their
        credit, that an earlier version of their randomiser had a real bug, only about four
        billion possible bag orders, which John Chew spotted and they fixed. That is what
        transparency is for.
      </P>

      <P>
        Koala&apos;s dealing is the same bet placed slightly differently. Woogles partial-shuffles
        on every draw; Koala shuffles the whole bag once and then deals in order. The two
        procedures produce the same uniform distribution over draw sequences, both use a
        cryptographic generator rather than a game-seeded one, and in both designs the draw
        function cannot know whose rack it is filling. On the narrow question of whether the
        mechanism can favour a named player, the architectures give the same answer: there is
        nowhere for the favouritism to live.
      </P>

      <P>
        Where Woogles is still ahead of me is sunlight. Their code has been public and read for
        years, and even they are candid that semi-manual deploys leave one step of trust: you
        must believe the running server matches the repository. Koala&apos;s repository is public
        too, so the draw code above can be read by anyone, but I will not pretend that reading
        GitHub proves what a production server executes tonight. The fix for that step is
        provably fair dealing: commit to a hash of the shuffled bag before the first tile is
        dealt, then reveal the bag after the game, so any player can verify the deal was fixed
        in advance and dealt in order. That is on my roadmap, stated here so it can be quoted
        back at me.
      </P>

      <Pull>He was wrong about the tiles. He was not wrong to ask.</Pull>

      <H2>Verdict</H2>

      <P>
        I built the bag, so my word alone should count for very little here. What should count
        is that the mechanism has no player-shaped hole in it, that 200,000 simulated deals show
        no first-seat edge, and that in the ten games at issue the dealt racks finished 130 to
        131 against me. The draws leaned my way on blanks and premium density, the way random
        draws lean somebody&apos;s way in any small sample, and MJ07 still out-dealt me on
        premium points and opening blanks. If he wants Woogles, Woogles is excellent, open, and
        he will draw from the same uniform distribution there. The bag does not know my handle
        on either site. And if he ever wants the rematch, the table here is open, starters to be
        settled by coin flip or alternation as the format requires.
      </P>

      <Divider />

      <Note title="Footnotes">
        <p>
          [1] The ten games, 1 January 2027. Series 1: seek_1798807813606_vvc3,
          friend_1798809024903_lua4, friend_1798810111739_u92p, friend_1798811453236_6ves,
          friend_1798812400467_7keg, friend_1798813297039_tg0e. Series 2:
          seek_1798815050695_ffjn, friend_1798815852868_9rzv, friend_1798816807048_utf8,
          friend_1798817897737_ugwf. Both series were played as Vegas-scoring seek and rematch
          games at &Nzg;1,000 stake per game and &Nzg;500 per Biggie, first to four.
        </p>
        <p className="mt-2">
          [2] Method: both racks were reconstructed turn by turn from the rack snapshot stored
          on every move and the drawn letters stored after every play. Exchanges do not record
          replacement letters (four by MJ07, none by me in these games), so per-drawn-tile
          averages cover play draws only. Opening-rack figures and the 410 premium-point
          conservation total are unaffected. Aggregate rack averages are per snapshot: 104
          snapshots for me, 105 for MJ07.
        </p>
        <p className="mt-2">
          [3] Biggies are Koala Vegas awards: the J, K, Q, X and Z tiles, the first and second
          blanks played, and the first and second bingos, nine per game, each credited to the
          player who played that physical tile or still held it at the end, with unresolved
          categories on a resignation swept to the winner. Series totals: 31-23 and
          22-14. Settlement is games difference times stake per game plus Biggies difference
          times Biggie value, per series.
        </p>
        <p className="mt-2">
          [4] Simulation: 200,000 deals replicating the production deal exactly (official
          distribution, Fisher-Yates shuffle with crypto.randomInt indices, first seven tiles
          against the next seven). Mean opening rack 13.092 points (first seat) against 13.111
          (second). Blank held in opening rack 13.56% against 13.73%. No-vowel opening rack
          1.86% against 1.89%.
        </p>
        <p className="mt-2">
          [5] Woogles, &ldquo;Are our bots rigged?&rdquo;, 1 January 2024:{" "}
          <Link
            href="https://blog.woogles.io/posts/2024-01-01-are-our-bots-rigged"
            className="font-semibold text-[#111111] underline underline-offset-4"
          >
            blog.woogles.io
          </Link>
          . Bag code: macondo tilemapping/bag.go in the woogles-io/liwords ecosystem. Koala draw
          code:{" "}
          <Link
            href="https://github.com/EmmyCodes234/koala-gaming/blob/main/src/server/gameStore.ts"
            className="font-semibold text-[#111111] underline underline-offset-4"
          >
            github.com/EmmyCodes234/koala-gaming
          </Link>
          .
        </p>
      </Note>
    </>
  );
}
