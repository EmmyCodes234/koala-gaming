import type { Metadata } from "next";
import { TeamPageClient } from "@/components/TeamPageClient";

export const metadata: Metadata = {
  title: "Team — Koala.",
  description:
    "Meet the five humans building Koala: Emmanuel Enyi, Peter Awonusi, Opeoluwa 'Piper' Omotayo, Kingsley Marvel Omolaja, and Gbadegesin Paul Lanre.",
};

export default function TeamPage() {
  return <TeamPageClient />;
}
