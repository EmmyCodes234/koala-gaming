import type { Metadata } from "next";
import { BotsClient } from "@/components/BotsClient";

export const metadata: Metadata = {
  title: "Play a Koala",
  description:
    "Challenge Pebble, Dozey, Bramble, Gumleaf, Dropbear or Santa Koalaus. Six house Scrabble bots from first-friendly to a genuine endgame test.",
};

export default function BotsPage() {
  return <BotsClient />;
}
