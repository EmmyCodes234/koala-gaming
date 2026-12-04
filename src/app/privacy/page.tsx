import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How Koala (koalas.lol) collects, uses, secures, and limits visibility of account, session, and match data.",
};

const SECTIONS = [
  {
    id: "data-collected",
    title: "1. Information We Collect",
    paragraphs: [
      "Koala collects only the information needed to operate player accounts, real-time word matches, ratings, and community spaces on koalas.lol:",
    ],
    bullets: [
      "Account details: your handle, display name, email address, optional bio, country flag selection, and chosen avatar.",
      "Authentication credentials: passwords are stored solely as salted scrypt cryptographic hashes and are never recorded or readable in plaintext.",
      "Gameplay & rating records: match moves, tile bag and clock telemetry, scores, head-to-head results, lexicon preferences, and ratings across formats.",
      "Community messages: public clubroom messages, spectator crowd chat, and private in-game table chat exchanged while participating in rooms.",
      "Preferences: gameplay settings (such as default lexicon, timer, board theme, coordinate labels, confirm-before-play, and audio cue preferences) stored in your account preferences and browser localStorage for instant responsiveness.",
    ],
  },
  {
    id: "cookies-sessions",
    title: "2. Cookies & Session Management",
    paragraphs: [
      "We keep cookies strictly functional. Koala does not run third-party advertising trackers, behavioral ad pixels, or data-broker scripts.",
    ],
    bullets: [
      "koala_session: an HttpOnly authentication cookie used to keep you signed in across requests and verified against active server-side session records.",
      "koala_vid: an anonymous viewer identifier cookie used to avoid double-counting live spectators at watch tables.",
      "Browser storage: local preferences (such as sound cue toggles and board appearance choices) may be cached in localStorage so the board renders cleanly before or without sign-in.",
    ],
  },
  {
    id: "visibility",
    title: "3. Public Visibility & Hidden-Information Rules",
    paragraphs: [
      "Because Koala is an online multiplayer club with spectator rooms and rating histories, certain profile and game records are public while sensitive account and live rack information stays protected:",
    ],
    bullets: [
      "Visible publicly: your handle, display name, country flag, avatar, public bio, current online presence indicator, format ratings, completed match logs, and public clubroom or crowd chat messages.",
      "Kept private: your email address, salted password hash, active session identifiers, and private table chat between seated players.",
      "Live rack confidentiality: in active human-vs-human games, each player's rack is redacted server-side for opponents and spectators until the game finishes. Live bot exhibitions may display bot racks according to table and spectator preference settings.",
    ],
  },
  {
    id: "data-usage",
    title: "4. How We Use Information",
    paragraphs: [
      "We use collected data strictly to run and protect the Koala service: authenticating sessions, pairing seeks and matchmaking rooms, validating plays and enforcing clocks, updating ELO ratings, displaying match history and head-to-head statistics, preventing automated abuse or multi-account rating manipulation, and diagnosing server errors.",
      "We do not sell, rent, or trade your personal information or email address to third parties.",
    ],
  },
  {
    id: "retention-infrastructure",
    title: "5. Storage, Infrastructure & Retention",
    paragraphs: [
      "Match state, user profiles, sessions, and real-time feeds are persisted using our application server and Convex database infrastructure. Temporary state—such as expired authentication sessions, unclaimed open seeks, stale waiting tables, and older finished bot-arena exhibitions—is pruned automatically.",
      "Completed human match logs and profile statistics are retained so you and your opponents can review past games, run post-match analysis, and track head-to-head records over time.",
    ],
  },
  {
    id: "security-controls",
    title: "6. Account Security & Your Controls",
    paragraphs: [
      "You have direct control over your account preferences and active login sessions:",
    ],
    bullets: [
      "Review or adjust gameplay, theme, spectator rack visibility, and audio settings from Settings.",
      "Change your password or immediately revoke all active sign-in sessions across every device from your Profile or Settings security section.",
      "Update your display name, country flag, avatar, or public bio whenever you choose.",
    ],
  },
  {
    id: "children-updates",
    title: "7. Children's Privacy & Policy Updates",
    paragraphs: [
      "Koala is not directed to children under 13, and we do not knowingly collect personal registration information from anyone under 13. If you believe an underage account has been created in error, please stop using the account and revoke active sessions.",
      "We may revise this Privacy Policy as new Koala features ship. Any material updates will be reflected on this page with an updated effective date.",
    ],
  },
];

export default function PrivacyPage() {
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
          <Link href="/terms" className="transition hover:text-[#141413]">
            Terms of Service
          </Link>
          <Link href="/play" className="transition hover:text-[#141413]">
            Clubroom
          </Link>
        </div>
      </div>

      <header className="mt-8 border-b border-[#E7E5E0] pb-7">
        <div className="inline-flex items-center rounded-full bg-[#F5F4F0] px-3 py-1 text-[11px] font-bold tracking-wide text-[#57544E] uppercase">
          Privacy · koalas.lol
        </div>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#141413] sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[#5E5B55]">
          Effective December 2026 · A clear breakdown of what account, session, and match data Koala
          stores, what stays private, and how you control your security.
        </p>
      </header>

      <nav
        aria-label="Privacy policy sections"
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
          Manage your password and active sessions on your{" "}
          <Link href="/profile" className="font-semibold text-[#141413] underline">
            Profile
          </Link>{" "}
          or{" "}
          <Link href="/settings" className="font-semibold text-[#141413] underline">
            Settings
          </Link>{" "}
          page, or read our{" "}
          <Link href="/terms" className="font-semibold text-[#141413] underline">
            Terms of Service
          </Link>
          .
        </span>
      </footer>
    </main>
  );
}
