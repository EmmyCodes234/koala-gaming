import type { Metadata } from "next";
import { ForgeClient } from "@/components/ForgeClient";

export const metadata: Metadata = {
  title: "The Forge — Koala Endgame & Leak Practice",
  description:
    "Practice real endgames and drill missed plays captured by Koach from your own finished Koala matches.",
};

export default async function TrainPage({
  searchParams,
}: {
  searchParams?: Promise<{ mode?: string; game?: string }>;
}) {
  const sp = (await searchParams) ?? {};
  const initialMode = sp.mode === "leaks" ? "leaks" : "practice";
  const initialLeakGameId = typeof sp.game === "string" ? sp.game : undefined;
  return (
    <ForgeClient
      initialMode={initialMode}
      initialLeakGameId={initialLeakGameId}
    />
  );
}
