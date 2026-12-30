import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { PrivateUser, SESSION_COOKIE_NAME, verifySessionToken } from "./authStore";

export function getBearerToken(req?: Request | NextRequest | null): string | null {
  if (!req) return null;
  const auth = req.headers.get("authorization") || req.headers.get("Authorization");
  if (!auth) return null;
  const m = auth.match(/^Bearer\s+(.+)$/i);
  const token = m?.[1]?.trim();
  return token || null;
}

export async function getCurrentUser(req?: Request | NextRequest | null): Promise<PrivateUser | null> {
  const bearer = getBearerToken(req);
  if (bearer) return verifySessionToken(bearer);
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function getSessionCookieToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export function isHttpsRequest(req: NextRequest): boolean {
  return (
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https" ||
    Boolean(req.headers.get("cf-visitor")?.includes("https"))
  );
}

/**
 * Defense-in-depth CSRF check for state-changing requests.
 * Rejects requests whose Origin (or Referer) does not match the target host.
 */
export function isSameOriginRequest(req: NextRequest): boolean {
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").split(",")[0].trim().toLowerCase();
  const allowedHosts = new Set<string>();
  if (host) allowedHosts.add(host);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (siteUrl) {
    try {
      allowedHosts.add(new URL(siteUrl).host.toLowerCase());
    } catch {
      // ignore invalid env URL
    }
  }

  const origin = req.headers.get("origin");
  if (origin) {
    if (origin === "null") return false;
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return allowedHosts.size === 0 || allowedHosts.has(originHost);
    } catch {
      return false;
    }
  }

  const referer = req.headers.get("referer");
  if (referer) {
    try {
      const refHost = new URL(referer).host.toLowerCase();
      return allowedHosts.size === 0 || allowedHosts.has(refHost);
    } catch {
      return false;
    }
  }

  // Non-browser curl/same-server requests without Origin/Referer: only allow if Sec-Fetch-Site isn't cross-site.
  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }
  return true;
}

export function attachSessionCookie(
  res: NextResponse,
  token: string,
  isHttps = false,
): NextResponse {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps || process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
