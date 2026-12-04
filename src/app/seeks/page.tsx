import type { Metadata } from "next";
import { SeeksClient } from "@/components/SeeksClient";

export const metadata: Metadata = {
  title: "Seeks",
  description:
    "Browse open Scrabble tables and direct handle challenges, then accept a seek or publish your own match settings.",
};

export default function SeeksPage() {
  return <SeeksClient />;
}
