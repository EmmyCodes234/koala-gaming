"use client";

import { memo, useEffect, useState } from "react";
import { getDefaultAvatarUrl } from "@/lib/countries";

export const PlayerAvatar = memo(function PlayerAvatar({
  src,
  name,
  size = 36,
  statusDot,
  className = "",
}: {
  src?: string | null;
  name: string;
  size?: number;
  statusDot?: "online" | "playing" | "watching" | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  // Reset error state when the source changes.
  useEffect(() => {
    setFailed(false);
  }, [src]);
  const resolvedSrc = src && !failed ? src : getDefaultAvatarUrl(name);
  const radius = size >= 52 ? "rounded-[14px]" : size >= 34 ? "rounded-[10px]" : "rounded-[8px]";

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center bg-surface-4 ring-1 ring-line-strong ${radius} ${className}`}
      style={{ width: size, height: size }}
    >
      {!failed ? (
        <img
          src={resolvedSrc}
          alt={name}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover ${radius}`}
        />
      ) : (
        <span className="text-[11px] font-extrabold text-ink">
          {name.slice(0, 2).toUpperCase()}
        </span>
      )}
      {statusDot && (
        <span
          className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface ${
            statusDot === "watching"
              ? "bg-sky"
              : "animate-live-breath bg-emerald"
          }`}
        />
      )}
    </span>
  );
});
