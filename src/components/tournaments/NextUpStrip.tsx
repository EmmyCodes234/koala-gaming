"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { NextUpItem } from "@/lib/tournaments";
import { playTactileCue } from "@/lib/soundEffects";
import { TrophyTileIcon } from "../ScrabbleIcons";

export function NextUpStrip({
  initialItem,
  className = "",
}: {
  initialItem?: NextUpItem | null;
  className?: string;
}) {
  const [item, setItem] = useState<NextUpItem | null>(initialItem ?? null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/tournaments/next-up", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { nextUp?: NextUpItem | null };
      if (data.nextUp !== undefined) setItem(data.nextUp);
    } catch {
      // Keep last known state.
    }
  }, []);

  useEffect(() => {
    if (initialItem !== undefined) {
      setItem(initialItem);
      return;
    }
    void load();
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [initialItem, load]);

  if (!item) return null;

  const eyebrow =
    item.eyebrow ??
    (item.urgency >= 95
      ? "Live now"
      : item.urgency >= 90
        ? "Your move"
        : item.urgency >= 70
          ? "Result filed"
          : item.urgency >= 60
            ? "Round in progress"
            : item.urgency >= 40
              ? "You're entered"
              : "Update");
  const isLiveNow = item.urgency >= 90;

  return (
    <div
      className={`tournament-hero relative overflow-hidden rounded-[16px] border border-white/10 p-4 text-[#f5f3ee] shadow-card sm:px-5 ${className}`}
    >
      <div className="tournament-hero-grid pointer-events-none absolute inset-0" />
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-[#f5b800]/15 text-[#f5c642]">
            <TrophyTileIcon size={18} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-bold text-[#f5c642]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${isLiveNow ? "animate-live-breath bg-[#4ee2a4]" : "bg-[#f5c642]"}`}
              />
              <span>{eyebrow}</span>
            </div>
            <div className="mt-0.5 break-words text-[14.5px] font-bold text-[#f5f3ee]">
              {item.line}
            </div>
            {item.moreCount > 0 && (
              <Link
                href="/tournaments"
                onClick={() => playTactileCue("tick")}
                className="mt-0.5 inline-block text-[11.5px] font-semibold text-[#d8d3c8]/75 underline-offset-2 hover:text-[#f5f3ee] hover:underline"
              >
                {item.moreCount} more event{item.moreCount === 1 ? "" : "s"}
              </Link>
            )}
          </div>
        </div>
        <Link
          href={item.href}
          onClick={() => playTactileCue("tile")}
          className="koala-btn-amber inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] px-5 text-[13px] font-extrabold whitespace-nowrap"
        >
          {item.ctaLabel}
        </Link>
      </div>
    </div>
  );
}
