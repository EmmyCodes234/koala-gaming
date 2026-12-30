import type { Metadata } from "next";
import { Suspense } from "react";
import { ClubsPageClient } from "@/components/clubs/ClubsPageClient";

export const metadata: Metadata = {
  title: "Clubs — Koala",
  description: "Find a Scrabble club, join your people, and play together on Koala.",
};

export default function ClubsPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-app" />}>
      <ClubsPageClient />
    </Suspense>
  );
}
