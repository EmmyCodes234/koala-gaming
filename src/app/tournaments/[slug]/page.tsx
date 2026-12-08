import type { Metadata } from "next";
import { Suspense } from "react";
import { TournamentRoomClient } from "@/components/tournaments/TournamentRoomClient";

export const metadata: Metadata = {
  title: "Tournament Room — Koala",
  description: "Live tables, score slips, standings, and room feed.",
};

export default async function TournamentRoomPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense fallback={<div className="min-h-dvh bg-app" />}>
      <TournamentRoomClient slug={slug} />
    </Suspense>
  );
}
