"use client";

import { badgeDefinition } from "@/lib/achievements";
import { BadgeArt } from "./BadgeArt";
import { BadgeTip } from "./BadgeTip";
import { FlairToken } from "./FlairIcons";

/**
 * Every badge renders as bespoke Koala scene art (BadgeArt), wrapped in the
 * Woogles-style hover card (BadgeTip). The founding badge is identity, not
 * achievement, so it keeps its separate flair token — with the same card.
 */
export function BadgeMedal({
  badgeId,
  size = 40,
  className = "",
  earnedAt,
}: {
  badgeId: string | null | undefined;
  size?: number;
  className?: string;
  earnedAt?: number;
}) {
  const badge = badgeDefinition(badgeId);
  if (!badge) return null;

  const inner =
    badge.id === "founding_player" ? (
      <FlairToken type="founding" size={size} className="shrink-0" />
    ) : (
      <BadgeArt badgeId={badge.id} size={size} className="shrink-0" />
    );

  const footer = earnedAt
    ? `Earned ${new Date(earnedAt).toLocaleDateString(undefined, {
        month: "short",
        year: "numeric",
      })}`
    : badge.tooltipFooter;

  return (
    <BadgeTip
      title={badge.name}
      description={badge.description}
      footer={footer}
      icon={inner}
    >
      <span className={`inline-flex shrink-0 items-center ${className}`}>{inner}</span>
    </BadgeTip>
  );
}
