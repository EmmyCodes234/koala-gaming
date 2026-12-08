import type { Metadata } from "next";
import { Suspense } from "react";
import { WaitingRoomClient } from "@/components/tournaments/WaitingRoomClient";

export const metadata: Metadata = {
  title: "Waiting Room — Koala Tournaments",
  description: "Take your seat at the table and start the deal.",
};

export default async function WaitingRoomPage({
  params,
}: {
  params: Promise<{ slug: string; n: string }>;
}) {
  const { slug, n } = await params;
  const tableNumber = Number(n);
  return (
    <Suspense fallback={<div className="min-h-dvh bg-app" />}>
      <WaitingRoomClient
        slug={slug}
        tableNumber={Number.isFinite(tableNumber) && tableNumber >= 1 ? tableNumber : 1}
      />
    </Suspense>
  );
}
