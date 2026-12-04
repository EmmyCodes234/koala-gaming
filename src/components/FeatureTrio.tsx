"use client";

import { EyeTileIcon, KoalaIcon, TileBagIcon } from "./ScrabbleIcons";

const FEATURES = [
  {
    title: "Play in seconds",
    body: "Match a friend, face a Koala bot, or jump into an open game with one tap.",
    image: "/illustrations/illo-join-pay.jpg",
    alt: "Event pass with QR square and GO tiles",
    accent: "#00C875",
    bgAccent: "#E9FBF2",
    Icon: KoalaIcon,
  },
  {
    title: "Watch live together",
    body: "Drop live crowd comments on any match while players stay focused on the board.",
    image: "/illustrations/illo-pair-boards.jpg",
    alt: "Player cards paired over a Scrabble board with clock",
    accent: "#0084FF",
    bgAccent: "#EBF5FF",
    Icon: EyeTileIcon,
  },
  {
    title: "Track every tile",
    body: "See remaining vowels, check move logs, and climb the board from any phone.",
    image: "/illustrations/illo-trophy-tiles.jpg",
    alt: "Scrabble tile trophy and winners rack",
    accent: "#FF1F5A",
    bgAccent: "#FFEBF0",
    Icon: TileBagIcon,
  },
];

export function FeatureTrio() {
  return (
    <section
      id="features"
      className="mx-auto w-full max-w-[1260px] px-4 py-10 sm:px-6 md:px-8 md:py-16"
    >
      <div className="grid grid-cols-1 gap-5 sm:gap-6 md:grid-cols-3">
        {FEATURES.map(({ title, body, image, alt, accent, bgAccent, Icon }) => (
          <article
            key={title}
            className="group rounded-[28px] bg-[#F6F6F6] p-5 transition-all duration-300 hover:-translate-y-1.5 hover:bg-[#EFEFEF] sm:p-6"
          >
            <div className="overflow-hidden rounded-[22px] bg-white p-4">
              <img
                src={image}
                alt={alt}
                className="mx-auto h-44 w-full object-contain brightness-[1.02] contrast-[1.03] mix-blend-multiply transition-transform duration-300 group-hover:scale-[1.04] sm:h-52"
              />
            </div>

            <div className="mt-5 flex items-center gap-2.5">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-xl transition-transform duration-300 group-hover:rotate-[-6deg] group-hover:scale-110"
                style={{ backgroundColor: bgAccent, color: accent }}
              >
                <Icon size={17} />
              </span>
              <h2
                className="text-xl font-bold tracking-tight text-[#111111]"
                style={{ fontVariationSettings: '"wght" 720, "ROND" 85' }}
              >
                {title}
              </h2>
            </div>

            <p className="mt-2 text-sm leading-relaxed text-[#555555] sm:text-[15px]">
              {body}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
