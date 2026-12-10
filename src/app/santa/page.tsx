import type { Metadata } from "next";
import { SantaClient } from "@/components/SantaClient";
import { getCurrentUser } from "@/server/httpAuth";
import { getSantaStatus, guestSantaStatus } from "@/server/santa";

export const metadata: Metadata = {
  title: "Santa's Twelve Doors",
  description:
    "One series a day from 14 to 25 December. First to three, five minutes a side, unrated. Take a door from Santa.",
};

export default async function SantaPage() {
  const user = await getCurrentUser();
  const status = user ? await getSantaStatus(user) : guestSantaStatus();
  return <SantaClient status={status} signedIn={Boolean(user)} />;
}
