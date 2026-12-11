"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { SantaStatus } from "@/server/santa";
import { PlayerAvatar } from "./PlayerAvatar";

/** Seasonal strip on the lobby, shown only through the event window. */
export function SantaCard() {
  const [status, setStatus] = useState<SantaStatus | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const day = new Date().toISOString().slice(0, 10);
    if (day < "2026-12-01" || day > "2026-12-25") return;
    setVisible(true);
    let active = true;
    void fetch("/api/santa/status", { cache: "no-store" })
      .then(async (res) => (res.ok ? ((await res.json()) as SantaStatus) : null))
      .then((data) => {
        if (active && data) setStatus(data);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  if (!visible) return null;

  const live = Boolean(status?.today?.liveGameId);
  const taken = Boolean(status?.today?.complete);
  const canStart = Boolean(status?.canStart);

  const badge = live ? "Series live" : taken ? "Door closed" : canStart ? "Door open" : "Opens 14 Dec";
  const badgeTone = live
    ? "bg-emerald/12 text-emerald-ink"
    : canStart
      ? "bg-gold/12 text-gold-ink"
      : "bg-wash text-muted";

  const copy = live
    ? "Your series is waiting to be resumed."
    : taken
      ? "Come back tomorrow for the next door."
      : "One series a day. First to three, five minutes a side, unrated.";

  return (
    <Link
      href="/santa"
      className="group mb-4 block rounded-[16px] border border-line bg-surface p-4 transition hover:bg-surface-2 sm:p-5"
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
        <PlayerAvatar src="/avatars/bot-santa.png" name="Santa Koalaus" size={40} />

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[14px] font-bold text-ink">Santa&apos;s Twelve Doors</span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeTone}`}>
              {badge}
            </span>
          </div>
          <p className="mt-1 text-[12px] leading-snug text-muted">{copy}</p>
        </div>

        <span className="koala-btn-amber col-span-2 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-[10px] px-4 text-[12.5px] font-extrabold sm:col-span-1 sm:w-auto">
          {live ? "Resume" : canStart ? "Face Santa" : "View doors"}
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="transition group-hover:translate-x-0.5"
          >
            <path
              d="M5 12h13M13 6l6 6-6 6"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>
    </Link>
  );
}
