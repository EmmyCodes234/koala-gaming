import { NextRequest, NextResponse } from "next/server";

export function middleware(req: NextRequest) {
  // leagues.koalas.lol is the Koala League clubhouse, served by this same app
  // from /leagues (single deployment, standalone subdomain).
  const host = (req.headers.get("host") || "").split(":")[0].trim().toLowerCase();
  const { pathname: leaguePath } = req.nextUrl;
  if (
    host === "leagues.koalas.lol" &&
    !leaguePath.startsWith("/api/") &&
    !leaguePath.startsWith("/_next/") &&
    !leaguePath.startsWith("/illustrations/") &&
    !leaguePath.startsWith("/og/") &&
    !leaguePath.startsWith("/stickers/") &&
    !leaguePath.startsWith("/icons/") &&
    !leaguePath.startsWith("/team/") &&
    !/\.[a-z0-9]+$/i.test(leaguePath) &&
    !leaguePath.startsWith("/leagues")
  ) {
    const url = req.nextUrl.clone();
    url.pathname = leaguePath === "/" ? "/leagues" : `/leagues${leaguePath}`;
    return NextResponse.rewrite(url);
  }

  if (process.env.KOALA_MAINTENANCE !== "1") return NextResponse.next();

  const { pathname } = req.nextUrl;
  // Allow the paused page, static assets, and health checks.
  if (
    pathname === "/paused" ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/health") ||
    pathname === "/favicon.ico" ||
    pathname === "/icon.svg" ||
    pathname === "/apple-touch-icon.svg" ||
    pathname === "/manifest.webmanifest" ||
    pathname.startsWith("/stickers/") ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/koala")
  ) {
    return NextResponse.next();
  }

  const url = req.nextUrl.clone();
  url.pathname = "/paused";
  url.search = "";
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
