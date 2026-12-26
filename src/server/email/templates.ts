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
  <meta name="x-apple-disable-message-reformatting" />
  <title>${escapeHtml(headline)}</title>
  <style>
    * { box-sizing: border-box; }
    img { max-width: 100%; }
    @media only screen and (max-width: 600px) {
      .koala-outer { padding: 12px 8px !important; }
      .koala-card { width: 100% !important; max-width: 100% !important; border-radius: 14px !important; }
      .koala-body { padding: 20px 16px 18px 16px !important; }
      .koala-foot { padding: 14px 16px !important; }
      .koala-h1 { font-size: 21px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#FAF8F3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#141413;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
    ${escapeHtml(preheader)}
  </div>
  <div class="koala-outer" style="width:100%;background-color:#FAF8F3;padding:24px 12px;box-sizing:border-box;">
    <!--[if mso]>
    <table role="presentation" width="560" cellspacing="0" cellpadding="0" align="center"><tr><td>
    <![endif]-->
    <div class="koala-card" style="width:100%;max-width:560px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E7E4DC;border-radius:18px;overflow:hidden;box-sizing:border-box;text-align:left;">
      <div style="padding:0;margin:0;line-height:0;width:100%;">
        <img src="${escapeHtml(bannerUrl)}" alt="${escapeHtml(bannerAlt)}" style="display:block;width:100%;max-width:100%;height:auto;border:0;" />
      </div>
      <div class="koala-body" style="padding:26px 26px 24px 26px;text-align:left;box-sizing:border-box;">
        <h1 class="koala-h1" style="margin:0 0 14px 0;font-size:23px;line-height:1.22;font-weight:800;letter-spacing:-0.02em;color:#141413;text-align:left;">
          ${escapeHtml(headline)}
        </h1>
        <div style="font-size:15px;line-height:1.6;color:#3D3A34;text-align:left;">
          ${bodyHtml}
        </div>
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px 0 6px 0;">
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
            ? `<p style="margin:18px 0 0 0;font-size:12.5px;line-height:1.5;color:#6E6A61;text-align:left;">${escapeHtml(
                footnote,
              )}</p>`
            : ""
        }
      </div>
      <div class="koala-foot" style="padding:16px 26px;background-color:#FAF9F5;border-top:1px solid #EFECE4;font-size:12px;line-height:1.5;color:#78746A;text-align:left;box-sizing:border-box;">
        <strong style="color:#141413;">Koala.</strong> · Online Scrabble clubroom ·
        <a href="${escapeHtml(baseUrl)}/settings" style="color:#524E46;text-decoration:underline;">Manage preferences</a>
      </div>
    </div>
    <!--[if mso]>
    </td></tr></table>
    <![endif]-->
  </div>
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
  const seeksUrl = `${baseUrl}/play#open-tables`;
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

export interface TournamentEmailDetails {
  tournamentName: string;
  slug: string;
  kindLabel: string; // e.g. "Swiss", "Round robin", "Arena"
  whereLabel: string; // e.g. "Online", "In person", "Hybrid"
  dictionary: "CSW24" | "NWL23";
  minutesPerSide: number;
  totalRounds: number;
  startsAt: number; // ms epoch
  /** IANA time zone for the event (e.g. "Africa/Lagos"). Defaults to Africa/Lagos in the rendered "when". */
  timezone?: string;
  rated: boolean;
}

function formatTournamentWhen(startsAt: number, timeZone?: string): string {
  const d = new Date(startsAt);
  if (!Number.isFinite(d.getTime())) return "Time to be announced";
  const baseOpts: Intl.DateTimeFormatOptions = {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  };
  const formatIn = (tz: string, withZoneName: boolean): string | null => {
    try {
      return d.toLocaleString("en-GB", {
        ...baseOpts,
        timeZone: tz,
        ...(withZoneName ? { timeZoneName: "short" as const } : {}),
      });
    } catch {
      return null;
    }
  };
  // Prefer the event's own zone; Koala events default to Africa/Lagos.
  // UTC-only times confuse local players, so non-UTC zones are shown
  // first with the UTC time alongside for players elsewhere.
  const requested = timeZone?.trim();
  let primaryTz = requested && requested !== "UTC" ? requested : "Africa/Lagos";
  let primary = formatIn(primaryTz, true);
  if (!primary && primaryTz !== "Africa/Lagos") {
    primaryTz = "Africa/Lagos";
    primary = formatIn(primaryTz, true);
  }
  if (!primary) {
    return d.toLocaleString("en-GB", { ...baseOpts, timeZone: "UTC" }) + " UTC";
  }
  if (primaryTz === "UTC") return primary;
  const utcTime = d.toLocaleString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  });
  return `${primary} (${utcTime} UTC)`;
}

function tournamentDetailsBlock(details: TournamentEmailDetails): string {
  const when = formatTournamentWhen(details.startsAt, details.timezone);
  const ratedLabel = details.rated ? "Rated" : "Casual";
  const roundsLabel = details.kindLabel === "Arena" ? "Arena" : `${details.totalRounds} round${details.totalRounds === 1 ? "" : "s"}`;
  return `
      <div style="margin:0 0 14px 0;padding:14px 16px;border-radius:12px;background-color:#FAF8F3;border:1px solid #E7E4DC;">
        <div style="font-size:14px;font-weight:800;color:#141413;margin:0 0 8px 0;">${escapeHtml(details.tournamentName)}</div>
        <div style="font-size:13px;line-height:1.7;color:#3D3A34;">
          <div><strong>When:</strong> ${escapeHtml(when)}</div>
          <div><strong>Format:</strong> ${escapeHtml(details.kindLabel)} &middot; ${escapeHtml(roundsLabel)}</div>
          <div><strong>Game:</strong> ${escapeHtml(details.dictionary)} &middot; ${details.minutesPerSide} min/side &middot; ${escapeHtml(ratedLabel)}</div>
          <div><strong>Where:</strong> ${escapeHtml(details.whereLabel)}</div>
        </div>
      </div>`;
}

export function buildTournamentJoinedEmail(params: {
  recipientHandle: string;
  recipientName: string;
  details: TournamentEmailDetails;
  waitlisted: boolean;
}): { subject: string; html: string; text: string } {
  const baseUrl = getPublicSiteUrl();
  const roomUrl = `${baseUrl}/tournaments/${encodeURIComponent(params.details.slug)}`;
  const firstName = params.recipientName.trim().split(/\s+/)[0] || params.recipientHandle;
  const when = formatTournamentWhen(params.details.startsAt, params.details.timezone);
  const statusLine = params.waitlisted
    ? "You?re on the waitlist for now. If a seat opens up, you?ll move in automatically."
    : "You?re in. Your spot is saved.";
  const subject = params.waitlisted
    ? `Waitlist: ${params.details.tournamentName}`
    : `You?re in: ${params.details.tournamentName}`;

  const html = renderEmailShell({
    preheader: params.waitlisted
      ? `You're on the waitlist for ${params.details.tournamentName}.`
      : `You're entered in ${params.details.tournamentName} ? ${when}.`,
    bannerPath: "/email/banner-tournament.png",
    bannerAlt: "Koala tournament banner",
    headline: params.waitlisted ? "You?re on the waitlist" : "You?re in",
    bodyHtml: `
      <p style="margin:0 0 12px 0;">
        Hi ${escapeHtml(firstName)}, ${escapeHtml(statusLine)}
      </p>
      ${tournamentDetailsBlock(params.details)}
      <p style="margin:0;">
        ${params.waitlisted
          ? "Keep an eye on the room ? we?ll show your status there."
          : "When the round is paired, your table and opponent will appear in the room."}
      </p>
    `,
    ctaLabel: params.waitlisted ? "View event" : "Go to tournament room",
    ctaUrl: roomUrl,
    ctaTone: "gold",
    footnote: "You can withdraw from the event room any time before it starts.",
  });

  const text = [
    params.waitlisted ? `You?re on the waitlist: ${params.details.tournamentName}` : `You?re in: ${params.details.tournamentName}`,
    "",
    `Hi ${firstName}, ${statusLine}`,
    "",
    `When: ${when}`,
    `Format: ${params.details.kindLabel} ? ${params.details.kindLabel === "Arena" ? "Arena" : `${params.details.totalRounds} rounds`}`,
    `Game: ${params.details.dictionary} ? ${params.details.minutesPerSide} min/side ? ${params.details.rated ? "Rated" : "Casual"}`,
    `Where: ${params.details.whereLabel}`,
    "",
    `Open the tournament room: ${roomUrl}`,
    "",
    "? Koala (koalas.lol)",
  ].join("\n");

  return { subject, html, text };
}

export function buildTournamentRoundReadyEmail(params: {
  recipientHandle: string;
  recipientName: string;
  details: Pick<TournamentEmailDetails, "tournamentName" | "slug" | "dictionary" | "minutesPerSide">;
  roundNumber: number;
  opponentHandle: string;
  tableNumber: number;
  tableUrl: string;
}): { subject: string; html: string; text: string } {
  const baseUrl = getPublicSiteUrl();
  const roomUrl = `${baseUrl}/tournaments/${encodeURIComponent(params.details.slug)}`;
  const tableUrl = params.tableUrl.startsWith("http") ? params.tableUrl : `${baseUrl}${params.tableUrl}`;
  const firstName = params.recipientName.trim().split(/\s+/)[0] || params.recipientHandle;
  const subject = `Round ${params.roundNumber}: your table is ready (${params.details.tournamentName})`;

  const html = renderEmailShell({
    preheader: `Round ${params.roundNumber} vs @${params.opponentHandle} ? Table ${params.tableNumber} is ready.`,
    bannerPath: "/email/banner-tournament.png",
    bannerAlt: "Koala tournament banner",
    headline: `Round ${params.roundNumber} ? your table is ready`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">
        Hi ${escapeHtml(firstName)}, you?ve been paired for <strong>${escapeHtml(params.details.tournamentName)}</strong>.
      </p>
      <div style="margin:0 0 14px 0;padding:14px 16px;border-radius:12px;background-color:#FAF8F3;border:1px solid #E7E4DC;font-size:13px;line-height:1.7;color:#3D3A34;">
        <div><strong>Round:</strong> ${params.roundNumber}</div>
        <div><strong>Opponent:</strong> @${escapeHtml(params.opponentHandle)}</div>
        <div><strong>Table:</strong> ${params.tableNumber}</div>
        <div><strong>Game:</strong> ${escapeHtml(params.details.dictionary)} &middot; ${params.details.minutesPerSide} min/side</div>
      </div>
      <p style="margin:0;">
        Take your seat when you?re ready. Once both players are seated, the game starts.
      </p>
    `,
    ctaLabel: "Go to your table",
    ctaUrl: tableUrl,
    ctaTone: "gold",
    footnote: `You can also open the full room here: ${roomUrl}`,
  });

  const text = [
    `Round ${params.roundNumber} ? your table is ready`,
    "",
    `Hi ${firstName}, you've been paired for ${params.details.tournamentName}.`,
    "",
    `Round: ${params.roundNumber}`,
    `Opponent: @${params.opponentHandle}`,
    `Table: ${params.tableNumber}`,
    `Game: ${params.details.dictionary} ? ${params.details.minutesPerSide} min/side`,
    "",
    `Go to your table: ${tableUrl}`,
    `Room: ${roomUrl}`,
    "",
    "? Koala (koalas.lol)",
  ].join("\n");

  return { subject, html, text };
}

export function buildTournamentFinalEmail(params: {
  recipientHandle: string;
  recipientName: string;
  details: Pick<TournamentEmailDetails, "tournamentName" | "slug" | "rated" | "totalRounds" | "kindLabel">;
  rank: number;
  tied: boolean;
  wins: number;
  losses: number;
  draws: number;
  spread: number;
  totalPlayers: number;
}): { subject: string; html: string; text: string } {
  const baseUrl = getPublicSiteUrl();
  const reportUrl = `${baseUrl}/tournaments/${encodeURIComponent(params.details.slug)}/report`;
  const roomUrl = `${baseUrl}/tournaments/${encodeURIComponent(params.details.slug)}`;
  const firstName = params.recipientName.trim().split(/\s+/)[0] || params.recipientHandle;
  const rankLabel = `${params.rank}${params.tied ? "=" : ""}`;
  const record = `${params.wins}-${params.losses}${params.draws ? `-${params.draws}` : ""}`;
  const spreadLabel = params.spread > 0 ? `+${params.spread}` : String(params.spread);
  const subject = `Final results: ${params.details.tournamentName}`;

  const html = renderEmailShell({
    preheader: `You finished ${rankLabel} (${record}, ${spreadLabel}) in ${params.details.tournamentName}.`,
    bannerPath: "/email/banner-tournament.png",
    bannerAlt: "Koala tournament banner",
    headline: "Final results are in",
    bodyHtml: `
      <p style="margin:0 0 12px 0;">
        Hi ${escapeHtml(firstName)}, <strong>${escapeHtml(params.details.tournamentName)}</strong> has finished.
      </p>
      <div style="margin:0 0 14px 0;padding:14px 16px;border-radius:12px;background-color:#FAF8F3;border:1px solid #E7E4DC;font-size:13px;line-height:1.8;color:#3D3A34;">
        <div><strong>Your finish:</strong> ${escapeHtml(rankLabel)} of ${params.totalPlayers}</div>
        <div><strong>Record:</strong> ${escapeHtml(record)}</div>
        <div><strong>Spread:</strong> ${escapeHtml(spreadLabel)}</div>
        <div><strong>Event:</strong> ${escapeHtml(params.details.kindLabel)}${params.details.kindLabel === "Arena" ? "" : ` ? ${params.details.totalRounds} rounds`} ? ${params.details.rated ? "Rated" : "Casual"}</div>
      </div>
      <p style="margin:0;">
        Thanks for playing. The full standings and game records are on the report page.
      </p>
    `,
    ctaLabel: "See final standings",
    ctaUrl: reportUrl,
    ctaTone: "dark",
    footnote: `Room link: ${roomUrl}`,
  });

  const text = [
    `Final results: ${params.details.tournamentName}`,
    "",
    `Hi ${firstName}, ${params.details.tournamentName} has finished.`,
    "",
    `Your finish: ${rankLabel} of ${params.totalPlayers}`,
    `Record: ${record}`,
    `Spread: ${spreadLabel}`,
    "",
    `See final standings: ${reportUrl}`,
    "",
    "? Koala (koalas.lol)",
  ].join("\n");

  return { subject, html, text };
}

export function buildTournamentStartReminderEmail(params: {
  recipientHandle: string;
  recipientName: string;
  details: TournamentEmailDetails;
  lead: "24h" | "1h";
}): { subject: string; html: string; text: string } {
  const baseUrl = getPublicSiteUrl();
  const roomUrl = `${baseUrl}/tournaments/${encodeURIComponent(params.details.slug)}`;
  const firstName = params.recipientName.trim().split(/\s+/)[0] || params.recipientHandle;
  const when = formatTournamentWhen(params.details.startsAt, params.details.timezone);
  const soon = params.lead === "1h";
  const subject = soon
    ? `Starting soon: ${params.details.tournamentName}`
    : `Coming up: ${params.details.tournamentName}`;
  const headline = soon ? "Starting soon — see you there" : "Coming up soon";

  const html = renderEmailShell({
    preheader: soon
      ? `${params.details.tournamentName} starts soon — ${when}.`
      : `${params.details.tournamentName} is coming up — ${when}.`,
    bannerPath: "/email/banner-tournament.png",
    bannerAlt: "Koala tournament banner",
    headline,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">
        Hi ${escapeHtml(firstName)}, <strong>${escapeHtml(params.details.tournamentName)}</strong> starts ${escapeHtml(when)}.
      </p>
      ${tournamentDetailsBlock(params.details)}
      <p style="margin:0;">
        Be signed in and in the room a few minutes early — pairings appear there once the director publishes the first round.
      </p>
    `,
    ctaLabel: "Go to tournament room",
    ctaUrl: roomUrl,
    ctaTone: "gold",
    footnote:
      "You're getting this because you're entered in this event. Manage email preferences in your Koala settings.",
  });

  const text = [
    subject,
    "",
    `Hi ${firstName}, ${params.details.tournamentName} starts ${when}.`,
    "",
    `Format: ${params.details.kindLabel} · ${params.details.kindLabel === "Arena" ? "Arena" : `${params.details.totalRounds} rounds`}`,
    `Game: ${params.details.dictionary} · ${params.details.minutesPerSide} min/side · ${params.details.rated ? "Rated" : "Casual"}`,
    `Where: ${params.details.whereLabel}`,
    "",
    `Go to tournament room: ${roomUrl}`,
    "",
    "— Koala (koalas.lol)",
  ].join("\n");

  return { subject, html, text };
}

export function buildPatronThankYouEmail(params: {
  fullName: string;
  handle: string;
}): { subject: string; html: string; text: string } {
  const baseUrl = getPublicSiteUrl();
  const firstName = params.fullName.trim().split(/\s+/)[0] || params.handle;
  const playUrl = `${baseUrl}/play`;

  const html = renderEmailShell({
    preheader: "A short thank-you for backing Koala in 2026.",
    bannerPath: "/email/banner-thankyou.png",
    bannerAlt: "Koala thank-you banner",
    headline: "Thank you. Properly.",
    bodyHtml: `
      <p style="margin:0 0 12px 0;">
        Hi ${escapeHtml(firstName)},
      </p>
      <p style="margin:0 0 12px 0;">
        Short version: you donated to Koala this year, and Koala is still free because of you.
      </p>
      <p style="margin:0 0 12px 0;">
        Longer version: every naira, cedi, shilling and dollar that came in helped pay for servers, dictionaries and uptime, so that anyone, anywhere, can open a board and play. No ads. No paywalls. That is not an accident. That is patrons deciding an independent Scrabble clubroom is worth keeping alive.
      </p>
      <p style="margin:0 0 12px 0;">
        Santa sends his regards, by the way. He is still thinking about December. We're choosing to take that as a compliment to everyone who backed us.
      </p>
      <p style="margin:0;">
        Merry Christmas, and thank you. For the money, yes. But mostly for believing a small team could build the Scrabble room players deserve, and then helping us do it.
      </p>
      <p style="margin:16px 0 0 0;font-weight:700;color:#141413;">
        — Emmanuel<br />
        <span style="font-weight:500;color:#6E6A61;font-size:13px;">Founder, Koala</span>
      </p>
    `,
    ctaLabel: "Back to the board",
    ctaUrl: playUrl,
    ctaTone: "gold",
    footnote: "You're receiving this because you supported Koala's 2026 Founding Patron Drive.",
  });

  const text = [
    "Thank you. Properly.",
    "",
    `Hi ${firstName},`,
    "",
    "Short version: you donated to Koala this year, and Koala is still free because of you.",
    "",
    "Longer version: every naira, cedi, shilling and dollar that came in helped pay for servers, dictionaries and uptime, so that anyone, anywhere, can open a board and play. No ads. No paywalls. That is not an accident. That is patrons deciding an independent Scrabble clubroom is worth keeping alive.",
    "",
    "Santa sends his regards, by the way. He is still thinking about December. We're choosing to take that as a compliment to everyone who backed us.",
    "",
    "Merry Christmas, and thank you. For the money, yes. But mostly for believing a small team could build the Scrabble room players deserve, and then helping us do it.",
    "",
    `Back to the board: ${playUrl}`,
    "",
    "— Emmanuel",
    "Founder, Koala (koalas.lol)",
  ].join("\n");

  return {
    subject: "You kept Koala free in 2026",
    html,
    text,
  };
}

export interface WeeklySpotlightPlayer {
  rank: number;
  name: string;
  handle: string;
  wins: number;
  summary: string;
  bestWord: string;
}

export function buildWeeklyDigestEmail(params: {
  fullName: string;
  handle: string;
  topPlayers?: WeeklySpotlightPlayer[];
  totalGamesPlayed?: number;
  totalWordsPlayed?: number;
  totalBingosPlayed?: number;
}): { subject: string; html: string; text: string } {
  const baseUrl = getPublicSiteUrl();
  const firstName = params.fullName.trim().split(/\s+/)[0] || params.handle;
  const playUrl = `${baseUrl}/play`;
  const totalGames = params.totalGamesPlayed ?? 323;
  const totalWords = params.totalWordsPlayed ?? 6114;
  const totalBingos = params.totalBingosPlayed ?? 894;

  const defaultTop: WeeklySpotlightPlayer[] = [
    {
      rank: 1,
      name: "Emmanuel Ede",
      handle: "LifeGoesOn",
      wins: 5,
      summary: "6,578 pts, 582 high, 39 bingos",
      bestWord: "STARRILY (140)",
    },
    {
      rank: 2,
      name: "Babajide Alagbada",
      handle: "Chelsea",
      wins: 5,
      summary: "608 high game, 22 bingos",
      bestWord: "KINEMAS (110)",
    },
    {
      rank: 3,
      name: "Adeyemi Adeosun",
      handle: "Spacenet",
      wins: 3,
      summary: "5,017 pts, 513 high, 25 bingos",
      bestWord: "ATABRINE (140)",
    },
  ];
  const players = params.topPlayers && params.topPlayers.length > 0 ? params.topPlayers : defaultTop;

  const arenaMascotUrl = `${baseUrl}/email/mascot-arena.png`;
  const craftMascotUrl = `${baseUrl}/email/mascot-craft.png`;

  const spotlightRowsHtml = players
    .map((p, idx) => {
      const isLast = idx === players.length - 1;
      const isFirst = p.rank === 1;
      const rowBorder = isLast ? "" : "border-bottom:1px solid #EAE6DC;";
      const rankColor = isFirst ? "#141413" : "#78746A";
      return `
        <div style="padding:13px 16px;${rowBorder}text-align:left;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;table-layout:fixed;">
            <tr>
              <td width="22" valign="top" style="padding-top:1px;font-size:13.5px;font-weight:700;color:${rankColor};">
                ${p.rank}.
              </td>
              <td valign="top" style="text-align:left;word-break:break-word;">
                <div style="font-size:14px;line-height:1.35;">
                  <strong style="color:#141413;font-weight:700;">${escapeHtml(p.name)}</strong>
                  <span style="color:#6E6A61;font-weight:500;">@${escapeHtml(p.handle)}</span>
                </div>
                <div style="margin-top:3px;font-size:12.5px;line-height:1.45;color:#5A564E;">
                  ${escapeHtml(p.summary)} &mdash; best play <span style="color:#141413;font-weight:600;white-space:nowrap;">${escapeHtml(p.bestWord)}</span>
                </div>
              </td>
              <td width="58" align="right" valign="top" style="padding-top:1px;padding-left:8px;white-space:nowrap;font-size:13px;font-weight:700;color:#141413;">
                ${p.wins} wins
              </td>
            </tr>
          </table>
        </div>`;
    })
    .join("");

  const bodyHtml = `
    <p style="margin:0 0 12px 0;text-align:left;">
      Hey ${escapeHtml(firstName)},
    </p>
    <p style="margin:0 0 16px 0;text-align:left;">
      Busy week on Koala. We basically lived in the editor so you could have faster arena games, a proper endgame trainer, and a theme that won&apos;t burn your retinas at noon. No fluff — here&apos;s what just went live.
    </p>

    <!-- Since Launch Milestone Strip -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;table-layout:fixed;margin:0 0 18px 0;background-color:#FAF8F3;border:1px solid #EFECE4;border-radius:12px;">
      <tr>
        <td width="33.3%" align="center" valign="top" style="padding:12px 6px;border-right:1px solid #EFECE4;">
          <div style="font-size:19px;font-weight:800;color:#141413;line-height:1.15;">${totalGames.toLocaleString("en-US")}</div>
          <div style="margin-top:3px;font-size:11px;font-weight:700;color:#6E6A61;text-transform:uppercase;letter-spacing:0.04em;">Games</div>
        </td>
        <td width="33.3%" align="center" valign="top" style="padding:12px 6px;border-right:1px solid #EFECE4;">
          <div style="font-size:19px;font-weight:800;color:#141413;line-height:1.15;">${totalWords.toLocaleString("en-US")}</div>
          <div style="margin-top:3px;font-size:11px;font-weight:700;color:#6E6A61;text-transform:uppercase;letter-spacing:0.04em;">Words</div>
        </td>
        <td width="33.3%" align="center" valign="top" style="padding:12px 6px;">
          <div style="font-size:19px;font-weight:800;color:#141413;line-height:1.15;">${totalBingos.toLocaleString("en-US")}</div>
          <div style="margin-top:3px;font-size:11px;font-weight:700;color:#6E6A61;text-transform:uppercase;letter-spacing:0.04em;">Bingos</div>
        </td>
      </tr>
    </table>

    <!-- Block 1: PostHog-style mascot header + full-width mobile-safe body -->
    <div style="margin:0 0 14px 0;background-color:#FAF8F3;border:1px solid #EFECE4;border-radius:14px;padding:16px 16px;box-sizing:border-box;text-align:left;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;table-layout:fixed;margin:0 0 10px 0;">
        <tr>
          <td width="52" valign="middle">
            <img src="${escapeHtml(arenaMascotUrl)}" alt="Koala cheering with arena trophy" width="52" height="52" style="display:block;width:52px;height:52px;border-radius:11px;background:#FFFFFF;border:1px solid #EFECE4;" />
          </td>
          <td valign="middle" style="padding-left:12px;text-align:left;">
            <div style="font-size:11px;font-weight:700;color:#6E6A61;text-transform:uppercase;letter-spacing:0.05em;">Play &amp; Train</div>
            <div style="font-size:15.5px;font-weight:800;color:#141413;line-height:1.25;">The Koala Bots &amp; The Forge</div>
          </td>
        </tr>
      </table>
      <p style="margin:0 0 8px 0;font-size:14px;line-height:1.55;color:#3D3A34;text-align:left;">
        Play <strong>Dozey, Bramble, Gumleaf or Dropbear</strong> at any hour, or step up to Santa while his twelve doors are open. Every bot result is a real board, not a script.
      </p>
      <p style="margin:0;font-size:14px;line-height:1.55;color:#3D3A34;text-align:left;">
        We also built <strong>The Forge</strong> — playable endgame drills against Ackee that animate the winning line after every attempt, plus a daily challenge.
      </p>
    </div>

    <!-- Block 2: PostHog-style mascot header + full-width mobile-safe body -->
    <div style="margin:0 0 20px 0;background-color:#FAF8F3;border:1px solid #EFECE4;border-radius:14px;padding:16px 16px;box-sizing:border-box;text-align:left;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;table-layout:fixed;margin:0 0 10px 0;">
        <tr>
          <td width="52" valign="middle">
            <img src="${escapeHtml(craftMascotUrl)}" alt="Koala testing light mode and sound system" width="52" height="52" style="display:block;width:52px;height:52px;border-radius:11px;background:#FFFFFF;border:1px solid #EFECE4;" />
          </td>
          <td valign="middle" style="padding-left:12px;text-align:left;">
            <div style="font-size:11px;font-weight:700;color:#6E6A61;text-transform:uppercase;letter-spacing:0.05em;">Craft &amp; Engine</div>
            <div style="font-size:15.5px;font-weight:800;color:#141413;line-height:1.25;">Light Mode, Deeper Bots &amp; 5-Ply Study</div>
          </td>
        </tr>
      </table>
      <p style="margin:0 0 8px 0;font-size:14px;line-height:1.55;color:#3D3A34;text-align:left;">
        Switch between dark clubroom and landing-page <strong>Light Mode</strong> in Settings. <strong>Dropbear &amp; Gumleaf</strong> now run deeper full-table search, and <strong>Ackee Lab</strong> computes full-game accuracy %, 5-ply sims, and <code>.gcg</code> imports.
      </p>
      <p style="margin:0;font-size:14px;line-height:1.55;color:#3D3A34;text-align:left;">
        Plus: smoother finger rack dragging, alphagram rack sorting, sub-10s clock tenths, and cleaner post-game rating cards.
      </p>
    </div>

    <!-- Block 3: Uncluttered Top 3 Spotlight -->
    <div style="font-size:16px;font-weight:800;color:#141413;margin:0 0 6px 0;text-align:left;">
      Top 3 on Koala last week
    </div>
    <p style="margin:0 0 12px 0;font-size:13.5px;color:#55524B;text-align:left;">
      299 player matches completed across the clubroom — tip your hat to last week&apos;s top scorers:
    </p>
    <div style="margin:0 0 16px 0;background-color:#FAF8F3;border:1px solid #EFECE4;border-radius:12px;">
      ${spotlightRowsHtml}
    </div>

    <p style="margin:8px 0 0 0;font-size:14px;">
      See something annoying or have a feature wish? Just hit reply — I read every message.<br/><br/>
      <strong style="color:#141413;">Emmanuel Enyi</strong><br/>
      <span style="color:#6E6A61;font-size:13px;">Founder, Koala</span>
    </p>
  `;

  const html = renderEmailShell({
    preheader: "House bots, Light Mode, Ackee 5-ply reports & last week's Top 3 players — Emmanuel",
    bannerPath: "/email/banner-weekly.png",
    bannerAlt: "Koala weekly dispatch banner",
    headline: "What we shipped this week",
    bodyHtml,
    ctaLabel: "Jump onto a board",
    ctaUrl: playUrl,
    ctaTone: "gold",
    footnote: `Signed in as @${params.handle}. You can mute product updates anytime in Settings.`,
  });

  const text = [
    `Hey ${firstName},`,
    "",
    "Busy week on Koala. Here is what just went live (minus the fluff):",
    `Since launch: ${totalGames.toLocaleString("en-US")} completed games · ${totalWords.toLocaleString("en-US")} words played · ${totalBingos.toLocaleString("en-US")} bingos.`,
    "",
    "1. The Koala Bots & The Forge",
    "- Challenge Dozey, Bramble, Gumleaf or Dropbear whenever you want a board.",
    "- Try The Forge for playable endgame drills against Ackee with animated winning lines and daily challenges.",
    "",
    "2. Light Mode, Smarter Bots & 5-Ply Analysis",
    "- Switch between Dark Clubroom and Light Mode in Settings.",
    "- Deeper search on Dozey, Bramble, Gumleaf, and Dropbear.",
    "- Full-game Ackee accuracy reports, turning-point jumps, 5-ply sims, and .gcg imports.",
    "- Smoother finger rack tile dragging, alphagram rack sorting, sub-10s tenths, and rating delta cards.",
    "",
    "Top 3 Players Last Week (299 completed matches):",
    ...players.map(
      (p) => `#${p.rank} ${p.name} (@${p.handle}) — ${p.wins} wins · ${p.summary} · Best: ${p.bestWord}`,
    ),
    "",
    `Jump onto a board: ${playUrl}`,
    "",
    "Hit reply if anything feels off or you have an idea.",
    "",
    "Emmanuel Enyi",
    "Founder, Koala (koalas.lol)",
  ].join("\n");

  return {
    subject: "What we shipped on Koala this week (+ last week's Top 3)",
    html,
    text,
  };
}
