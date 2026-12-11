import type { Metadata } from "next";
import { BotsClient } from "@/components/BotsClient";

export const metadata: Metadata = {
  title: "Play a Koala",
  description:
    "Challenge Dozey, Bramble, Gumleaf, Dropbear or Santa Koalaus. Five house Scrabble bots from friendly club play to a genuine endgame test.",
};

export default function BotsPage() {
  return <BotsClient />;
}
