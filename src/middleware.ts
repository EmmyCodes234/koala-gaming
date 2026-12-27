import { NextRequest, NextResponse } from "next/server";

export function middleware(req: NextRequest) {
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
