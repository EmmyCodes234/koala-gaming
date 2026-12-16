import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms of Service, fair-play rules, rating integrity, and community standards for playing Scrabble on Koala (koalas.lol).",
};

const SECTIONS = [
  {
    id: "acceptance",
    title: "1. Acceptance of Terms & Eligibility",
    paragraphs: [
      "Welcome to Koala (koalas.lol). By accessing the site, spectating matches, chatting in clubrooms, creating an account, or playing a game on Koala, you agree to be bound by these Terms of Service and our Privacy Policy.",
      "You must be at least 13 years old (or the minimum age required in your jurisdiction to use online gaming services) to register an account. If you create an account on behalf of a club or organization, you represent that you have authority to accept these Terms on its behalf.",
    ],
  },
  {
    id: "accounts",
    title: "2. Accounts, Handles & Security",
    paragraphs: [
      "To join rated matchmaking, open friend or public seeks, or post in clubroom and match chats, you must register a Koala account with a unique handle, display name, email address, and password. You are responsible for keeping your password confidential and for all activity conducted under your account.",
      "Do not choose misleading handles, impersonate tournament directors, organizers, or other players, or create disposable duplicate accounts to farm ratings or evade moderation. You can update your security settings, change your password, or revoke all active sessions at any time from your Profile or Settings pages.",
    ],
  },
  {
    id: "fair-play",
    title: "3. Fair Play & Anti-Engine Policy",
    paragraphs: [
      "Competitive integrity is central to Koala. Rated and human-vs-human matches must reflect your own unaided word knowledge and strategic judgment.",
    ],
    bullets: [
      "Strictly prohibited during live human games: anagram solvers, word-finder tools, dictionary lookups during rated play, board analyzers, browser extensions that calculate plays, or automated play scripts.",
      "Account sharing, rating manipulation (win-trading, intentional stalling, sandbagging, or orchestrating forfeits across alternate accounts), and clock-abuse exploits are prohibited.",
      "Solo games against house Koala bots (Pebble, Baloney, Dozey, Bramble, Gumleaf, and Dropbear) and post-match analysis tools are intended for practice and study; post-game review tools may only be used after a game has concluded.",
      "We reserve the right to void suspicious matches, adjust affected ratings, remove entries from head-to-head or rating records, or suspend accounts that violate fair-play standards.",
    ],
  },
  {
    id: "rules-ratings",
    title: "4. Lexicons, Match Rules & Ratings",
    paragraphs: [
      "Koala supports multiple competitive formats across CSW24 and NWL23 word lists and multiple time controls (including Blitz, Rapid, and Regular clocks). Active match state, clock enforcement, tile draws, rack secrecy, and challenge adjudication are governed authoritatively by the Koala server.",
      "Ratings are tracked separately by format (CSW Blitz, CSW Rapid, CSW Regular, and NWL Rapid) and begin from a standard club baseline. Disconnections do not pause active match clocks unless otherwise announced; forfeits, clock flags, and valid or void challenges are recorded automatically according to table rules.",
    ],
  },
  {
    id: "conduct",
    title: "5. Community Conduct & Chat",
    paragraphs: [
      "Koala includes public clubroom chat, in-game player chat, and spectator crowd chat. Keep every room welcoming for casual players and tournament competitors alike.",
    ],
    bullets: [
      "No harassment, hate speech, slurs, threats, targeted abuse, or unsportsmanlike gloating.",
      "No unsolicited advertising, phishing links, malicious URLs, flooding, or automated message spam.",
      "Spectators in crowd chat must respect active matches and never attempt to feed move hints or private information to active players.",
    ],
  },
  {
    id: "ip-availability",
    title: "6. Service Availability & Moderation",
    paragraphs: [
      "Koala is provided on an \"as is\" and \"as available\" basis. While we work to keep clocks, real-time board synchronization, and arenas fast and reliable, uninterrupted uptime or error-free operation cannot be guaranteed.",
      "To maintain server health and tidy clubrooms, we may automatically expire unclaimed seeks or waiting rooms, prune old finished bot-arena exhibitions, rotate server keys, or temporarily pause matchmaking during maintenance or upgrades.",
    ],
  },
  {
    id: "liability-changes",
    title: "7. Disclaimers, Limitation of Liability & Updates",
    paragraphs: [
      "To the maximum extent permitted by applicable law, Koala and its maintainers disclaim all implied warranties (including merchantability, fitness for a particular purpose, and non-infringement) and are not liable for any indirect, incidental, consequential, or loss-of-data damages arising from your use of the platform.",
      "All third-party word lists and competitive crossword conventions belong to their respective maintainers; Koala is an independent online club and is not affiliated with Hasbro or Mattel. We may update these Terms from time to time by revising the effective date below; continued use of Koala after updates take effect constitutes acceptance of the revised Terms.",
    ],
  },
];

export default function TermsPage() {
  return (
    <main className="mx-auto min-h-screen max-w-3xl bg-white px-5 py-12 text-[#141413] sm:px-8 sm:py-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6E6C66] transition hover:text-[#141413]"
        >
          ← Back to Koala.
        </Link>
        <div className="flex items-center gap-4 text-xs font-semibold text-[#6E6C66]">
          <Link href="/privacy" className="transition hover:text-[#141413]">
            Privacy Policy
          </Link>
          <Link href="/play" className="transition hover:text-[#141413]">
            Clubroom
          </Link>
        </div>
      </div>

      <header className="mt-8 border-b border-[#E7E5E0] pb-7">
        <div className="inline-flex items-center rounded-full bg-[#F5F4F0] px-3 py-1 text-[11px] font-bold tracking-wide text-[#57544E] uppercase">
          Legal · koalas.lol
        </div>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#141413] sm:text-4xl">
          Terms of Service
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[#5E5B55]">
          Effective December 2026 · Rules governing account use, rated fair play, lexicon formats,
          community conduct, and platform availability on Koala.
        </p>
      </header>

      <nav
        aria-label="Terms sections"
        className="mt-7 rounded-2xl border border-[#ECEAE4] bg-[#FAF9F6] p-4 sm:p-5"
      >
        <div className="text-[11px] font-extrabold tracking-wider text-[#6E6C66] uppercase">
          Contents
        </div>
        <ul className="mt-2.5 grid grid-cols-1 gap-1.5 text-xs font-semibold text-[#3C3A36] sm:grid-cols-2">
          {SECTIONS.map((section) => (
            <li key={section.id}>
              <a href={`#${section.id}`} className="transition hover:text-[#141413] hover:underline">
                {section.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-9 space-y-8 text-[15px] leading-relaxed text-[#343330]">
        {SECTIONS.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-8">
            <h2 className="text-lg font-extrabold tracking-tight text-[#141413]">
              {section.title}
            </h2>
            <div className="mt-2.5 space-y-3">
              {section.paragraphs.map((text, idx) => (
                <p key={idx}>{text}</p>
              ))}
              {section.bullets ? (
                <ul className="list-disc space-y-2 pl-5 text-[14.5px] text-[#45433E]">
                  {section.bullets.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          </section>
        ))}
      </div>

      <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[#E7E5E0] pt-6 text-xs text-[#6E6C66]">
        <span>
          Review how we handle account data and session cookies in our{" "}
          <Link href="/privacy" className="font-semibold text-[#141413] underline">
            Privacy Policy
          </Link>
          .
        </span>
        <div className="flex items-center gap-4">
          <Link href="/settings" className="font-semibold hover:text-[#141413]">
            Settings
          </Link>
          <Link href="/profile" className="font-semibold hover:text-[#141413]">
            Profile
          </Link>
        </div>
      </footer>
    </main>
  );
}
