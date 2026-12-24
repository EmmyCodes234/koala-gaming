import type { Metadata } from "next";
import { Suspense } from "react";
import { QrEntryClient } from "@/components/tournaments/QrEntryClient";

export const metadata: Metadata = {
  title: "Scorecard — Koala",
  description: "Enter your tournament result.",
  robots: { index: false, follow: false },
};

export default async function QrEntryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { slug } = await params;
  const { t } = await searchParams;
  return (
    <Suspense fallback={<div className="min-h-dvh bg-app" />}>
      <QrEntryClient slug={slug} token={t ?? ""} />
    </Suspense>
  );
}
