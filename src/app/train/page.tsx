import type { Metadata } from "next";
import { TrainClient } from "@/components/TrainClient";

export const metadata: Metadata = {
  title: "The Forge — Koala Endgame Training",
  description:
    "Read real endgames with the opponent's rack hidden. Four plays, one still wins, and Koala proves the line after every answer.",
};

export default function TrainPage() {
  return <TrainClient />;
}
