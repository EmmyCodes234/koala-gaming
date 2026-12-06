import type { Metadata } from "next";
import { AnalyzeWorkspaceClient } from "@/components/AnalyzeWorkspaceClient";

export const metadata: Metadata = {
  title: "Ackee Lab — GCG Study & Review",
  description:
    "Import a finished .gcg game to review every turn, Ackee accuracy, the best plays, and endgame lines.",
};

export default function AnalyzePage() {
  return <AnalyzeWorkspaceClient />;
}
