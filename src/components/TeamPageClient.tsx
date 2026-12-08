"use client";

import Link from "next/link";
import { useState } from "react";
import { KoalaFooter } from "./KoalaFooter";
import { ArrowTileIcon, KoalaIcon } from "./ScrabbleIcons";

interface TeamMember {
  id: string;
  name: string;
  role: string;
  bio: string;
  photo: string;
  photoWrapClass?: string;
  photoClass: string;
  accentColor: string;
}

const FOUNDER: TeamMember = {
  id: "emmanuel",
  name: "Emmanuel Enyi",
  role: "Founder & engineering",
  bio: "Emmanuel builds Koala. He wanted a calm, fast place to play Scrabble online and run club tournaments, so he started building it himself—the engine, clocks, tournament rooms, and everything in between.",
  photo: "/team/emmanuel-enyi.jpg",
  photoClass: "object-cover object-center",
  accentColor: "#FFD200",
};

const TEAM_MEMBERS: TeamMember[] = [
  {
    id: "peter",
    name: "Peter Awonusi",
    role: "Product design & growth",
    bio: "Peter is a product design and discovery enthusiast who likes understanding how people actually behave and turning those insights into thoughtful product experiences. He takes an analytical approach to spotting problems, exploring user needs, and designing simple, user-centred solutions.",
    photo: "/team/peter-awonusi.jpg",
    photoClass: "object-cover object-[50%_18%]",
    accentColor: "#00C875",
  },
  {
    id: "piper",
    name: "Opeoluwa ‘Piper’ Omotayo",
    role: "Creative director & events manager",
    bio: "Popularly known as Piper, she is a Scrabble player, commentator, and creative media professional focused on telling the stories behind the game. Through content creation, tournament coverage, player interviews, and live commentary, she brings a fresh perspective to Scrabble media—and runs Scrabbleverse to spotlight the people, stories, and culture of Scrabble beyond the board.",
    photo: "/team/opeoluwa-omotayo.jpg",
    photoClass: "object-cover object-[50%_75%]",
    accentColor: "#FF1F5A",
  },
  {
    id: "kingsley",
    name: "Kingsley Marvel Omolaja",
    role: "Quality assurance (QA engineer)",
    bio: "From Osun State, Kingsley is a final-year Computer Science Education student at Benson Idahosa University in Benin, Edo State. He works as a junior account specialist at Scalerrs and tests Koala on his path toward becoming a qualified quality assurance manager.",
    photo: "/team/kingsley-omolaja.jpg",
    photoWrapClass: "scale-[1.28] origin-[56%_76%]",
    photoClass: "object-cover object-[50%_80%]",
    accentColor: "#0084FF",
  },
  {
    id: "paul",
    name: "Gbadegesin Paul Lanre",
    role: "Social media director",
    bio: "Known as Team Paul, he brings experience in Scrabble publicity and administration to Koala. A Nigerian tournament player himself, he manages social media for PANASA, serves on WESPA’s communications committee, and founded Word of the Day for anyone who has ever looked at a Scrabble board and asked, “What does that word mean?”",
    photo: "/team/paul-gbadegesin.jpg",
    photoClass: "object-cover object-[50%_22%]",
    accentColor: "#FF8A00",
  },
];

export function TeamPageClient() {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const handleHeroMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: ny * -8, y: nx * 8 });
  };

  return (
    <div className="min-h-screen bg-white text-[#111111] antialiased">
      {/* Top Bar — Allo rhythm matching LandingPageClient */}
      <header className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5 md:px-8">
        <Link
          href="/"
          className="inline-flex shrink-0 items-center gap-2 text-[24px] leading-none tracking-[-0.03em] text-[#111111] sm:text-[28px]"
          style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFD200] text-[#111111]">
            <KoalaIcon size={19} />
          </span>
          <span>Koala.</span>
        </Link>

        <nav className="flex items-center gap-3.5 sm:gap-5">
          <Link
            href="/tournaments"
            className="text-xs font-semibold whitespace-nowrap text-[#333333] transition hover:text-[#111111] sm:text-sm"
          >
            Tournaments
          </Link>
          <Link
            href="/team"
            aria-current="page"
            className="text-xs font-bold whitespace-nowrap text-[#111111] underline decoration-[#FFD200] decoration-2 underline-offset-4 sm:text-sm"
          >
            Team
          </Link>
          <Link
            href="/play"
            className="inline-flex items-center gap-2 rounded-full bg-[#111111] px-4 py-2 text-xs font-semibold whitespace-nowrap text-white transition hover:bg-[#2A2A2A] active:scale-[0.98] sm:px-5 sm:py-2.5 sm:text-sm"
          >
            <span>Play now</span>
            <ArrowTileIcon size={15} direction="right" />
          </Link>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto grid w-full max-w-[1160px] grid-cols-1 items-center gap-8 px-4 pt-8 pb-12 sm:px-6 md:grid-cols-12 md:gap-12 md:px-8 md:pt-12 md:pb-16">
          <div className="md:col-span-6">
            <h1
              className="text-balance text-[clamp(2.3rem,5vw,3.8rem)] leading-[1.03] tracking-[-0.03em] text-[#111111]"
              style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
            >
              The people behind Koala.
            </h1>

            <p className="mt-5 max-w-[44ch] text-pretty text-base leading-[1.6] text-[#222222] sm:text-[17.5px]">
              There are five of us working on Koala. We design, build, test, and cover Scrabble
              because we play it ourselves and care about how it feels online and at live events.
            </p>
          </div>

          <div
            className="md:col-span-6"
            onMouseMove={handleHeroMove}
            onMouseLeave={() => setTilt({ x: 0, y: 0 })}
          >
            <img
              src="/illustrations/team-crew-hero.jpg"
              alt="Koala mascot with headset beside a colorful Scrabble board"
              className="mx-auto w-full max-w-[500px] object-contain brightness-[1.02] contrast-[1.03] mix-blend-multiply transition-transform duration-200 ease-out"
              style={{
                transform: `perspective(900px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
              }}
            />
          </div>
        </section>

        {/* Featured Founder Card + 2x2 Clean Editorial Grid */}
        <section
          aria-label="Team profiles"
          className="mx-auto w-full max-w-[1160px] space-y-6 px-4 pb-12 sm:px-6 md:space-y-8 md:px-8 md:pb-16"
        >
          {/* Founder Spotlight */}
          <article className="group grid grid-cols-1 items-center gap-6 rounded-[32px] bg-[#F6F6F6] p-5 transition-colors duration-300 hover:bg-[#EFEFEF] sm:p-7 md:grid-cols-12 md:gap-10 md:p-8">
            <div className="overflow-hidden rounded-[24px] bg-white md:col-span-5">
              <div className="aspect-square w-full overflow-hidden bg-[#ECECEC]">
                <img
                  src={FOUNDER.photo}
                  alt={FOUNDER.name}
                  className={`h-full w-full ${FOUNDER.photoClass} transition-transform duration-300 group-hover:scale-[1.03]`}
                />
              </div>
            </div>

            <div className="md:col-span-7">
              <span
                aria-hidden="true"
                className="block h-1.5 w-10 rounded-full"
                style={{ backgroundColor: FOUNDER.accentColor }}
              />
              <h2
                className="mt-4 text-balance text-[26px] leading-tight font-bold tracking-[-0.02em] text-[#111111] sm:text-[30px]"
                style={{ fontVariationSettings: '"wght" 750, "ROND" 95' }}
              >
                {FOUNDER.name}
              </h2>
              <p className="mt-1 text-sm font-semibold text-[#666666] sm:text-[15px]">
                {FOUNDER.role}
              </p>
              <p className="mt-4 max-w-[48ch] text-pretty text-[15.5px] leading-[1.65] text-[#222222] sm:text-[16.5px]">
                {FOUNDER.bio}
              </p>
              <p className="mt-3 max-w-[48ch] text-pretty text-[15.5px] leading-[1.65] text-[#222222] sm:text-[16.5px]">
                He is an alum of the Canopy Accelerator by Founders Inc. in SF, and also built{" "}
                <a
                  href="https://direktorpro.xyz"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#111111] underline decoration-[#FFD200] decoration-2 underline-offset-2 hover:decoration-[#111111]"
                >
                  Direktor
                </a>
                ,{" "}
                <a
                  href="https://usesicario.xyz"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#111111] underline decoration-[#FFD200] decoration-2 underline-offset-2 hover:decoration-[#111111]"
                >
                  Sicario
                </a>
                , and Flik, a non-custodial payments infrastructure for crypto.
              </p>
            </div>
          </article>

          {/* 2x2 Team Grid — portrait aspect-[10/11] keeps faces and shoulders framed cleanly */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-8">
            {TEAM_MEMBERS.map((member) => (
              <article
                key={member.id}
                className="group flex flex-col rounded-[32px] bg-[#F6F6F6] p-5 transition-all duration-300 hover:-translate-y-1 hover:bg-[#EFEFEF] sm:p-7"
              >
                <div className="overflow-hidden rounded-[22px] bg-white">
                  <div className="aspect-[10/11] w-full overflow-hidden bg-[#ECECEC]">
                    <div className={`h-full w-full ${member.photoWrapClass ?? ""}`}>
                      <img
                        src={member.photo}
                        alt={member.name}
                        className={`h-full w-full ${member.photoClass} transition-transform duration-300 group-hover:scale-[1.03]`}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex-1">
                  <span
                    aria-hidden="true"
                    className="block h-1.5 w-9 rounded-full"
                    style={{ backgroundColor: member.accentColor }}
                  />
                  <h2
                    className="mt-4 text-balance text-[23px] leading-tight font-bold tracking-[-0.02em] text-[#111111] sm:text-[25px]"
                    style={{ fontVariationSettings: '"wght" 740, "ROND" 90' }}
                  >
                    {member.name}
                  </h2>
                  <p className="mt-1 text-sm font-semibold text-[#666666]">
                    {member.role}
                  </p>
                  <p className="mt-3.5 text-pretty text-[15px] leading-[1.65] text-[#2B2B2B] sm:text-[15.5px]">
                    {member.bio}
                  </p>
                </div>
              </article>
            ))}
          </div>

          {/* Allo Yellow Invitation Strip */}
          <div className="flex flex-col items-start justify-between gap-6 rounded-[32px] bg-[#FFD200] p-7 text-[#111111] sm:p-9 md:flex-row md:items-center">
            <div className="max-w-[52ch]">
              <h2
                className="text-balance text-[26px] leading-[1.1] tracking-[-0.025em] sm:text-[32px]"
                style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
              >
                Come play a game with us.
              </h2>
              <p className="mt-2.5 text-pretty text-[15px] leading-[1.6] text-[#222222] sm:text-[16px]">
                Play a quick match, jump into tonight’s club night, or tell us what broke so we
                can fix it.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <Link
                href="/play"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#111111] px-6 text-sm font-semibold whitespace-nowrap text-white transition hover:bg-[#2A2A2A] active:scale-[0.98]"
              >
                <span>Play now</span>
                <ArrowTileIcon size={15} direction="right" />
              </Link>
              <Link
                href="/tournaments"
                className="inline-flex min-h-[46px] items-center rounded-full bg-white px-6 text-sm font-semibold whitespace-nowrap text-[#111111] transition hover:bg-[#F5F5F5]"
              >
                Tournaments
              </Link>
            </div>
          </div>
        </section>
      </main>

      <KoalaFooter />
    </div>
  );
}
