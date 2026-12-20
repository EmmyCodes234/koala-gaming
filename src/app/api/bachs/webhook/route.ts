import { NextRequest, NextResponse } from "next/server";
import { api } from "../../../../../convex/_generated/api";
import {
  PATRON_DRIVE_NAME,
  formatNaira,
  patronTierById,
  resolvePatronPayment,
} from "@/lib/patrons";
import { awardPatronTier } from "@/server/achievements";
import { verifyBachsWebhook } from "@/server/bachs";
import { convexQuery } from "@/server/convex";
import { markDonationBadgeGranted, recordDonation } from "@/server/donations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/**
 * Bachs webhook endpoint. `collection.succeeded` is the source of truth for
 * patron fulfilment: verify the raw-body signature, resolve the gift whether
 * it was paid in naira, a local African currency, an international card
 * currency, or crypto, record it once, then grant (or upgrade) the patron
 * badge. Duplicate deliveries are safe.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const secret = process.env.BACHS_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[bachs/webhook] BACHS_WEBHOOK_SECRET is not configured");
    return json({ error: "Webhook not configured" }, 503);
  }

  const validSignature = verifyBachsWebhook(
    {
      signatureV2: req.headers.get("x-bachs-signature-v2"),
      signature: req.headers.get("x-bachs-signature"),
      timestamp: req.headers.get("x-bachs-timestamp"),
    },
    rawBody,
    secret,
  );
  if (!validSignature) {
    return json({ error: "Invalid signature" }, 401);
  }

  let event: {
    id?: unknown;
    type?: unknown;
    data?: Record<string, unknown>;
  };
  try {
    event = JSON.parse(rawBody) as typeof event;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const eventId = typeof event?.id === "string" ? event.id : "";
  const eventType = typeof event?.type === "string" ? event.type : "";
  if (eventType !== "collection.succeeded") {
    return json({ received: true, ignored: eventType || "unknown" });
  }
  if (!eventId) {
    return json({ error: "Missing event id" }, 400);
  }

  try {
    const data = (event.data ?? {}) as Record<string, unknown>;
    const status = typeof data.status === "string" ? data.status.toUpperCase() : "";
    if (status && status !== "SUCCEEDED") {
      return json({ received: true, ignored: `status:${status}` });
    }

    const metadata = (data.metadata ?? {}) as Record<string, unknown>;
    const userId = typeof metadata.userId === "string" ? metadata.userId.trim() : "";
    if (metadata.kind !== "patron_drive" || !userId) {
      return json({ received: true, ignored: "metadata" });
    }

    const currency = String(data.currency ?? "").trim().toUpperCase();
    const paidAmount = Number(data.amount);
    if (!currency || !Number.isFinite(paidAmount) || paidAmount <= 0) {
      console.error("[bachs/webhook] collection has no usable amount", eventId);
      return json({ received: true, ignored: "amount" });
    }

    const metaAmountRaw = Number(metadata.amountNgn);
    const resolution = resolvePatronPayment({
      currency,
      paidAmount,
      metaAmountNgn: Number.isFinite(metaAmountRaw) ? metaAmountRaw : null,
      metaTierId: typeof metadata.tierId === "string" ? metadata.tierId : null,
    });
    if (!resolution) {
      console.warn("[bachs/webhook] ignoring unrecognized collection", eventId, currency);
      return json({ received: true, ignored: "currency" });
    }

    const amountNgn = resolution.ngnValue;
    const tier = resolution.tierId ? patronTierById(resolution.tierId) : undefined;

    const recorded = await recordDonation({
      eventId,
      checkoutId: typeof data.checkout_id === "string" ? data.checkout_id : undefined,
      reference: typeof data.reference === "string" ? data.reference : undefined,
      userId,
      amountNgn,
      paidAmount,
      tierId: tier?.id,
      currency,
      createdAt: Date.now(),
    });
    if (recorded.duplicate && recorded.badgeGranted) {
      return json({ received: true, duplicate: true });
    }

    if (tier) {
      const user = await convexQuery<Record<string, unknown> | null>(api.users.getPrivate, {
        id: userId,
      });
      if (!user) {
        console.error("[bachs/webhook] paid gift references a missing user", eventId);
        return json({ received: true, ignored: "user-not-found" });
      }
      await awardPatronTier(
        userId,
        tier.badgeId,
        `Gave ${formatNaira(amountNgn)} during ${PATRON_DRIVE_NAME}.`,
      );
      await markDonationBadgeGranted(eventId);
    }

    return json({ received: true });
  } catch (err) {
    console.error(
      "[bachs/webhook] fulfilment failed",
      eventId,
      err instanceof Error ? err.message : "unknown error",
    );
    // Non-2xx makes Bachs retry; `recordDonation` keeps the retry idempotent.
    return json({ error: "Fulfilment failed" }, 500);
  }
}
