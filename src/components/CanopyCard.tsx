"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatCanopyCountdown, type CanopyEvent } from "@/lib/canopy";
import { LeafIcon } from "./canopy/CanopyBits";

export function CanopyCard() {
  const [event, setEvent] = useState<CanopyEvent | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/canopy?summary=1", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { event?: CanopyEvent };
        if (active && data.event) setEvent(data.event);
      } catch {
        // Keep the last known state.
      }
    };
    void load();
    const id = setInterval(() => void load(), 60_000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  const live = event?.live ?? false;
  const status = live
    ? "Live now"
    : event
      ? `Starts in ${formatCanopyCountdown(event.startsInMs)}`
      : "Every 2 hours";

  return (
    <Link
      href="/tournaments/canopy"
      className="group mb-4 block rounded-[16px] border border-line bg-surface p-4 transition hover:bg-surface-2 sm:p-5"
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-emerald/10 text-emerald-ink">
          <LeafIcon size={20} />
        </span>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[14px] font-bold text-ink">The Canopy</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                live ? "bg-emerald/12 text-emerald-ink" : "bg-wash text-muted"
              }`}
            >
              {status}
            </span>
          </div>
          <p className="mt-1 text-[12px] leading-snug text-muted">
            5-minute games. Most wins takes first.
          </p>
        </div>

        <span className="koala-btn-emerald col-span-2 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-[10px] px-4 text-[12.5px] font-extrabold sm:col-span-1 sm:w-auto">
          {live ? "Play now" : "Join lobby"}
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
