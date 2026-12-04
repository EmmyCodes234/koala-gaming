import type { Metadata } from "next";
import { Suspense } from "react";
import { PlayerRoomClient } from "@/components/PlayerRoomClient";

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
    <Suspense fallback={<div className="p-8 text-center">Loading…</div>}>
      <PlayerRoomClient gameId={id} />
    </Suspense>
  );
}
