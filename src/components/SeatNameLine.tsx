"use client";

import type { ReactNode } from "react";
import { BadgeMedal } from "./badges/BadgeMedal";
import { FoundingBadge } from "./badges/FoundingBadge";
import { CountryFlag } from "./CountryFlag";

/**
 * One player's name line at the board: name, country flag, and highest badge.
 * Shared by the play and watch HUDs so both stay identical.
 */
export function SeatNameLine({
  name,
  countryCode,
  highestBadgeId,
  flagSize = 12,
  badgeSize = 15,
  flagClassName = "ml-1 inline-block align-middle",
  badgeClassName = "ml-1 align-middle",
  isFoundingPlayer = false,
  trailing,
  onNameClick,
}: {
  name: string;
  countryCode?: string;
  highestBadgeId?: string;
  flagSize?: number;
  badgeSize?: number;
  flagClassName?: string;
  badgeClassName?: string;
  /** Renders the founding-player medal beside the highest trophy. */
  isFoundingPlayer?: boolean;
  trailing?: ReactNode;
  /** Opens the player card. Omit for bots and guests. */
  onNameClick?: () => void;
}) {
  return (
    <>
      {onNameClick ? (
        <button
          type="button"
          onClick={onNameClick}
          title={`View ${name}'s profile`}
          className="break-words text-left underline-offset-2 transition hover:text-gold-ink hover:underline focus-visible:rounded-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          {name}
        </button>
      ) : (
        <span className="break-words">{name}</span>
      )}
      <CountryFlag code={countryCode} size={flagSize} className={flagClassName} />
      <BadgeMedal badgeId={highestBadgeId} size={badgeSize} className={badgeClassName} />
      {isFoundingPlayer ? (
        <FoundingBadge size={badgeSize + 2} onClick={onNameClick} />
      ) : null}
      {trailing}
    </>
  );
}
