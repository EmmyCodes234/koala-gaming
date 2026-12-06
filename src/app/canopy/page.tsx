import type { Metadata } from "next";
import { Suspense } from "react";
import { CanopyClient } from "@/components/CanopyClient";

export const metadata: Metadata = {
  title: "The Canopy — Koala Arena",
  description:
    "A 60-minute, 5-minute rated arena every two hours. Most wins takes first place. Build a permanent trophy case.",
};

export default function CanopyPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-app" />}>
      <CanopyClient />
    </Suspense>
  );
}
