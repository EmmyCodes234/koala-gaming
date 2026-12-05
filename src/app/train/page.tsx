import type { Metadata } from "next";
import { ForgeClient } from "@/components/ForgeClient";

export const metadata: Metadata = {
  title: "The Forge — Koala Endgame Practice",
  description:
    "Practice real endgames with the opponent's rack open. Play the winning sequence against Ackee and watch the exact line when the game ends.",
};

export default function TrainPage() {
  return <ForgeClient initialMode="practice" />;
}
