"use client";

import type { ReactNode } from "react";
import { BadgeMedal } from "./badges/BadgeMedal";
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
  trailing,
}: {
  name: string;
  countryCode?: string;
  highestBadgeId?: string;
  flagSize?: number;
  badgeSize?: number;
  flagClassName?: string;
  badgeClassName?: string;
  trailing?: ReactNode;
}) {
  return (
    <>
      <span className="break-words">{name}</span>
      <CountryFlag code={countryCode} size={flagSize} className={flagClassName} />
      <BadgeMedal badgeId={highestBadgeId} size={badgeSize} className={badgeClassName} />
      {trailing}
    </>
  );
}
