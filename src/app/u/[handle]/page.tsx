import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { PlayerProfileView } from "@/components/PlayerProfileView";
import { getUserByHandle } from "@/server/authStore";
import { syncAchievements } from "@/server/badges";
import {
  computeUserStats,
  getPlayerActivitySnapshot,
  listUserGameHistory,
} from "@/server/gameStore";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}): Promise<Metadata> {
  const { handle } = await params;
  const user = await getUserByHandle(handle).catch(() => null);
  if (!user || user.isGuest || user.handle.toLowerCase().startsWith("guest_")) {
    return { title: "Player Profile" };
  }
  return {
    title: `${user.fullName} (@${user.handle})`,
    description: `${user.fullName}'s Koala Scrabble ratings (${user.ratings.cswRapid} CSW24 Rapid), career stats, and match history.`,
  };
}

export default async function PublicProfilePage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const user = await getUserByHandle(handle).catch(() => null);
  if (!user || user.isGuest || user.handle.toLowerCase().startsWith("guest_")) {
    notFound();
  }

  const [stats, history, activity] = await Promise.all([
    computeUserStats(user.id).catch(() => null),
    listUserGameHistory(user.id, 24).catch(() => []),
    getPlayerActivitySnapshot(user.id, user.online).catch(() => null),
  ]);

  // Award any badges this player already qualifies for, so veterans are
  // backfilled the first time their profile is opened.
  const achievements = await syncAchievements(user, stats).catch(
    () => user.achievements ?? [],
  );

  return (
    <AppShell active="profile">
      <PlayerProfileView
        profileUser={{ ...user, achievements }}
        stats={stats}
        history={history}
        initialActivity={activity}
      />
    </AppShell>
  );
}
