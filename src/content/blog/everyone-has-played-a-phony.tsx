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
  slug: "everyone-has-played-a-phony",
  title: "Everyone has played a phony",
  deck: "A six-letter word, played with total confidence, that does not exist. Here is how often that happens on Koala — and why nobody challenges it.",
  excerpt:
    "We counted every successfully challenged phony from Koala's first week: 26 caught, 31 challenges denied, and a hall of fame that includes CANOLAO.",
  category: "From the board",
  publishedAt: "2026-12-11",
  readingMinutes: 6,
  author: EMMANUEL,
  keywords: [
    "Scrabble phony",
    "phony in Scrabble",
    "Scrabble challenge rule",
    "outplay vs phony",
    "Scrabble psychology",
    "tile tracking",
  ],
};

const CANOLAO_POINTS: Record<string, number> = { C: 3, A: 1, N: 1, O: 1, L: 1 };

/**
 * The caught rack, composited over the mascot illustration. Tile cream,
 * rack gold, and ink are sampled from koala-mascot.jpg itself (#F8EAC5,
 * #FDC705, #33363F) so the rack reads as part of the sticker, not pasted on.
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
          aria-label="A rack spelling CANOLAO, which is not a word"
          className="flex -rotate-2 items-center justify-center gap-[6px] rounded-[14px] border-[3px] border-[#33363F] bg-[linear-gradient(180deg,#FFD83D,#FDC705)] px-3 py-2.5 shadow-[0_14px_28px_rgba(35,37,50,0.24)]"
        >
          {"CANOLAO".split("").map((char, index) => (
            <span
              key={`${char}-${index}`}
              aria-hidden="true"
              className="relative flex aspect-square w-[clamp(32px,7.5vw,56px)] items-center justify-center rounded-[9px] border-[3px] border-[#33363F] bg-[linear-gradient(180deg,#FCEFD2,#F8EAC5)] pb-[0.35em] text-[clamp(17px,4.5vw,30px)] leading-none font-extrabold text-[#33363F] shadow-[0_3px_0_rgba(51,54,63,0.28)]"
            >
              {char}
              <span className="absolute right-[9%] bottom-[7%] text-[clamp(8px,2vw,10px)] leading-none font-bold">
                {CANOLAO_POINTS[char]}
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

const STATS = [
  { value: "26", label: "caught phonies" },
  { value: "31", label: "challenges denied" },
  { value: "2.3%", label: "of games had a caught phony" },
];

const HALL_OF_FAME = ["ZAT", "AYA", "PUM", "UHE", "TROO", "GENJ", "AWOK", "TIF", "YONS"];

export default function Post() {
  return (
    <>
      <Lead>
        It&apos;s move 19. You&apos;re down 60. Your opponent has been fishing their rack for a
        suspiciously long time — that idle anagramming, tiles clicking back into order, clicking
        again — and then they slam down a six-letter word through a triple.
      </Lead>

      <P>You have never seen this word in your life.</P>

      <P>
        Here&apos;s the thing about that moment: you don&apos;t actually need to know whether
        it&apos;s real. Scrabble players have a second sense for this, and it isn&apos;t
        vocabulary. It&apos;s <Em>tile tracking</Em>. You&apos;ve seen most of the tiles in the
        bag. You know what&apos;s on your rack, what&apos;s on the board, what&apos;s gone. If
        their six-letter thunderbolt requires a third E, and you can account for all four E&apos;s
        without leaving your chair — you don&apos;t have a vocabulary problem. You have proof.
        Challenge. Collect your turn. Watch a person become furniture.
      </P>

      <P>
        But most of the time it isn&apos;t provable. Most of the time it&apos;s vibes: the word{" "}
        <Em>looks</Em> smooth, the leave it keeps makes sense, the board position hurts exactly
        the way a real word would. And now you&apos;re doing the ugliest math in games — not
        points math, embarrassment math. Challenge and be wrong: word stands, you lose your turn,
        and you get to think about it for the remaining forty moves. Challenge and be right: you
        save yourself maybe thirty points and get half a second of smug. Don&apos;t challenge:
        you lose thirty points quietly, like a professional.
      </P>

      <P>
        So you don&apos;t challenge. Almost nobody challenges. And somewhere in the middle of that
        four-second window, a made-up word just scored 41.
      </P>

      <Figure caption="CANOLAO: not a word. Scored anyway, presumably. One of 26 caught phonies from Koala's first week.">
        <HeroComposite />
      </Figure>

      <H2>Outplays: the legal kind of humiliation</H2>

      <P>
        First, context, because terminology is destiny here. An <Em>outplay</Em> is a real word so
        obscure that the person across the board has never encountered it. Being outplayed feels
        identical to being fooled by a phony — same squint, same sinking feeling — except the word
        is in the dictionary and you are the problem.
      </P>

      <P>
        A <Em>phony</Em> is the opposite felony: a word that is not in any dictionary on Earth,
        played successfully because nobody called it.
      </P>

      <P>
        From across the board, these two crimes are indistinguishable. Both arrive with total
        confidence. Both use the one lane you needed. The only difference is what happens when
        somebody finally checks — and that asymmetry is the beating heart of competitive
        Scrabble&apos;s psychology. Every suspicious word is a tiny referendum on your own
        knowledge, held at the worst possible moment, with your clock running.
      </P>

      <P>
        Grandmasters don&apos;t solve this with bigger vocabularies, though theirs are enormous.
        They solve it with tells. The fish that goes on too long. The play that keeps a leave no
        sane person keeps. The word placed in a spot that only makes sense if the person placing
        it had exactly those letters and a death wish. Tile tracking turns some of these from
        hunches into certainties, but certainty is rare, and the board is blurry, and the clock is
        a metronome built by a sadist.
      </P>

      <H2>What our own records say</H2>

      <P>
        Koala tracks a profile stat called &ldquo;Phonies played.&rdquo; Here is its dirty secret,
        freely admitted: <Em>it only counts phonies that got caught.</Em> A phony that nobody
        challenges leaves no fingerprints. The word enters the record books as a normal citizen.
        So every number below is a <Em>caught</Em> number — the visible fraction of a crime whose
        true total is, by construction, unknowable. Our lying statistic only counts liars who were
        caught, which is exactly how it sounds.
      </P>

      <P>
        We pulled the game records of the <Em>46 players on Koala&apos;s first ranked leaderboard</Em>{" "}
        — the most active boards from our first week live: <Em>558 finished games, 11,142 plays</Em>{" "}
        in total.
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

      <P>
        <Em>26 plays</Em> were successfully challenged as phonies — <Em>0.23% of all plays</Em>,
        one in every 435 moves is a caught felony. They clustered in just <Em>13 games</Em>. Phonies
        are not evenly distributed like weather. They come in outbreaks.
      </P>

      <P>
        And <Em>31 challenges were denied</Em> — people challenged real words more often than fake
        words were caught. Let that sit. We are, as a species of Scrabble players, better at
        inventing words than at recognizing them.
      </P>

      <P>
        18 of the 26 caught phonies were played against our bots, which challenge automatically
        and do not experience embarrassment, doubt, or the four-second stare. Humans caught the
        other 8. The robots are braver than you. The robots are braver than all of us.
      </P>

      <P>
        By rule: 12 caught under five-point, 8 under double, 6 under ten. Zero under void —
        because void rejects the word before it ever touches the board. Void players are safe,
        correct, and entirely without stories.
      </P>

      <H2>A short hall of fame</H2>

      <P>The caught words themselves are better than anything fiction could invent:</P>

      <div className="my-8 flex flex-wrap items-center gap-x-5 gap-y-4">
        {HALL_OF_FAME.map((word) => (
          <Tiles key={word} word={word} size={36} />
        ))}
      </div>

      <P>
        These are three letters of pure endgame desperation. Nobody plays <Tiles word="TIF" size={24} className="mx-1" />{" "}
        on move 3. TIF is what a rack full of consonants whispers to you at move 19 with eleven
        tiles in the bag and a dream that died three turns ago.
      </P>

      <P>
        Then there is the cluster — <Tiles word="CLOB" size={24} className="mx-1" />{" "}
        <Tiles word="CANOL" size={24} className="mx-1" /> <Tiles word="CANOLAO" size={24} className="mx-1" />{" "}
        <Tiles word="CLOBOA" size={24} className="mx-1" /> <Tiles word="NLOB" size={24} className="mx-1" />{" "}
        <Tiles word="LOBN" size={24} className="mx-1" /> — which appears to be one rack having a
        complete public breakdown. Somewhere in those six attempts you can hear a person
        rearranging the same five letters with increasing confidence and decreasing accuracy, like
        a coder renaming a variable at 3 a.m. CLOB. No. CANOL. No. CANOLAO?? Also no. By NLOB
        everyone involved understands what is happening and nobody can stop it.
      </P>

      <P>
        One play managed to contain <Em>two</Em> invalid words at once,{" "}
        <Tiles word="SEWAGER" size={24} className="mx-1" /> and{" "}
        <Tiles word="EMERITAES" size={24} className="mx-1" />, which we choose to believe was a power
        move. Ambition is not the issue in this sample. Aim is.
      </P>

      <P>
        And <Tiles word="DORMIENTS" size={24} className="mx-1" /> — nine letters, plural,
        committed. Somebody looked at that and thought: <Em>this looks Latin, this looks finished,
        this looks like a word a professor would know.</Em> It is not. It is the longest confirmed
        phony in our sample and the holdout candidate for most confident crime in Koala history.
      </P>

      <H2>The endgame is where phonies go to become folklore</H2>

      <P>
        Early-game phonies get caught because the board is clean and everyone is fresh. Endgame
        phonies get <Em>retired</Em>. The bag is nearly empty, the clock is a suggestion, both
        racks are mostly consonants, and a play that empties your rack ends the game in about nine
        seconds unless someone does something heroic.
      </P>

      <P>
        This is also where tile tracking pays its rent. With six tiles left in the bag, the
        universe of possible opponent racks is small enough to hold in your head, and &ldquo;can
        that word even be made&rdquo; stops being a vocabulary question. Experts don&apos;t
        challenge endgame phonies because they&apos;re brave. They challenge because they&apos;ve
        done arithmetic that makes bravery unnecessary.
      </P>

      <P>The rest of us just watch a six-letter word land, feel our soul leave our body, and say &ldquo;nice play&rdquo; like adults.</P>

      <H2>The four seconds</H2>

      <P>
        So here&apos;s the whole game, condensed: a word lands. Four seconds. Vibes, tiles, leave,
        clock, pride, the memory of the last time you challenged a real word and lost your turn
        like an idiot in front of witnesses. Somewhere in there, a decision gets made by a system
        that is part tracker, part coward, part experienced Scrabble player who has simply seen
        this exact shape before and knows what it costs.
      </P>

      <Pull>
        The phony that survives becomes a game both players describe differently forever. One calls
        it a comeback. The other calls it an incident. The dictionary calls it nothing, because it
        cannot call it anything.
      </Pull>

      <P>
        We can&apos;t count the ones that got away. Nobody can. That&apos;s not a bug in the
        statistic — that <Em>is</Em> the phenomenon. Every Scrabble player alive is carrying at
        least one word in their history that should not be there, scored points it never earned,
        and probably still shows up in the final margin.
      </P>

      <P>
        You know yours. We know ours — several hundred, statistically, across this sample alone,
        quietly sitting in game records dressed as honest words.
      </P>

      <P>
        Tell us the fakest one you ever got away with. The bar right now is{" "}
        <Tiles word="CANOLAO" size={24} className="mx-1" />, and honestly, it can only go up from
        here.
      </P>

      <Divider />

      <Note title="Methodology">
        The 46 players on Koala&apos;s first ranked leaderboard, from our first week live; 558
        finished games and 11,142 plays across their records. A &ldquo;caught phony&rdquo; is a play
        recorded as challenged and upheld with invalid words — the only kind our records can see.
        Challenges recorded as denied (31) are challenges against real words. Void-rule games reject
        phonies at entry, so none appear there. The sample is weighted toward bot games (530 of 558),
        because that is mostly what Koala players play — another confession for another post.
      </Note>
    </>
  );
}
