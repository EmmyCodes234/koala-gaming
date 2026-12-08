import type { Metadata } from "next";
import { Suspense } from "react";
import { NoticeboardClient } from "@/components/tournaments/NoticeboardClient";

export const metadata: Metadata = {
  title: "Tournaments — Koala",
  description: "Clubroom Scrabble tournaments, rated arenas, and live rooms.",
};

export default function TournamentsPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-app" />}>
      <NoticeboardClient />
    </Suspense>
  );
}
