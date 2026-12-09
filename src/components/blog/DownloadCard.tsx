import { ArrowTileIcon } from "../ScrabbleIcons";

export function DownloadCard({
  href,
  title,
  detail,
}: {
  href: string;
  title: string;
  detail: string;
}) {
  return (
    <div className="my-9 flex flex-col gap-5 rounded-[24px] border border-[#EDE8DE] bg-[#FBFAF6] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex items-start gap-4">
        <span className="mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#FFD200]">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M6 3.5h7.5L19 9v11.5H6z"
              stroke="#111111"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path d="M13 3.5V9h5.5" stroke="#111111" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M9.5 13h6M9.5 16.5h4" stroke="#111111" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </span>
        <div>
          <div
            className="text-[17px] leading-snug tracking-[-0.01em] text-[#111111]"
            style={{ fontVariationSettings: '"wght" 720, "ROND" 88' }}
          >
            {title}
          </div>
          <div className="mt-1 text-[12.5px] font-semibold uppercase tracking-[0.1em] text-[#a39a8b]">
            {detail}
          </div>
        </div>
      </div>

      <a
        href={href}
        download
        className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#111111] px-5 py-3 text-[13.5px] font-bold text-white transition hover:bg-[#2A2A2A] active:scale-[0.98]"
      >
        Download
        <ArrowTileIcon size={15} direction="down" />
      </a>
    </div>
  );
}
