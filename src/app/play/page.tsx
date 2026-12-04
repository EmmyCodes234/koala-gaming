import type { Metadata } from "next";
import { Suspense } from "react";
import { LobbyClient } from "@/components/LobbyClient";

export const metadata: Metadata = {
  title: "Lobby",
  description: "Challenge open Scrabble tables, play Koala bots, or watch live matches.",
};

export default function PlayPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <LobbyClient />
    </Suspense>
  );
}
