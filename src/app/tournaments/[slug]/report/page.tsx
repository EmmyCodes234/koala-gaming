import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportClient } from "@/components/tournaments/ReportClient";

export const metadata: Metadata = {
  title: "Tournament Report — Koala",
  description: "Standings and score slips.",
};

export default async function TournamentReportPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense fallback={<div className="min-h-dvh bg-app" />}>
      <ReportClient slug={slug} />
    </Suspense>
  );
}
