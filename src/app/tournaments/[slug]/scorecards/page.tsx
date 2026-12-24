import type { Metadata } from "next";
import { Suspense } from "react";
import { ScorecardsClient } from "@/components/tournaments/ScorecardsClient";

export const metadata: Metadata = {
  title: "Scorecards — Koala",
  description: "Printable per-player QR scorecards for in-person tournaments.",
  robots: { index: false, follow: false },
};

export default async function ScorecardsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense fallback={<div className="min-h-dvh bg-app" />}>
      <ScorecardsClient slug={slug} />
    </Suspense>
  );
}
