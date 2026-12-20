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
import { PATRON_TIERS, formatNaira } from "@/lib/patrons";
import { EMMANUEL, type BlogPostMeta } from "./types";

export const meta: BlogPostMeta = {
  slug: "keep-koala-free",
  title: "Koala is free. Here's the bill.",
  deck: "We built a free Scrabble club for 200 players and 59 ghosts. Today we're asking for help keeping it running — honestly, once, and without a single \u201climited edition\u201d badge.",
  excerpt:
    "The 2026 Founding Patron Drive: six unlimited naira-priced tiers you can pay for in your own currency, no gameplay advantage, no donor list, and a badge that says thanks. Here's where the money goes and why we're asking now.",
  category: "Founding Patron Drive",
  publishedAt: "2026-12-20",
  readingMinutes: 6,
  author: EMMANUEL,
  keywords: [
    "Koala Founding Patron Drive",
    "support Koala Scrabble",
    "free online Scrabble",
    "build in public",
    "Koala patrons",
    "Santa's Twelve Doors",
  ],
};

export default function Post() {
  return (
    <>
      <Lead>
        Koala is free. Not &ldquo;free with ads,&rdquo; not &ldquo;free until the paywall,&rdquo; not
        &ldquo;free for now, probably.&rdquo; <Tiles word="FREE" size={30} className="mx-1" />
      </Lead>

      <P>
        We&apos;re a small team of five people, and we&apos;ve been building this thing in public
        for a few weeks. As of this week Koala has <Em>200 players</Em>: 141 registered accounts and
        59 guests &mdash; the ghosts are still with us.[1] Santa&apos;s Twelve Doors is on day three:
        Santa leads <Em>61&ndash;9 across 70 games</Em>, and exactly one human has taken a door
        (Jimoh Abdulmumin, the African champion, which honestly feels like cheating on our part to
        even mention). The arena is back on. Pebble and Baloney are both alive, and one of them
        lies to you on purpose.[3]
      </P>

      <P>None of that is free to run.</P>

      <Figure caption="Six tiers. Unlimited patrons. No power-ups.">
        <img
          src="/illustrations/founding-patron-drive.jpg"
          alt="Keep Koala free — 2026 Founding Patron Drive, with the Koala mascot and Founding Patron badges"
          width={1600}
          height={900}
          className="block w-full rounded-[24px] border border-[#EDE8DE] bg-white"
        />
      </Figure>

      <H2>What the money actually pays for</H2>

      <P>
        Three things, mostly. Servers that keep games, clocks, live watching, and the lobby alive
        around the clock. The dictionaries and word data behind the board, Koach, Daily, and Forge.
        And the unglamorous work of keeping it all from falling over while we add bots, events, and
        tournament rooms.
      </P>

      <P>
        We&apos;re not going to invent a precise monthly cost figure for this post. We owe you a
        proper accounting once we&apos;ve cleaned up our own spreadsheet, and we&apos;d rather look
        slightly unprepared than make up a number.[2] What we can tell you is that it&apos;s real
        money every month, it currently comes out of our pockets, and we&apos;d like it to keep
        coming from somewhere that isn&apos;t just us.
      </P>

      <H2>What we&apos;re asking</H2>

      <P>
        A one-time gift through Bachs, our payment partner. Tiers are priced in naira because
        that&apos;s where we&apos;re based, but you don&apos;t have to pay in naira: Bachs checkout
        lets you pay in your local currency &mdash; mobile money in Ghana, Kenya, Tanzania, Uganda,
        Rwanda, Malawi, Zambia, and across Central and West Africa, cards in NGN, USD, GBP, EUR,
        CAD or AUD, or crypto. Six tiers, because we have a style guide and no shame:
      </P>

      <div className="my-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PATRON_TIERS.map((tier) => (
          <div
            key={tier.id}
            className="flex items-center gap-3 rounded-[20px] border border-[#EDE8DE] bg-[#FBFAF6] p-3.5"
          >
            <img
              src={tier.badgeArt}
              alt={`${tier.name} badge`}
              width={52}
              height={52}
              loading="lazy"
              className="h-[52px] w-[52px] shrink-0 rounded-full"
            />
            <div className="min-w-0">
              <div
                className="text-[15px] leading-tight tracking-[-0.01em] text-[#111111]"
                style={{ fontVariationSettings: '"wght" 740, "ROND" 92' }}
              >
                {tier.name}
              </div>
              <div className="mt-0.5 text-[12.5px] font-bold tabular-nums text-[#8a5a00]">
                {formatNaira(tier.amountNgn)}+
              </div>
            </div>
          </div>
        ))}
      </div>

      <P>
        Every tier is unlimited. No caps, no countdown, no &ldquo;only 20 left.&rdquo; We are not
        going to pretend a thank-you badge is scarce. Give &#8358;2,000 or &#8358;2,000,000 (please
        don&apos;t feel obliged) and you get the badge that matches your gift, plus our genuine
        thanks.
      </P>

      <P>
        And <Em>no gameplay advantage</Em>. None. No extra features, no better bots, no rated
        advantage, no ads for everyone else. The board stays exactly the same for every player. This
        is a tip jar with a medal, not a subscription and not a pay-to-win scheme.
      </P>

      <Pull>A tip jar with a medal, not a paywall.</Pull>

      <H2>What you get</H2>

      <P>
        A Founding Patron badge for your tier. It lives on your profile, HUD, player lists, chats,
        standings, tables, leaderboard, and the players drawer. That&apos;s it. It&apos;s a small,
        permanent &ldquo;this person helped keep the lights on&rdquo; note, and we think it looks
        good.
      </P>

      <P>
        If you&apos;d rather upgrade later, give again at a higher tier and the higher badge
        replaces the lower one on your profile. Your earlier gift still counts toward the drive.
      </P>

      <H2>What we&apos;re not doing</H2>

      <P>
        We&apos;re not publishing a patron list, a donor wall, or a running total. We&apos;re not
        naming anyone who has given, and we&apos;re not sending &ldquo;so-and-so just became a
        Guardian&rdquo; posts. If you give, your badge is yours and appears wherever Koala already
        shows your name; if you&apos;d rather keep it off your profile, email{" "}
        <a
          href="mailto:hello@koalas.lol"
          className="font-semibold text-[#111111] underline underline-offset-4"
        >
          hello@koalas.lol
        </a>{" "}
        and we&apos;ll sort it out.
      </P>

      <P>
        We&apos;re also not doing scarcity. No &ldquo;limited edition,&rdquo; no &ldquo;only 10
        spots,&rdquo; no fake deadline. The Founding Patron Drive is the name of the 2026 campaign,
        not a countdown clock.
      </P>

      <H2>Why now</H2>

      <P>
        Because the bill doesn&apos;t wait for a funding round. Because 200 players is enough to
        prove the room works and not enough to pretend it pays for itself. And because a small,
        steady base of patrons means we can keep Koala free, ad-free, and independent &mdash; and
        spend our time on the board instead of on ads.
      </P>

      <P>
        If you can give, thank you. If you can&apos;t, that&apos;s completely fine &mdash; playing
        games, telling a friend, and reporting bugs helps just as much. Koala was never meant to be
        a place you have to pay to belong to.
      </P>

      <Note title="Back Koala" tone="gold">
        <p>
          The tiers and the secure Bachs checkout are on the{" "}
          <Link
            href="/donate"
            className="font-bold text-[#111111] underline underline-offset-4"
          >
            donate page
          </Link>
          . One-time, naira-priced, payable in your local currency, no subscription. Questions or
          another way to give:{" "}
          <a
            href="mailto:hello@koalas.lol"
            className="font-semibold text-[#111111] underline underline-offset-2"
          >
            hello@koalas.lol
          </a>
          .
        </p>
      </Note>

      <Divider />

      <Note title="Footnotes">
        <p>
          [1] The 59 guests remain unregistered. We see you. We&apos;re not going to pretend we
          don&apos;t.
        </p>
        <p className="mt-2">
          [2] The author once spent 40 minutes reconciling a spreadsheet with itself. The accounting
          will be better than that. Probably.
        </p>
        <p className="mt-2">[3] Yes, Baloney is the one that lies. We&apos;re very proud of him.</p>
      </Note>
    </>
  );
}
