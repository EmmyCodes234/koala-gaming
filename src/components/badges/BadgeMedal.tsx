"use client";

import { useId } from "react";
import {
  badgeDefinition,
  type BadgeDefinition,
  type BadgeRarity,
  type BadgeSymbol,
} from "@/lib/achievements";
import { FlairToken } from "./FlairIcons";

const PALETTES: Record<
  BadgeRarity,
  { deep: string; mid: string; light: string; ink: string; glow: string }
> = {
  legendary: {
    deep: "#6B4A00",
    mid: "#F5B800",
    light: "#FFE27A",
    ink: "#2B1B00",
    glow: "#FFD24A",
  },
  epic: {
    deep: "#3E4C5A",
    mid: "#AFC2D2",
    light: "#E8F0F6",
    ink: "#15212B",
    glow: "#C9D9E6",
  },
  rare: {
    deep: "#5A3420",
    mid: "#C98B5A",
    light: "#F0C9A8",
    ink: "#2B1608",
    glow: "#E0A87A",
  },
  uncommon: {
    deep: "#1F4F6E",
    mid: "#5E9CC6",
    light: "#B9D9EE",
    ink: "#0B2638",
    glow: "#8FC6E8",
  },
  common: {
    deep: "#17543D",
    mid: "#2FA875",
    light: "#9BE7C4",
    ink: "#061F16",
    glow: "#6AD1A3",
  },
};

function SymbolMark({
  symbol,
  color,
}: {
  symbol: BadgeSymbol;
  color: string;
}) {
  if (symbol === "crown") {
    return (
      <g fill={color}>
        <path d="M18 37 22 25l6 8 4-12 4 12 6-8 4 12H18Z" />
        <rect x="18" y="39" width="28" height="3.2" rx="1.4" />
      </g>
    );
  }
  if (symbol === "leaf") {
    return (
      <g fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M42 21c-9.5.4-16.4 4.9-16.4 12.2 0 3 2 5.5 4.7 6.8C37.6 38.9 42 32.4 42 21Z" />
        <path d="M24 42c2.7-7 7-10.7 13-13.2" />
      </g>
    );
  }
  if (symbol === "flame") {
    return (
      <path
        d="M32 16c2 5 8 7.6 8 15.2 0 5.7-3.6 10.8-8 13.8-4.4-3-8-8.1-8-13.8 0-3.8 1.8-6.6 4-9.2.6 3.2 2 4.7 4 6.4-.3-4.6.3-8 0-12.4Z"
        fill={color}
      />
    );
  }
  if (symbol === "laurel") {
    return (
      <g fill="none" stroke={color} strokeWidth="2" strokeLinecap="round">
        <path d="M22 43c-4-5-4-13 0-19" />
        <path d="M42 43c4-5 4-13 0-19" />
        <path d="M24 39c-3-1-5-3-6-6M24 33c-3-1-5-3-6-6M24 27c-2-1-3-3-4-5" />
        <path d="M40 39c3-1 5-3 6-6M40 33c3-1 5-3 6-6M40 27c2-1 3-3 4-5" />
        <circle cx="32" cy="32" r="4.4" fill={color} stroke="none" />
      </g>
    );
  }
  if (symbol === "tile") {
    return (
      <g>
        <rect
          x="19.5"
          y="19.5"
          width="25"
          height="25"
          rx="5"
          fill="none"
          stroke={color}
          strokeWidth="2.4"
        />
        <path d="M27 39h10" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="38.5" cy="37.5" r="2.1" fill={color} />
      </g>
    );
  }
  if (symbol === "bolt") {
    return (
      <path
        d="M35.5 15 22.5 34.5h7.6L27 49l13-20h-7.6l3.1-14Z"
        fill={color}
        stroke={color}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    );
  }
  if (symbol === "compass") {
    return (
      <g>
        <circle cx="32" cy="32" r="13.5" fill="none" stroke={color} strokeWidth="2.2" />
        <path d="M39 25 34.2 34.2 25 39l4.8-9.2L39 25Z" fill={color} />
      </g>
    );
  }
  if (symbol === "target") {
    return (
      <g>
        <circle cx="32" cy="32" r="14" fill="none" stroke={color} strokeWidth="2.2" />
        <circle cx="32" cy="32" r="7.6" fill="none" stroke={color} strokeWidth="2.2" />
        <circle cx="32" cy="32" r="3" fill={color} />
      </g>
    );
  }
  return (
    <path
      d="m32 17 4.1 8.4 9.2 1.3-6.7 6.5 1.6 9.2-8.2-4.3-8.2 4.3 1.6-9.2-6.7-6.5 9.2-1.3L32 17Z"
      fill={color}
    />
  );
}

export function BadgeMedal({
  badgeId,
  size = 40,
  className = "",
}: {
  badgeId: string | null | undefined;
  size?: number;
  className?: string;
}) {
  const badge: BadgeDefinition | null = badgeDefinition(badgeId);
  const uid = useId().replace(/:/g, "");
  if (!badge) return null;
  // Founding Player is a flair, not a medal: bespoke token art everywhere
  // the badge is rendered (HUD, profile header, badge wall, detail panel).
  if (badge.id === "founding_player") {
    return (
      <span
        className={`inline-flex shrink-0 items-center gap-2 ${className}`}
        title={`${badge.name} — ${badge.description}`}
      >
        <FlairToken type="founding" size={size} className="shrink-0" />
      </span>
    );
  }
  const palette = PALETTES[badge.rarity];
  const discId = `disc-${uid}`;
  const shieldId = `shield-${uid}`;
  const ribbonId = `ribbon-${uid}`;
  const isTrophy = badge.kind === "trophy";

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-2 ${className}`}
      title={`${badge.name} — ${badge.description}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        role="img"
        aria-label={`${badge.name}. ${badge.description}`}
        className="shrink-0"
      >
        <defs>
          <linearGradient id={discId} x1="18" y1="12" x2="46" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.light} />
            <stop offset="55%" stopColor={palette.mid} />
            <stop offset="100%" stopColor={palette.deep} />
          </linearGradient>
          <linearGradient id={shieldId} x1="20" y1="10" x2="44" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.light} />
            <stop offset="60%" stopColor={palette.mid} />
            <stop offset="100%" stopColor={palette.deep} />
          </linearGradient>
          <linearGradient id={ribbonId} x1="20" y1="8" x2="44" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.mid} />
            <stop offset="100%" stopColor={palette.deep} />
          </linearGradient>
        </defs>

        {isTrophy ? (
          <>
            <path d="M21 10 28 23l-6 4-8-12 7-5Z" fill={`url(#${ribbonId})`} opacity="0.95" />
            <path d="M43 10 36 23l6 4 8-12-7-5Z" fill={`url(#${ribbonId})`} opacity="0.95" />
            {Array.from({ length: 12 }).map((_, index) => {
              const angle = (index * Math.PI) / 6;
              const cx = 32 + Math.cos(angle) * 27;
              const cy = 34 + Math.sin(angle) * 27;
              return (
                <circle
                  key={index}
                  cx={cx}
                  cy={cy}
                  r={index % 3 === 0 ? 2.4 : 1.7}
                  fill={palette.mid}
                  opacity="0.9"
                />
              );
            })}
            <circle cx="32" cy="34" r="25.5" fill={palette.deep} />
            <circle cx="32" cy="34" r="23" fill={`url(#${discId})`} />
            <circle cx="32" cy="34" r="18.6" fill="none" stroke={palette.deep} strokeOpacity="0.38" strokeWidth="1.2" />
            <g transform="translate(0 2)">
              <SymbolMark symbol={badge.symbol} color={palette.ink} />
            </g>
            <ellipse cx="23.5" cy="21" rx="8.5" ry="4.6" fill="white" opacity="0.2" transform="rotate(-32 23.5 21)" />
          </>
        ) : (
          <>
            <path
              d="M32 5.5 52.5 13v17.2c0 14.4-8.7 24.9-20.5 29.3C20.2 55.1 11.5 44.6 11.5 30.2V13L32 5.5Z"
              fill={palette.deep}
            />
            <path
              d="M32 9.5 48.5 15.6v14.6c0 12.2-7 21-16.5 25-9.5-4-16.5-12.8-16.5-25V15.6L32 9.5Z"
              fill={`url(#${shieldId})`}
            />
            <path
              d="M32 14 44.5 18.6v11.6c0 9.4-5.2 16.4-12.5 19.8-7.3-3.4-12.5-10.4-12.5-19.8V18.6L32 14Z"
              fill="none"
              stroke={palette.deep}
              strokeOpacity="0.4"
              strokeWidth="1.2"
            />
            <g transform="translate(0 0)">
              <SymbolMark symbol={badge.symbol} color={palette.ink} />
            </g>
            <ellipse cx="23" cy="21" rx="7" ry="3.8" fill="white" opacity="0.18" transform="rotate(-32 23 21)" />
          </>
        )}
      </svg>
    </span>
  );
}
