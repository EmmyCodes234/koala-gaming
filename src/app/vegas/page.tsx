import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Koala Vegas — Every Biggie Counts",
  description:
    "Best-of-X Scrabble bouts with automatic Biggie tracking: J, K, Q, X, Z, both blanks, and both bingos scored live from the game itself. Coming soon to Koala.",
};

const FEATURES: [string, string][] = [
  [
    "Create & invite",
    "Best-of-1 to best-of-15, agreed stake and Biggie value, invited by handle or by link. Conditions lock when both players accept.",
  ],
  [
    "Live Biggies scorecard",
    "Every qualifying Biggie — played or still on the rack at the end — tracked automatically, stamped the moment it resolves.",
  ],
  [
    "Spectator link",
    "One shareable page for the whole bout: match score, Biggies race, and the money line. No account needed to follow along.",
  ],
  [
    "Vegas tournaments",
    "Any Koala tournament can switch on Biggies: every game scored for J, K, Q, X, Z, both blanks, and both bingos — with racks hidden from spectators.",
  ],
];

export default function VegasPage() {
  return (
    <AppShell active="vegas">
      <div className="mx-auto w-full max-w-[1080px] px-5 pb-16 pt-8 sm:px-7 sm:pt-10 lg:pb-20">
        <span className="inline-block rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-[11px] font-bold tracking-[0.18em] text-gold-ink">
          KOALA VEGAS
        </span>
        <h1 className="mt-5 max-w-2xl text-4xl font-black leading-[1.05] tracking-tight text-ink sm:text-5xl">
          Every bout has a story. Every Biggie counts.
        </h1>
        <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-muted">
          Competitive Scrabble bouts with automatic Biggie tracking — the J, the K, the Q, the X,
          the Z, both blanks, and both bingos, scored live from the game itself. No scorekeeper in
          the group chat. No reconciling screenshots at midnight. And the same Biggies layer can sit
          on top of any Koala tournament, with racks hidden from spectators.
        </p>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(([titleText, body]) => (
            <article key={titleText} className="rounded-[18px] border border-line bg-surface p-5">
              <h2 className="text-[17px] font-extrabold text-ink">{titleText}</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">{body}</p>
              <span className="mt-4 inline-block rounded-full border border-line px-2.5 py-1 text-[10.5px] font-bold tracking-wide text-muted-2">
                COMING SOON
              </span>
            </article>
          ))}
        </div>

        <p className="mt-8 max-w-2xl text-[13px] leading-relaxed text-faint">
          Koala Vegas calculates the conditions both players agree to. Koala never holds stakes,
          moves money, or guarantees settlement between players.
        </p>
      </div>
    </AppShell>
  );
}
