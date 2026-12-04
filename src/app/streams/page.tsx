import type { Metadata } from "next";
import { StreamsClient } from "@/components/StreamsClient";

export const metadata: Metadata = {
  title: "Streams",
  description: "Live Koala Scrabble streams and player broadcasts — coming soon.",
};

export default function StreamsPage() {
  return <StreamsClient />;
}
