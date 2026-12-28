import type { ReactNode } from "react";
import "./leagues.css";

const NAV: [string, string][] = [
  ["/leagues#album", "Album"],
  ["/leagues/format", "Format"],
  ["/leagues/format#calendar", "Calendar"],
  ["/leagues/format#rules", "Rules"],
];

export default function LeaguesLayout({ children }: { children: ReactNode }) {
  return (
    <div className="league-scope min-h-screen">
      <header className="sticky top-0 z-40 border-b border-[#111111]/10 bg-[#FCFCFC]/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <a href="/leagues" className="flex items-center gap-2">
            <span className="rounded-lg bg-[#F1D100] px-2.5 py-1 text-[17px] font-black leading-none text-[#111111]">Koala.</span>
            <span className="lg-sticker -rotate-2 rounded-full bg-[#FF3980] px-2.5 py-1 text-[13px] font-bold tracking-wide text-white">
              LEAGUE
            </span>
          </a>
          <nav className="hidden items-center gap-2 md:flex" aria-label="League sections">
            {NAV.map(([href, label]) => (
              <a
                key={label}
                href={href}
                className="rounded-full border border-[#111111]/12 bg-white px-3.5 py-1.5 text-[13px] font-bold transition hover:-rotate-1 hover:border-[#005A37]"
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <a href="https://koalas.lol/" className="hidden text-[13px] font-semibold text-[#111111]/60 underline-offset-4 hover:underline sm:inline">
              Back to Koala
            </a>
            <a
              href="/leagues/register"
              className="rounded-full bg-[#08251A] px-4 py-2 text-[13px] font-bold text-white shadow-[0_0_0_3px_#ffffff,0_2px_8px_rgba(17,17,17,0.18)] transition-transform hover:-rotate-1"
            >
              Register
            </a>
          </div>
        </div>
      </header>

      {children}

      <footer className="border-t border-[#111111]/10">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-[13px] text-[#111111]/55 sm:px-6">
          <p>
            <span className="font-bold text-[#111111]">Koala League · Season 1</span> — part of{" "}
            <a className="font-semibold underline underline-offset-4" href="https://koalas.lol/">
              koalas.lol
            </a>
          </p>
          <p>Lift The Krown</p>
        </div>
      </footer>
    </div>
  );
}
