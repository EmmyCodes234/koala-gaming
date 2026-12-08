import type { Metadata } from "next";
import { Suspense } from "react";
import { NoticeboardClient } from "@/components/tournaments/NoticeboardClient";

export const metadata: Metadata = {
  title: "Set the table — Koala Tournaments",
  description: "Create and publish a clubroom Scrabble tournament in one sheet.",
};

export default function NewTournamentPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-app" />}>
      <NoticeboardClient initialCreateOpen />
    </Suspense>
  );
}
