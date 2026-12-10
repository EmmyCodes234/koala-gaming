"use client";

import Link from "next/link";
import type { ClientGameView } from "@/server/gameStore";
import { PlayerAvatar } from "./PlayerAvatar";

type Viewer = NonNullable<ClientGameView["activeViewers"]>[number];

function firstName(name: string): string {
  return name.split(" ")[0] || name;
}

export function WatchingNow({
  viewers,
  count,
  compact = false,
  className = "",
}: {
  viewers: Viewer[] | undefined;
  count: number;
  compact?: boolean;
  className?: string;
}) {
  if (!viewers || viewers.length === 0) return null;
  const extra = Math.max(0, count - viewers.length);

  if (compact) {
    const named = viewers
      .slice(0, 2)
      .map((viewer) => `@${viewer.handle}`)
      .join(", ");
    return (
      <div
        className={`flex items-center gap-2 text-[11px] font-semibold text-muted ${className}`}
      >
        <span className="text-[10px] font-bold tracking-[0.14em] uppercase">Watching</span>
        <div className="flex -space-x-1.5">
          {viewers.slice(0, 4).map((viewer) => (
            <PlayerAvatar
              key={viewer.handle}
              src={viewer.avatarUrl}
              name={viewer.name}
              size={18}
              className="ring-2 ring-surface"
            />
          ))}
        </div>
        <span className="min-w-0 truncate">
          {named}
          {count > 2 ? ` +${count - 2}` : ""}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`shrink-0 rounded-[16px] border border-line bg-surface px-4 py-3 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold tracking-[0.14em] text-muted uppercase">
          Watching
        </span>
        <span className="text-[11px] font-semibold tabular-nums text-muted-2">{count}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {viewers.map((viewer) => (
          <Link
            key={viewer.handle}
            href={`/u/${viewer.handle}`}
            className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-rail py-0.5 pr-2.5 pl-0.5 transition hover:border-line-strong hover:bg-surface-3"
          >
            <PlayerAvatar src={viewer.avatarUrl} name={viewer.name} size={20} />
            <span className="max-w-[110px] truncate text-[11px] font-bold text-ink">
              {firstName(viewer.name)}
            </span>
          </Link>
        ))}
        {extra > 0 ? (
          <span className="inline-flex items-center text-[10.5px] font-semibold text-muted">
            +{extra}
          </span>
        ) : null}
      </div>
    </div>
  );
}
