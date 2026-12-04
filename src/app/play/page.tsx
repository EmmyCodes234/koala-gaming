import type { Metadata } from "next";
import { Suspense } from "react";
import { LobbyClient } from "@/components/LobbyClient";

export const metadata: Metadata = {
  title: "Play",
  description: "Start a quick Scrabble match, open a table, invite a friend or challenge a Koala.",
};

export default function PlayPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#2B2926]" />}>
      <LobbyClient />
    </Suspense>
  );
}
