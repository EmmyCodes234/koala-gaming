"use client";

import { badgeDefinition } from "@/lib/achievements";
import { BadgeArt } from "./BadgeArt";
import { FlairToken } from "./FlairIcons";

/**
 * Every badge renders as bespoke Koala scene art (BadgeArt). The founding
 * badge is identity, not achievement, so it keeps its separate flair token.
 */
export function BadgeMedal({
  badgeId,
  size = 40,
  className = "",
}: {
  badgeId: string | null | undefined;
  size?: number;
  className?: string;
}) {
  const badge = badgeDefinition(badgeId);
  if (!badge) return null;

  const inner =
    badge.id === "founding_player" ? (
      <FlairToken type="founding" size={size} className="shrink-0" />
    ) : (
      <BadgeArt badgeId={badge.id} size={size} className="shrink-0" />
    );

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-2 ${className}`}
      title={`${badge.name} — ${badge.description}`}
    >
      {inner}
    </span>
  );
}
