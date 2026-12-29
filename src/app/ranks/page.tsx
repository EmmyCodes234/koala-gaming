import type { Metadata } from "next";
import { RanksClient } from "@/components/RanksClient";

export const metadata: Metadata = {
  title: "Ranks — Koala Clubhouse Ratings",
  description:
    "See the clubhouse rankings by rating category. Recently active members only.",
};

export default async function RanksPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const params = await searchParams;
  return <RanksClient initialScope={params.scope === "forge" ? "forge" : "club"} />;
}
