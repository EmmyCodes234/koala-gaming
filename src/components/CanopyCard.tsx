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

  return (
    <Link
      href="/canopy"
      className="group mb-4 flex items-center gap-4 rounded-[16px] border border-line bg-surface px-5 py-4 transition hover:bg-surface-2"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-emerald/10 text-emerald-ink">
        <LeafIcon size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-bold text-muted-2">The Canopy</div>
        <div className="mt-0.5 text-[14px] font-bold text-ink">
Rated 5-minute arena · every 2 hours
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className={`text-[11px] font-bold ${live ? "text-emerald-ink" : "text-muted-2"}`}>
          {live ? "Live now" : "Next"}
        </div>
        <div className="text-[12.5px] font-bold text-ink">
          {live ? "Enter" : event ? formatCanopyCountdown(event.startsInMs) : "Every 2h"}
        </div>
      </div>
    </Link>
  );
}
