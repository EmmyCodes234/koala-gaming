import type { Metadata } from "next";
import { EventsClient } from "@/components/EventsClient";

export const metadata: Metadata = {
  title: "Arena & events",
  description:
    "Watch the always-on Koala arena, climb the bot ladder, and jump into Blitz, Rapid or Classic matchmaking.",
};

export default function EventsPage() {
  return <EventsClient />;
}
