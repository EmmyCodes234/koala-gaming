import type { Metadata } from "next";
import { Suspense } from "react";
import { DirectorRecordClient } from "@/components/tournaments/DirectorRecordClient";

export const metadata: Metadata = {
  title: "Director Record — Koala",
  description: "Public tournament director record and event history.",
};

export default async function DirectorRecordPage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  return (
    <Suspense fallback={<div className="min-h-dvh bg-app" />}>
      <DirectorRecordClient handle={decodeURIComponent(handle)} />
    </Suspense>
  );
}
