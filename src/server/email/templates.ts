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
      summary: "6,578 pts · 582 high · 39 bingos",
      bestWord: "STARRILY · 140",
    },
    {
      rank: 2,
      name: "Babajide Alagbada",
      handle: "Chelsea",
      wins: 5,
      summary: "608 high (#1 game score) · 22 bingos",
      bestWord: "KINEMAS · 110",
    },
    {
      rank: 3,
      name: "Adeyemi Adeosun",
      handle: "Spacenet",
      wins: 3,
      summary: "5,017 pts · 513 high · 25 bingos",
      bestWord: "ATABRINE · 140",
    },
  ];
  const players = params.topPlayers && params.topPlayers.length > 0 ? params.topPlayers : defaultTop;

  const arenaMascotUrl = `${baseUrl}/email/mascot-arena.png`;
  const craftMascotUrl = `${baseUrl}/email/mascot-craft.png`;

  const spotlightRowsHtml = players
    .map((p) => {
      const isFirst = p.rank === 1;
      const bg = isFirst ? "#FFF9D6" : "#FAF8F3";
      const border = isFirst ? "#FFD200" : "#EAE6DC";
      const badgeBg = isFirst ? "#FFD200" : "#FFFFFF";
      return `
        <tr>
          <td style="padding-bottom:8px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:${bg};border:1px solid ${border};border-radius:12px;">
              <tr>
                <td style="padding:12px 14px;">
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                      <td width="34" valign="middle">
                        <span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;border-radius:8px;background-color:${badgeBg};font-size:12px;font-weight:800;color:#141413;">
                          #${p.rank}
                        </span>
                      </td>
                      <td valign="middle" style="padding-left:10px;">
                        <div style="font-size:14px;font-weight:800;color:#141413;line-height:1.25;">
                          ${escapeHtml(p.name)} <span style="font-weight:600;color:#6E6A61;">@${escapeHtml(p.handle)}</span>
                        </div>
                        <div style="margin-top:2px;font-size:12px;color:#55524B;">
                          ${escapeHtml(p.summary)}
                        </div>
                      </td>
                      <td align="right" valign="middle" style="white-space:nowrap;padding-left:8px;">
                        <div style="font-size:13px;font-weight:800;color:#141413;">${p.wins} wins</div>
                        <div style="margin-top:2px;font-size:11px;font-weight:700;color:#6E6A61;">${escapeHtml(p.bestWord)}</div>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>`;
    })
    .join("");

  const bodyHtml = `
    <p style="margin:0 0 12px 0;">
      Hey ${escapeHtml(firstName)},
    </p>
    <p style="margin:0 0 16px 0;">
      Busy week on Koala. We basically lived in the editor so you could have faster arena games, a proper endgame trainer, and a theme that won&apos;t burn your retinas at noon. No fluff — here&apos;s what just went live.
    </p>

    <!-- Since Launch Milestone Strip -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 18px 0;background-color:#FFFFFF;border:1px solid #EFECE4;border-radius:12px;">
      <tr>
        <td width="33.3%" align="center" style="padding:12px 8px;border-right:1px solid #EFECE4;">
          <div style="font-size:20px;font-weight:800;color:#141413;line-height:1.1;">${totalGames.toLocaleString("en-US")}</div>
          <div style="margin-top:3px;font-size:11px;font-weight:700;color:#6E6A61;text-transform:uppercase;letter-spacing:0.04em;">Games played</div>
        </td>
        <td width="33.3%" align="center" style="padding:12px 8px;border-right:1px solid #EFECE4;">
          <div style="font-size:20px;font-weight:800;color:#141413;line-height:1.1;">${totalWords.toLocaleString("en-US")}</div>
          <div style="margin-top:3px;font-size:11px;font-weight:700;color:#6E6A61;text-transform:uppercase;letter-spacing:0.04em;">Words played</div>
        </td>
        <td width="33.3%" align="center" style="padding:12px 8px;">
          <div style="font-size:20px;font-weight:800;color:#141413;line-height:1.1;">${totalBingos.toLocaleString("en-US")}</div>
          <div style="margin-top:3px;font-size:11px;font-weight:700;color:#6E6A61;text-transform:uppercase;letter-spacing:0.04em;">Bingos</div>
        </td>
      </tr>
    </table>

    <!-- Block 1: PostHog-style mascot spot + Canopy & Forge -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 16px 0;background-color:#FAF8F3;border:1px solid #EFECE4;border-radius:14px;">
      <tr>
        <td style="padding:16px 18px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr>
              <td width="76" valign="top" style="padding-right:14px;">
                <img src="${escapeHtml(arenaMascotUrl)}" alt="Koala cheering with arena trophy" width="76" height="76" style="display:block;width:76px;height:76px;border-radius:12px;background:#FFFFFF;border:1px solid #EFECE4;" />
              </td>
              <td valign="top">
                <div style="font-size:15px;font-weight:800;color:#141413;margin:0 0 5px 0;">
                  1. The Canopy Arena &amp; The Forge
                </div>
                <p style="margin:0 0 8px 0;font-size:13.5px;line-height:1.5;color:#3D3A34;">
                  Stop waiting around in the lobby for a match. Jump into <strong>The Canopy</strong> for non-stop queued arena games, live streaks, ratings, and trophies.
                </p>
                <p style="margin:0;font-size:13.5px;line-height:1.5;color:#3D3A34;">
                  We also built <strong>The Forge</strong> — playable endgame drills against Ackee that animate the winning line after every attempt, plus a Forge daily challenge.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <!-- Block 2: PostHog-style mascot spot + Light mode, Ackee Lab & Craft -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 20px 0;background-color:#FAF8F3;border:1px solid #EFECE4;border-radius:14px;">
      <tr>
        <td style="padding:16px 18px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr>
              <td width="76" valign="top" style="padding-right:14px;">
                <img src="${escapeHtml(craftMascotUrl)}" alt="Koala testing light mode and crisp board craft" width="76" height="76" style="display:block;width:76px;height:76px;border-radius:12px;background:#FFFFFF;border:1px solid #EFECE4;" />
              </td>
              <td valign="top">
                <div style="font-size:15px;font-weight:800;color:#141413;margin:0 0 5px 0;">
                  2. Light Mode, Smarter Bots &amp; 5-Ply Analysis
                </div>
                <p style="margin:0 0 8px 0;font-size:13.5px;line-height:1.5;color:#3D3A34;">
                  Flip between dark clubroom and crisp landing-page <strong>Light Mode</strong> in Settings. Meanwhile, <strong>Dropbear &amp; Gumleaf</strong> got deeper full-table search, and <strong>Ackee Lab</strong> now runs accuracy %, turning points, 5-ply sims, and <code>.gcg</code> imports.
                </p>
                <p style="margin:0;font-size:13.5px;line-height:1.5;color:#3D3A34;">
                  On mobile: finger tile dragging actually sticks now, recalled racks stay in alphagram order, and finished boards show clean rating deltas &amp; tenth-of-a-second clocks.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <!-- Block 3: Uncluttered Top 3 Spotlight -->
    <div style="font-size:15px;font-weight:800;color:#141413;margin:0 0 8px 0;">
      Top 3 on Koala last week
    </div>
    <p style="margin:0 0 12px 0;font-size:13px;color:#55524B;">
      299 completed matches across the clubroom — tip your hat to last week&apos;s top scorers:
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 14px 0;">
      ${spotlightRowsHtml}
    </table>

    <p style="margin:8px 0 0 0;font-size:14px;">
      See something annoying or have a feature wish? Just hit reply — I read every message.<br/><br/>
      <strong style="color:#141413;">Emmanuel Enyi</strong><br/>
      <span style="color:#6E6A61;font-size:13px;">Founder, Koala</span>
    </p>
  `;

  const html = renderEmailShell({
    preheader: "Canopy Arena, Light Mode, Ackee 5-ply reports & last week's Top 3 players — Emmanuel",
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
    "1. The Canopy Arena & The Forge",
    "- Jump into The Canopy for continuous queued matchmaking, live streaks, ratings, and trophies.",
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
