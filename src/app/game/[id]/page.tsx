import type { Metadata } from "next";
import { Suspense } from "react";
import { PlayerRoomClient } from "@/components/PlayerRoomClient";
import { SkeletonRoomShell } from "@/components/skeleton/Skeleton";

export const metadata: Metadata = {
  title: "Match Board",
  description: "Live Scrabble match board on Koala.",
};

export default async function GamePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<SkeletonRoomShell />}>
      <PlayerRoomClient gameId={id} />
    </Suspense>
  );
}
