// Player flair row (web SeatNameLine/RosterRow parity): founding token,
// highest trophy, and — on roster surfaces — the top patron (sponsor) badge.
import React, { useMemo } from 'react';
import { View } from 'react-native';
import { BadgeArt } from '@/components/BadgeArt';
import { BADGES, sanitizeAchievements, type UserAchievement } from '@/lib/badgeCatalog';

export function PlayerFlair({
  isFoundingPlayer,
  highestBadgeId,
  achievements,
  badgeSize = 15,
  foundingSize,
  showPatron = false,
}: {
  isFoundingPlayer?: boolean;
  highestBadgeId?: string;
  achievements?: UserAchievement[];
  badgeSize?: number;
  foundingSize?: number;
  showPatron?: boolean;
}) {
  const patron = useMemo(() => {
    if (!showPatron || !achievements?.length) return null;
    return sanitizeAchievements(achievements)
      .filter((a) => BADGES[a.badgeId]?.family === 'patrons')
      .sort((a, b) => (BADGES[b.badgeId]?.priority ?? 0) - (BADGES[a.badgeId]?.priority ?? 0))[0] ?? null;
  }, [achievements, showPatron]);

  const hasAny = isFoundingPlayer || highestBadgeId || (showPatron && patron);
  if (!hasAny) return null;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 0 }}>
      {isFoundingPlayer ? <BadgeArt badgeId="founding_player" size={foundingSize ?? badgeSize + 2} /> : null}
      {highestBadgeId ? <BadgeArt badgeId={highestBadgeId} size={badgeSize} /> : null}
      {showPatron && patron && patron.badgeId !== highestBadgeId ? (
        <BadgeArt badgeId={patron.badgeId} size={badgeSize} />
      ) : null}
    </View>
  );
}
