import type { Metadata } from "next";
import { Suspense } from "react";
import { PreflightSettingsClient } from "@/components/tournaments/PreflightSettingsClient";

export const metadata: Metadata = {
  title: "Preflight Settings — Koala Tournaments",
  description: "Pre-event settings and lock states.",
};

export default async function TournamentSettingsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense fallback={<div className="min-h-dvh bg-app" />}>
      <PreflightSettingsClient slug={slug} />
    </Suspense>
  );
}
