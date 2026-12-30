import type { Metadata } from "next";
import { ClubRoomClient } from "@/components/clubs/ClubRoomClient";

export const metadata: Metadata = {
  title: "Club — Koala",
  description: "A Koala club room.",
};

export default async function ClubPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ClubRoomClient slug={slug} />;
}
