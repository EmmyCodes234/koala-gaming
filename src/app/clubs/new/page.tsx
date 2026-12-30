import type { Metadata } from "next";
import { NewClubClient } from "@/components/clubs/NewClubClient";

export const metadata: Metadata = {
  title: "Create a club — Koala",
  description: "Start a club for your Scrabble people.",
};

export default function NewClubPage() {
  return <NewClubClient />;
}
