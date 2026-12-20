import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  PATRON_DRIVE_MAX_NGN,
  PATRON_DRIVE_MIN_NGN,
  formatMoney,
  localAmountForNgn,
  ngnValueForLocalAmount,
  patronCurrency,
  patronTierById,
  patronTierForAmount,
  tierLocalAmount,
} from "@/lib/patrons";
import { createBachsCheckoutSession } from "@/server/bachs";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export const runtime = "nodejs";

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/**
 * Starts a hosted Bachs checkout for a Founding Patron gift. One-time; the
 * price is anchored in naira with locked local-currency options so donors can
 * pay by African mobile money, card, or crypto in their own currency.
 * The badge is never granted here — only the signed webhook does that.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return noStoreJson({ error: "Forbidden" }, 403);
  }

  try {
    const user = await getCurrentUser();
    if (!user || user.isGuest) {
      return noStoreJson(
        { error: "Create a free account to become a Founding Patron." },
        401,
      );
    }

    const ip = getClientIp(req);
    const limited = rateLimit(`donate_checkout::${user.id}::${ip}`, 8, 60_000);
    if (!limited.allowed) {
      return noStoreJson({ error: "Too many checkout attempts. Try again in a minute." }, 429);
    }

    let payload: unknown;
    try {
      payload = await req.json();
    } catch {
      return noStoreJson({ error: "Invalid request." }, 400);
    }
    const body = (payload ?? {}) as {
      tierId?: unknown;
      amountNgn?: unknown;
      currency?: unknown;
      amountLocal?: unknown;
      payWith?: unknown;
    };
    const payWith = body.payWith === "crypto" ? "crypto" : "fiat";

    const currency =
      typeof body.currency === "string" && body.currency.trim()
        ? patronCurrency(body.currency)
        : patronCurrency("NGN");
    if (!currency) {
      return noStoreJson({ error: "We don't support that currency yet." }, 400);
    }

    const minLocalLabel = formatMoney(
      localAmountForNgn(PATRON_DRIVE_MIN_NGN, currency.code),
      currency.code,
    );
    const tooLargeError =
      "That is a wonderfully large gift — email hello@koalas.lol and we'll sort it out.";

    let amountNgn: number;
    let localAmount: number;
    let exactLocalAmount: number | undefined;

    if (typeof body.tierId === "string" && body.tierId) {
      const tier = patronTierById(body.tierId);
      if (!tier) return noStoreJson({ error: "Unknown patron tier." }, 400);
      amountNgn = tier.amountNgn;
      localAmount = tierLocalAmount(tier, currency.code);
    } else if (currency.code !== "NGN" && body.amountLocal !== undefined) {
      const raw = body.amountLocal;
      if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) {
        return noStoreJson({ error: `Enter an amount in ${currency.name}.` }, 400);
      }
      const factor = 10 ** currency.decimals;
      localAmount = Math.round(raw * factor) / factor;
      amountNgn = ngnValueForLocalAmount(localAmount, currency.code);
      if (!Number.isFinite(amountNgn) || amountNgn < PATRON_DRIVE_MIN_NGN) {
        return noStoreJson(
          { error: `The smallest gift that earns a patron badge is ${minLocalLabel}.` },
          400,
        );
      }
      if (amountNgn > PATRON_DRIVE_MAX_NGN) {
        return noStoreJson({ error: tooLargeError }, 400);
      }
      exactLocalAmount = localAmount;
    } else {
      const raw = body.amountNgn;
      if (typeof raw !== "number" || !Number.isFinite(raw)) {
        return noStoreJson({ error: "Enter an amount in naira." }, 400);
      }
      amountNgn = Math.round(raw);
      if (amountNgn < PATRON_DRIVE_MIN_NGN) {
        return noStoreJson(
          { error: `The smallest gift that earns a patron badge is ${minLocalLabel}.` },
          400,
        );
      }
      if (amountNgn > PATRON_DRIVE_MAX_NGN) {
        return noStoreJson({ error: tooLargeError }, 400);
      }
      localAmount =
        currency.code === "NGN" ? amountNgn : localAmountForNgn(amountNgn, currency.code);
    }

    const tier = patronTierForAmount(amountNgn);
    if (!tier) {
      return noStoreJson(
        { error: `The smallest gift that earns a patron badge is ${minLocalLabel}.` },
        400,
      );
    }

    const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
    const siteUrl = (configuredSiteUrl || req.nextUrl.origin || "https://koalas.lol").replace(
      /\/+$/,
      "",
    );

    const session = await createBachsCheckoutSession({
      amountNgn,
      userId: user.id,
      handle: user.handle,
      tierId: tier.id,
      email: user.email,
      fullName: user.fullName,
      billingCurrency: currency.code === "NGN" ? undefined : currency.code,
      exactLocalAmount,
      payWith,
      reference: `patron_${crypto.randomUUID()}`,
      // Bachs appends ?checkout_id=... to the success URL; the donate page
      // treats a checkout_id query param as the post-payment thank-you state.
      successUrl: `${siteUrl}/donate`,
      cancelUrl: `${siteUrl}/donate?cancelled=1`,
    });

    return noStoreJson({
      url: session.checkoutUrl,
      checkoutId: session.checkoutId,
      amountNgn,
      tierId: tier.id,
      currency: currency.code,
      localAmount,
      payWith,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    console.error("[donate/checkout]", message);
    if (message === "BACHS_NOT_CONFIGURED") {
      return noStoreJson(
        { error: "Payments aren't configured yet. Email hello@koalas.lol and we'll help." },
        503,
      );
    }
    return noStoreJson(
      { error: "We couldn't start checkout. Please try again or email hello@koalas.lol." },
      502,
    );
  }
}
