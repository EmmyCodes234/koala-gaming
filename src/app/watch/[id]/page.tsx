import type { Metadata } from "next";
import { Suspense } from "react";
import { SkeletonRoomShell } from "@/components/skeleton/Skeleton";
import { WatchRoomClient } from "@/components/WatchRoomClient";
import { formatCompactFormatTag } from "@/lib/gameFormat";
import { getStoredGameById } from "@/server/gameStore";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  try {
    const game = await getStoredGameById(id);
    if (!game) {
      return {
        title: "Watch Live",
        description: "Watch a live Scrabble match with crowd chat and post-game analysis on Koala.",
      };
    }
    const format = formatCompactFormatTag({
      dictionary: game.dictionary,
      minutesPerSide: game.minutesPerSide,
      overtimeMaxSec: game.overtimeMaxSec,
    });
    const scorePart = `${game.playerOne.name} (${game.playerOne.score}) vs ${game.playerTwo.name} (${game.playerTwo.score})`;
    const title =
      game.status === "done"
        ? `${scorePart} · Replay & Analyze`
        : `${scorePart} · Live Match`;
    const description =
      game.status === "done"
        ? `Replay ${scorePart} (${format}) move by move with Ackee on Koala.${game.endReason ? ` ${game.endReason}` : ""}`
        : `Watch ${scorePart} (${format}) live with crowd chat on Koala.`;

    return {
      title,
      description,
      openGraph: {
        title: `${title} · Koala.`,
        description,
      },
      twitter: {
        card: "summary_large_image",
        title: `${title} · Koala.`,
        description,
      },
    };
  } catch {
    return {
      title: "Watch Live",
      description: "Watch a live Scrabble match with crowd chat and post-game analysis on Koala.",
    };
  }
}

export default async function WatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<SkeletonRoomShell />}>
      <WatchRoomClient gameId={id} />
    </Suspense>
  );
}
