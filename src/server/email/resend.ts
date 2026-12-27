export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

export interface SendEmailResult {
  ok: boolean;
  id?: string;
  skipped?: boolean;
  error?: string;
}

const RESEND_ENDPOINT = "https://api.resend.com/emails";

export function getPublicSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  return "https://www.koalas.lol";
}

function getFromEmail(): string {
  // Env values are sometimes stored wrapped in literal quotes, which
  // Resend rejects (422) — strip one layer defensively.
  const raw = process.env.RESEND_FROM_EMAIL?.trim().replace(/^["']|["']$/g, "").trim();
  if (raw) return raw;
  return "Koala. <hello@koalas.lol>";
}

export async function sendKoalaEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim().replace(/^["']|["']$/g, "").trim();
  if (!apiKey) {
    // Log in every environment: silently skipping mail in production is how
    // password-reset outages go unnoticed.
    console.error(
      `[koala-email:skipped] email not configured (missing RESEND_API_KEY) to=${input.to} subject="${input.subject}"`,
    );
    return { ok: false, skipped: true, error: "Email delivery is not configured." };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8_000);
    let res: Response;
    try {
      res = await fetch(RESEND_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: getFromEmail(),
          to: [input.to],
          subject: input.subject,
          html: input.html,
          text: input.text,
          ...(input.replyTo ? { reply_to: input.replyTo } : {}),
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      name?: string;
    };

    if (!res.ok) {
      const detail = data.name ? `${data.name}: ${data.message ?? ""}` : data.message ?? "";
      console.error(
        `[koala-email:failed] status=${res.status} to=${input.to} subject="${input.subject}" error="${detail.trim()}"`,
      );
      return {
        ok: false,
        error: data.message ?? `Email send failed (${res.status})`,
      };
    }

    return { ok: true, id: data.id };
  } catch (err) {
    console.error(
      `[koala-email:failed] to=${input.to} subject="${input.subject}" exception="${(err as Error).message}"`,
    );
    return {
      ok: false,
      error: (err as Error).message || "Network error sending email.",
    };
  }
}

export function sendKoalaEmailBackground(input: SendEmailInput): void {
  void sendKoalaEmail(input).catch(() => {
    // Non-blocking notification emails should never break player actions.
  });
}
