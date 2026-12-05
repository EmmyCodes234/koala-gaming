import type { Metadata } from "next";
import { DailyClient } from "@/components/DailyClient";

export const metadata: Metadata = {
  title: "Daily Koala Puzzle",
  description:
    "Solve today's curated CSW24 Scrabble puzzle in 5 tries, compare your play against Ackee engine equity, and build a daily streak.",
};

export default function DailyPage() {
  return <DailyClient />;
}
