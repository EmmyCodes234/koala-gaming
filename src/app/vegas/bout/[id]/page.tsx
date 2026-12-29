import { notFound } from "next/navigation";
import type { Id } from "@/../convex/_generated/dataModel";
import { AppShell } from "@/components/AppShell";
import { BoutCentre, type CentreData } from "@/components/vegas/BoutCentre";
import { getCurrentUser } from "@/server/httpAuth";
import { getBoutCentre } from "@/server/vegasStore";

export default async function VegasBoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string | string[] }>;
}) {
  const { id } = await params;
  const { t } = await searchParams;
  const token = typeof t === "string" && t ? t : undefined;
  const user = await getCurrentUser().catch(() => null);
  const registeredViewerId = user && !user.isGuest ? user.id : undefined;

  const data = await getBoutCentre(id as Id<"bouts">, registeredViewerId, token).catch(() => null);
  if (!data) notFound();

  return (
    <AppShell active="vegas">
      <BoutCentre
        boutId={id as Id<"bouts">}
        token={token}
        viewerUserId={registeredViewerId}
        viewerBoutPlayerIndex={data.viewerBoutPlayerIndex}
        initialCentre={data.centre as CentreData}
        initialPlayers={data.players}
      />
    </AppShell>
  );
}
