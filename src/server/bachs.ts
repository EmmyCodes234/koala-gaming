import crypto from "node:crypto";
import { currencyOptionsForNgn, patronCurrency } from "@/lib/patrons";

/**
 * Bachs payments helpers: webhook signature verification and hosted checkout
 * creation. Docs: https://docs.bachs.io
 *
 * Money is always a decimal string at the currency's precision ("2000.00").
 * Webhooks are the source of truth for fulfilment, never the browser redirect.
 */

const SIGNATURE_TOLERANCE_SECONDS = 300;

function timingSafeHexEqual(expectedHex: string, candidateHex: string): boolean {
  const candidate = candidateHex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(candidate)) return false;
  const a = Buffer.from(expectedHex, "hex");
  const b = Buffer.from(candidate, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function hmacHex(secret: string, timestamp: string, rawBody: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
}

/**
 * Verify `X-Bachs-Signature-V2` (`t={timestamp},v1={signature}[,v1=...]`).
 * During secret rotation Bachs sends multiple v1 values; any match is valid.
 */
export function verifyBachsSignatureV2(
  header: string | null | undefined,
  rawBody: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
  toleranceSeconds: number = SIGNATURE_TOLERANCE_SECONDS,
): boolean {
  if (!header || !secret) return false;
  let timestamp: string | null = null;
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (key === "t" && timestamp === null) timestamp = value;
    else if (key === "v1" && value) signatures.push(value);
  }
  if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > toleranceSeconds) return false;
  const expected = hmacHex(secret, timestamp, rawBody);
  return signatures.some((signature) => timingSafeHexEqual(expected, signature));
}

/** Legacy `X-Bachs-Signature` + `X-Bachs-Timestamp` fallback. */
export function verifyBachsLegacySignature(
  signature: string | null | undefined,
  timestamp: string | null | undefined,
  rawBody: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
  toleranceSeconds: number = SIGNATURE_TOLERANCE_SECONDS,
): boolean {
  if (!signature || !timestamp || !secret) return false;
  if (!/^\d+$/.test(timestamp)) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > toleranceSeconds) return false;
  return timingSafeHexEqual(hmacHex(secret, timestamp, rawBody), signature);
}

export function verifyBachsWebhook(
  headers: {
    signatureV2?: string | null;
    signature?: string | null;
    timestamp?: string | null;
  },
  rawBody: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): boolean {
  if (headers.signatureV2) {
    return verifyBachsSignatureV2(headers.signatureV2, rawBody, secret, nowSeconds);
  }
  return verifyBachsLegacySignature(
    headers.signature,
    headers.timestamp,
    rawBody,
    secret,
    nowSeconds,
  );
}

export interface BachsCheckoutInput {
  amountNgn: number;
  userId: string;
  handle: string;
  tierId: string;
  email?: string;
  fullName?: string;
  reference: string;
  successUrl: string;
  cancelUrl: string;
  /**
   * Currency the donor picked on the donate page. "NGN" or omitted lets Bachs
   * Adaptive Pricing open in the customer's local currency automatically.
   */
  billingCurrency?: string;
  /**
   * Exact local amount a donor typed for a custom gift in a non-NGN currency;
   * overrides the rounded currency option for that currency.
   */
  exactLocalAmount?: number;
}

export interface BachsCheckoutSession {
  checkoutId: string;
  checkoutUrl: string;
  reference: string;
}

/**
 * Build the checkout-sessions request body. Exported for tests.
 *
 * The price is always anchored in naira so the tier thresholds stay canonical.
 * `currency_options` locks the rounded local price for every supported
 * currency (mobile money across Africa plus international card currencies),
 * so what the donate page shows is what Bachs charges, and Adaptive Pricing
 * can still offer the donor's local currency automatically.
 */
export function buildBachsCheckoutPayload(input: BachsCheckoutInput): Record<string, unknown> {
  const options = currencyOptionsForNgn(input.amountNgn);
  const billing = input.billingCurrency?.trim().toUpperCase() ?? "";
  const billingCurrency = billing && billing !== "NGN" ? patronCurrency(billing) : undefined;
  if (billingCurrency) {
    if (
      typeof input.exactLocalAmount === "number" &&
      Number.isFinite(input.exactLocalAmount) &&
      input.exactLocalAmount > 0
    ) {
      options[billingCurrency.code] = input.exactLocalAmount.toFixed(2);
    }
  }

  const body: Record<string, unknown> = {
    pricing: {
      currency: "NGN",
      amount: input.amountNgn.toFixed(2),
      currency_options: options,
    },
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    reference: input.reference,
    expires_in_minutes: 60,
    metadata: {
      kind: "patron_drive",
      userId: input.userId,
      handle: input.handle,
      tierId: input.tierId,
      amountNgn: String(Math.round(input.amountNgn)),
    },
  };

  if (billingCurrency) {
    body.billing_currency = billingCurrency.code;
  }

  if (input.email) {
    body.customer = {
      email: input.email,
      ...(input.fullName ? { name: input.fullName } : {}),
    };
  }

  return body;
}

function bachsApiBase(secretKey: string): string {
  return secretKey.startsWith("sk_sandbox_")
    ? "https://sandbox-api.bachs.io"
    : "https://api.bachs.io";
}

/**
 * Create a hosted, product-less Bachs checkout session anchored in naira,
 * with locked local-currency options for African mobile money, international
 * cards, and crypto. Throws `BACHS_NOT_CONFIGURED` if the secret key is
 * missing, or a message starting with `BACHS_CHECKOUT_FAILED` with Bachs's
 * `detail` otherwise.
 */
export async function createBachsCheckoutSession(
  input: BachsCheckoutInput,
): Promise<BachsCheckoutSession> {
  const secretKey = process.env.BACHS_SECRET_KEY;
  if (!secretKey) throw new Error("BACHS_NOT_CONFIGURED");

  const body = buildBachsCheckoutPayload(input);

  let res: Response;
  try {
    res = await fetch(`${bachsApiBase(secretKey)}/v1/checkout-sessions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        "Idempotency-Key": `koala-donate-${crypto.randomUUID()}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    throw new Error(
      `BACHS_CHECKOUT_FAILED: ${err instanceof Error ? err.message : "network error"}`,
    );
  }

  const data = (await res.json().catch(() => null)) as
    | { checkout_id?: unknown; checkout_url?: unknown; detail?: unknown; error_code?: unknown }
    | null;

  if (!res.ok) {
    const detail =
      typeof data?.detail === "string" && data.detail
        ? data.detail
        : `Bachs returned ${res.status}`;
    throw new Error(`BACHS_CHECKOUT_FAILED: ${detail}`);
  }
  if (
    !data ||
    typeof data.checkout_id !== "string" ||
    typeof data.checkout_url !== "string" ||
    !data.checkout_url
  ) {
    throw new Error("BACHS_CHECKOUT_FAILED: invalid checkout response");
  }

  return {
    checkoutId: data.checkout_id,
    checkoutUrl: data.checkout_url,
    reference: input.reference,
  };
}
