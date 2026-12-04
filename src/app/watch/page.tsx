import type { Metadata } from "next";
import { WatchClient } from "@/components/WatchClient";

export const metadata: Metadata = {
  title: "Watch live",
  description:
    "Spectate live Scrabble boards, human tables and non-stop Koala arena matches in real time.",
};

export default function WatchLobbyPage() {
  return <WatchClient />;
}
