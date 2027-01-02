import Link from "next/link";
import { ArrowTileIcon, KoalaIcon } from "../ScrabbleIcons";

export type MarketingSection = "tournaments" | "blog" | "team" | "donate" | "download";

const NAV: { href: string; label: string; section: MarketingSection; compact?: boolean }[] = [
  { href: "/tournaments", label: "Tournaments", section: "tournaments" },
  { href: "/blog", label: "Blog", section: "blog" },
  { href: "/team", label: "Team", section: "team" },
  { href: "/donate", label: "Donate", section: "donate" },
  { href: "/download", label: "Download", section: "download" },
];

export function MarketingHeader({ active }: { active?: MarketingSection }) {
  return (
    <header className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5 md:px-8">
      <Link
        href="/"
        className="inline-flex shrink-0 items-center gap-2 text-[21px] leading-none tracking-[-0.03em] text-[#111111] sm:text-[28px]"
        style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFD200] text-[#111111]">
          <KoalaIcon size={19} />
        </span>
        <span>Koala.</span>
      </Link>

      <div className="flex items-center gap-2 sm:gap-5">
        {NAV.map((item) => {
          const isActive = active === item.section;
          return (
            <Link
              key={item.section}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`whitespace-nowrap text-[11px] font-semibold transition hover:text-[#111111] sm:text-sm ${
                item.section === "tournaments" ? "hidden sm:inline-block" : ""
              } ${
                isActive
                  ? "text-[#111111] underline decoration-[#FFD200] decoration-2 underline-offset-[6px]"
                  : "text-[#333333]"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
        <Link
          href="/play"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-3 py-2 text-[11px] font-semibold whitespace-nowrap text-white transition hover:bg-[#2A2A2A] active:scale-[0.98] sm:gap-2 sm:px-5 sm:py-2.5 sm:text-sm"
        >
          <span>Play now</span>
          <ArrowTileIcon size={14} direction="right" />
        </Link>
      </div>
    </header>
  );
}
