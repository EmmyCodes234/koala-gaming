import { getPublicSiteUrl } from "./resend";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface LayoutOptions {
  preheader: string;
  bannerPath: string;
  bannerAlt: string;
  headline: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  ctaTone?: "dark" | "gold" | "blue" | "crimson";
  footnote?: string;
}

function renderEmailShell({
  preheader,
  bannerPath,
  bannerAlt,
  headline,
  bodyHtml,
  ctaLabel,
  ctaUrl,
  ctaTone = "dark",
  footnote,
}: LayoutOptions): string {
  const baseUrl = getPublicSiteUrl();
  const bannerUrl = `${baseUrl}${bannerPath}`;

  const buttonStyle =
    ctaTone === "gold"
      ? "background-color:#FFD200;color:#141413;"
      : ctaTone === "blue"
        ? "background-color:#0084FF;color:#FFFFFF;"
        : ctaTone === "crimson"
          ? "background-color:#E03E52;color:#FFFFFF;"
          : "background-color:#141413;color:#FFFFFF;";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(headline)}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAF8F3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#141413;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
    ${escapeHtml(preheader)}
  </div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FAF8F3;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellspacing="0" cellpadding="0" style="width:100%;max-width:560px;background-color:#FFFFFF;border:1px solid #E7E4DC;border-radius:18px;overflow:hidden;">
          <tr>
            <td style="padding:0;margin:0;line-height:0;">
              <img src="${escapeHtml(bannerUrl)}" alt="${escapeHtml(bannerAlt)}" width="560" style="display:block;width:100%;max-width:560px;height:auto;border:0;" />
            </td>
          </tr>
          <tr>
            <td style="padding:30px 32px 26px 32px;">
              <h1 style="margin:0 0 14px 0;font-size:24px;line-height:1.2;font-weight:800;letter-spacing:-0.02em;color:#141413;">
                ${escapeHtml(headline)}
              </h1>
              <div style="font-size:15px;line-height:1.6;color:#3D3A34;">
                ${bodyHtml}
              </div>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0 6px 0;">
                <tr>
                  <td style="border-radius:12px;${buttonStyle}">
                    <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:13px 22px;font-size:14px;font-weight:800;text-decoration:none;border-radius:12px;${buttonStyle}">
                      ${escapeHtml(ctaLabel)}
                    </a>
                  </td>
                </tr>
              </table>
              ${
                footnote
                  ? `<p style="margin:18px 0 0 0;font-size:13px;line-height:1.5;color:#6E6A61;">${escapeHtml(
                      footnote,
                    )}</p>`
                  : ""
              }
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#FAF9F5;border-top:1px solid #EFECE4;font-size:12px;line-height:1.5;color:#78746A;">
              <strong style="color:#141413;">Koala.</strong> · Online Scrabble clubroom ·
              <a href="${escapeHtml(baseUrl)}/settings" style="color:#524E46;text-decoration:underline;">Manage preferences</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildWelcomeEmail(params: {
  fullName: string;
  handle: string;
}): { subject: string; html: string; text: string } {
  const baseUrl = getPublicSiteUrl();
  const firstName = params.fullName.trim().split(/\s+/)[0] || params.handle;
  const playUrl = `${baseUrl}/play`;

  const html = renderEmailShell({
    preheader: `Glad you're here, @${params.handle} — Emmanuel`,
    bannerPath: "/email/banner-welcome.png",
    bannerAlt: "Koala clubroom welcome banner",
    headline: `Hey ${firstName}, welcome to Koala!`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">
        I'm Emmanuel, and I built Koala because I wanted a clean, fast place to play Scrabble online without all the usual clutter.
      </p>
      <p style="margin:0 0 12px 0;">
        Your handle <strong>@${escapeHtml(params.handle)}</strong> is all set, and your starting club rating of <strong>1500</strong> is ready across every speed. Whether you want a quick match with friends, practice against one of our four bots, or just watching live boards with crowd chat, jump right in.
      </p>
      <p style="margin:0;">
        If you ever spot something off or have an idea to make Koala better, just hit reply — I actually read these.
      </p>
      <p style="margin:16px 0 0 0;font-weight:700;color:#141413;">
        — Emmanuel Enyi<br />
        <span style="font-weight:500;color:#6E6A61;font-size:13px;">Founder, Koala</span>
      </p>
    `,
    ctaLabel: "Jump onto a board",
    ctaUrl: playUrl,
    ctaTone: "gold",
    footnote: "Thanks for joining early — see you in the clubroom.",
  });

  const text = [
    `Hey ${firstName}, welcome to Koala!`,
    "",
    "I'm Emmanuel, and I built Koala because I wanted a clean, fast place to play Scrabble online without all the usual clutter.",
    "",
    `Your handle @${params.handle} is all set, with a starting rating of 1500.`,
    `Jump onto a board: ${playUrl}`,
    "",
    "If you ever spot something off or have an idea, just hit reply — I actually read these.",
    "",
    "— Emmanuel Enyi",
    "Founder, Koala (koalas.lol)",
  ].join("\n");

  return {
    subject: `Hey ${firstName}, welcome to Koala!`,
    html,
    text,
  };
}

export function buildPasswordResetEmail(params: {
  fullName: string;
  handle: string;
  resetUrl: string;
}): { subject: string; html: string; text: string } {
  const firstName = params.fullName.trim().split(/\s+/)[0] || params.handle;

  const html = renderEmailShell({
    preheader: "Use this link within 30 minutes to choose a new Koala password.",
    bannerPath: "/email/banner-reset.png",
    bannerAlt: "Koala password recovery banner",
    headline: "Reset your password",
    bodyHtml: `
      <p style="margin:0 0 12px 0;">
        Hi ${escapeHtml(firstName)}, we received a request to reset the password for <strong>@${escapeHtml(params.handle)}</strong>.
      </p>
      <p style="margin:0;">
        Click the button below to choose a new password. For your safety, this link works once and expires in <strong>30 minutes</strong>.
      </p>
    `,
    ctaLabel: "Choose a new password",
    ctaUrl: params.resetUrl,
    ctaTone: "blue",
    footnote:
      "Didn't ask for a password reset? You can safely ignore this email — your password has not changed.",
  });

  const text = [
    `Hi ${firstName},`,
    "",
    `We received a request to reset the password for @${params.handle}.`,
    `Open this one-time link within 30 minutes to choose a new password:`,
    params.resetUrl,
    "",
    "If you didn't ask for this, you can safely ignore this email.",
    "",
    "— Koala (koalas.lol)",
  ].join("\n");

  return {
    subject: "Reset your Koala password",
    html,
    text,
  };
}

export function buildDirectChallengeEmail(params: {
  recipientHandle: string;
  challengerHandle: string;
  challengerRating: number;
  dictionary: "CSW24" | "NWL23";
  minutesPerSide: number;
  rated: boolean;
}): { subject: string; html: string; text: string } {
  const baseUrl = getPublicSiteUrl();
  const seeksUrl = `${baseUrl}/seeks`;
  const kindLabel = params.rated ? "Rated" : "Casual";

  const html = renderEmailShell({
    preheader: `@${params.challengerHandle} (${params.challengerRating}) wants to play ${params.dictionary} · ${params.minutesPerSide} min.`,
    bannerPath: "/email/banner-challenge.png",
    bannerAlt: "Koala 1v1 match challenge banner",
    headline: `@${params.challengerHandle} challenged you to a match`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;">
        Hey @${escapeHtml(params.recipientHandle)}, <strong>@${escapeHtml(params.challengerHandle)}</strong> (${params.challengerRating}) sent you a direct table challenge on Koala.
      </p>
      <div style="display:inline-block;padding:10px 14px;border-radius:10px;background-color:#FAF8F3;border:1px solid #E7E4DC;font-size:13px;font-weight:700;color:#141413;">
        ${escapeHtml(params.dictionary)} &middot; ${params.minutesPerSide} min per side &middot; ${kindLabel}
      </div>
    `,
    ctaLabel: "Accept challenge",
    ctaUrl: seeksUrl,
    ctaTone: "crimson",
    footnote: "Direct challenges stay open for up to 30 minutes unless cancelled.",
  });

  const text = [
    `Hey @${params.recipientHandle},`,
    "",
    `@${params.challengerHandle} (${params.challengerRating}) sent you a direct challenge on Koala:`,
    `${params.dictionary} · ${params.minutesPerSide} min per side · ${kindLabel}`,
    "",
    `View and accept on the seeks page: ${seeksUrl}`,
    "",
    "— Koala (koalas.lol)",
  ].join("\n");

  return {
    subject: `@${params.challengerHandle} challenged you on Koala`,
    html,
    text,
  };
}

export function buildSecurityAlertEmail(params: {
  fullName: string;
  handle: string;
  kind: "password_changed" | "password_reset" | "signed_out_everywhere";
}): { subject: string; html: string; text: string } {
  const baseUrl = getPublicSiteUrl();
  const firstName = params.fullName.trim().split(/\s+/)[0] || params.handle;

  const copy =
    params.kind === "password_reset"
      ? {
          subject: "Your Koala password was reset",
          headline: "Your password has been updated",
          detail: `The password for @${params.handle} was just reset. All previously signed-in devices have been logged out.`,
        }
      : params.kind === "signed_out_everywhere"
        ? {
            subject: "Signed out across all Koala devices",
            headline: "Signed out everywhere",
            detail: `Every active login for @${params.handle} was just signed out from your security settings.`,
          }
        : {
            subject: "Your Koala password was changed",
            headline: "Your password was changed",
            detail: `The password for @${params.handle} was just updated, and any other signed-in devices were logged out automatically.`,
          };

  const html = renderEmailShell({
    preheader: copy.detail,
    bannerPath: "/email/banner-security.png",
    bannerAlt: "Koala account security banner",
    headline: copy.headline,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">
        Hi ${escapeHtml(firstName)},
      </p>
      <p style="margin:0;">
        ${escapeHtml(copy.detail)}
      </p>
    `,
    ctaLabel: "Review account settings",
    ctaUrl: `${baseUrl}/settings`,
    ctaTone: "dark",
    footnote:
      "If you didn't make this change, reset your password right away from the sign-in screen.",
  });

  const text = [
    `Hi ${firstName},`,
    "",
    copy.detail,
    "",
    `Review account settings: ${baseUrl}/settings`,
    "",
    "If you didn't make this change, reset your password right away.",
    "",
    "— Koala (koalas.lol)",
  ].join("\n");

  return {
    subject: copy.subject,
    html,
    text,
  };
}

export function buildRematchEmail(params: {
  recipientHandle: string;
  challengerHandle: string;
  challengerName: string;
  gameId: string;
  inviteToken?: string;
  dictionary: "CSW24" | "NWL23";
  minutesPerSide: number;
  rated: boolean;
  seriesGameNumber: number;
}): { subject: string; html: string; text: string } {
  const baseUrl = getPublicSiteUrl();
  const joinUrl = `${baseUrl}/game/${encodeURIComponent(params.gameId)}?join=1${
    params.inviteToken ? `&invite=${encodeURIComponent(params.inviteToken)}` : ""
  }`;
  const kindLabel = params.rated ? "Rated" : "Casual";

  const html = renderEmailShell({
    preheader: `${params.challengerName} wants Game ${params.seriesGameNumber} (${params.dictionary} · ${params.minutesPerSide}m).`,
    bannerPath: "/email/banner-challenge.png",
    bannerAlt: "Koala rematch invite banner",
    headline: `@${params.challengerHandle} wants a rematch`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;">
        Hey @${escapeHtml(params.recipientHandle)}, <strong>${escapeHtml(params.challengerName)}</strong> just opened <strong>Game ${params.seriesGameNumber}</strong> of your rematch series on Koala.
      </p>
      <div style="display:inline-block;padding:10px 14px;border-radius:10px;background-color:#FAF8F3;border:1px solid #E7E4DC;font-size:13px;font-weight:700;color:#141413;">
        ${escapeHtml(params.dictionary)} &middot; ${params.minutesPerSide} min per side &middot; ${kindLabel}
      </div>
    `,
    ctaLabel: `Play Game ${params.seriesGameNumber}`,
    ctaUrl: joinUrl,
    ctaTone: "gold",
    footnote: "Your starting seats automatically swap on the rematch board.",
  });

  const text = [
    `Hey @${params.recipientHandle},`,
    "",
    `${params.challengerName} (@${params.challengerHandle}) opened Game ${params.seriesGameNumber} of your rematch series on Koala:`,
    `${params.dictionary} · ${params.minutesPerSide} min per side · ${kindLabel}`,
    "",
    `Join the rematch board: ${joinUrl}`,
    "",
    "— Koala (koalas.lol)",
  ].join("\n");

  return {
    subject: `@${params.challengerHandle} wants a rematch (Game ${params.seriesGameNumber})`,
    html,
    text,
  };
}
