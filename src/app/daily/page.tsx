import type { Metadata } from "next";
import { ForgeClient } from "@/components/ForgeClient";

export const metadata: Metadata = {
  title: "The Forge Daily — Koala Endgame Puzzle",
  description:
    "A real endgame every day. Their rack is open, you play the sequence, and Ackee answers every move. Lose and watch the winning line on the board.",
};

export default function DailyPage() {
  return <ForgeClient initialMode="daily" />;
}
