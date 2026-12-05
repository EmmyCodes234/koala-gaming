import type { Metadata } from "next";
import { AnalyzeWorkspaceClient } from "@/components/AnalyzeWorkspaceClient";

export const metadata: Metadata = {
  title: "GCG Analyzer & Study Room",
  description:
    "Import standard .gcg Scrabble games, compute full-match Ackee accuracy reports, and run 5-ply simulations and endgame solvers.",
};

export default function AnalyzePage() {
  return <AnalyzeWorkspaceClient />;
}
