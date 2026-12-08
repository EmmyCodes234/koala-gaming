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

  return (
    <div
      className={`rounded-[16px] border border-gold/30 bg-surface p-4 shadow-card sm:px-5 ${className}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-gold/12 text-gold-ink">
            <TrophyTileIcon size={18} />
          </span>
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-gold-ink">Next up</div>
            <div className="mt-0.5 break-words text-[14px] font-bold text-ink">
              {item.line}
            </div>
            {item.moreCount > 0 && (
              <Link
                href="/tournaments"
                onClick={() => playTactileCue("tick")}
                className="mt-0.5 inline-block text-[11.5px] font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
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
