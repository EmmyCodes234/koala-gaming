import type { Metadata } from "next";
import { RanksClient } from "@/components/RanksClient";

export const metadata: Metadata = {
  title: "Ranks — Koala Clubhouse Ratings",
  description:
    "See the clubhouse rankings by rating category and your own Forge puzzle rating.",
};

export default function RanksPage() {
  return <RanksClient />;
}
