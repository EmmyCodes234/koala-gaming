import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeader } from "@/components/blog/MarketingHeader";
import { KoalaFooter } from "@/components/KoalaFooter";
import { ArrowTileIcon } from "@/components/ScrabbleIcons";

export const metadata: Metadata = {
  title: "Download Koala for Android",
  description:
    "Get Koala for Android: fast Scrabble games, Koala bots, clubs, tournaments and live boards on your phone.",
  alternates: { canonical: "/download" },
  openGraph: {
    title: "Download Koala for Android",
    description:
      "Fast Scrabble games, Koala bots, clubs, tournaments and live boards. Get Koala for Android.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Koala Scrabble" }],
  },
};

const APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL ??
  "https://github.com/EmmyCodes234/koala-gaming/releases/download/android-preview/koala.apk";

const STEPS = [
  {
    title: "Download the APK",
    body: "Tap the gold button below. The file is under 150 MB and downloads straight to your phone.",
  },
  {
    title: "Allow the install",
    body: "Android may ask you to allow installs from your browser or Files app. This only applies to this download.",
  },
  {
    title: "Open and install",
    body: "Open the downloaded koala.apk, tap Install, then open Koala and sign in — or play as a guest.",
  },
];

export default function DownloadPage() {
  return (
    <div className="min-h-screen bg-white text-[#111111] antialiased">
      <MarketingHeader active="download" />
      <main>
        <section className="mx-auto w-full max-w-[860px] px-4 pb-14 pt-8 sm:px-6 sm:pt-14 md:px-8">
          <div className="flex flex-col items-center text-center">
            <img
              src="/koala-app-icon.png"
              alt="Koala app icon"
              className="h-24 w-24 rounded-[26px] shadow-[0_18px_40px_rgba(17,17,17,0.16)] sm:h-28 sm:w-28"
            />
            <p className="mt-6 text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#8a5a00]">
              Android app
            </p>
            <h1
              className="mt-2 text-[clamp(2rem,5vw,3.4rem)] leading-[1.05] tracking-[-0.03em]"
              style={{ fontVariationSettings: '"wght" 760, "ROND" 95' }}
            >
              Get Koala for Android
            </h1>
            <p className="mt-4 max-w-[560px] text-base leading-relaxed text-[#333333] sm:text-[17px]">
              Fast Scrabble games against friends, smart Koala bots and ranked players — plus clubs,
              tournaments and live boards, all in your pocket. Android 7.0 or newer.
            </p>

            <a
              href={APK_URL}
              className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#FFD200] px-7 py-3.5 text-[15px] font-extrabold text-[#111111] shadow-[0_10px_24px_rgba(245,184,0,0.35)] transition hover:brightness-[1.03] active:scale-[0.98]"
            >
              <span>Download APK</span>
              <ArrowTileIcon size={16} direction="right" />
            </a>
            <p className="mt-3 text-[13px] text-[#6f675a]">
              Free · updates arrive automatically over the air after you install
            </p>
          </div>

          <div className="mt-14 grid gap-4 sm:grid-cols-3">
            {STEPS.map((step, i) => (
              <article
                key={step.title}
                className="rounded-2xl border border-[#eee5d3] bg-[#fbf9f4] p-5 text-left"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#111111] text-[13px] font-extrabold text-white">
                  {i + 1}
                </div>
                <h2 className="mt-3 text-[16px] font-extrabold tracking-[-0.01em]">{step.title}</h2>
                <p className="mt-1.5 text-[14px] leading-relaxed text-[#444444]">{step.body}</p>
              </article>
            ))}
          </div>

          <div className="mt-10 rounded-2xl border border-[#eee5d3] p-5 sm:p-6">
            <h2 className="text-[16px] font-extrabold">Good to know</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[14px] leading-relaxed text-[#444444]">
              <li>No Play Store account needed — Koala installs directly on your phone.</li>
              <li>Every update arrives over the air. Just reopen Koala; no re-download.</li>
              <li>Notifications are off until you turn them on in Settings → Notifications.</li>
              <li>Prefer your browser? Koala plays exactly the same at koalas.lol/play.</li>
            </ul>
            <Link
              href="/play"
              className="mt-5 inline-flex items-center gap-1.5 text-[14px] font-bold text-[#8a5a00] underline decoration-[#FFD200] decoration-2 underline-offset-4 hover:text-[#111111]"
            >
              <span>Play in your browser instead</span>
              <ArrowTileIcon size={14} direction="right" />
            </Link>
          </div>
        </section>
      </main>
      <KoalaFooter />
    </div>
  );
}
