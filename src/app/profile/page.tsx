import type { Metadata } from "next";
import { ProfileClient } from "@/components/ProfileClient";

export const metadata: Metadata = {
  title: "Profile & Ratings",
  description: "View your Koala Scrabble ratings, stats, and account security settings.",
};

export default function ProfilePage() {
  return <ProfileClient />;
}
