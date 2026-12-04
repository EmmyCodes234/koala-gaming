import type { Metadata } from "next";
import { Suspense } from "react";
import { SkeletonRoomShell } from "@/components/skeleton/Skeleton";
import { WatchRoomClient } from "@/components/WatchRoomClient";

export const metadata: Metadata = {
  title: "Watch Live",
  description: "Watch a live Scrabble match with crowd chat and post-game analysis on Koala.",
};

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
