import { NextRequest, NextResponse } from "next/server";
import { COUNTRIES } from "@/lib/countries";
import { isSafeAvatarUrl, listRegisteredPlayers, updateUserProfile } from "@/server/authStore";
import { sanitizePreferences } from "@/lib/preferences";
import { computeUserStats } from "@/server/gameStore";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { readJsonBody } from "@/server/httpBody";

const VALID_COUNTRIES = new Set(COUNTRIES.map((c) => c.code));

function withAppearanceCookie(
  response: NextResponse,
  appearance: string | undefined,
): NextResponse {
  if (appearance === "dark" || appearance === "light" || appearance === "system") {
    response.cookies.set("koala-appearance", appearance, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
  }
  return response;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser(req);
    const lite = req.nextUrl.searchParams.get("lite") === "1";
    const includePlayers = req.nextUrl.searchParams.get("players") !== "0";
    // Public player list: never expose email or private fields.
    const onlinePlayers = includePlayers ? await listRegisteredPlayers(user?.id) : [];
    const stats = user && !lite ? await computeUserStats(user.id) : null;
    const response = NextResponse.json(
      { user, stats, onlinePlayers },
      { headers: { "Cache-Control": "no-store" } },
    );
    return withAppearanceCookie(response, user?.preferences?.appearance);
  } catch {
    return NextResponse.json(
      { user: null, stats: null, onlinePlayers: [], error: "Service temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function PATCH(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const ip = getClientIp(req);
  const limited = rateLimit(`profile::${user.id}::${ip}`, 30, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Too many changes. Slow down." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await readJsonBody(req, 70_000);
  } catch {
    return NextResponse.json({ error: "Profile payload too large or invalid." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "Invalid profile payload." }, { status: 400 });
  }

  const patch = body as {
    fullName?: unknown;
    countryCode?: unknown;
    bio?: unknown;
    avatarUrl?: unknown;
    preferences?: unknown;
  };

  if (patch.fullName !== undefined) {
    if (typeof patch.fullName !== "string" || patch.fullName.trim().length < 2 || patch.fullName.trim().length > 60) {
      return NextResponse.json({ error: "Full name must be between 2 and 60 characters." }, { status: 400 });
    }
  }
  if (patch.countryCode !== undefined) {
    if (typeof patch.countryCode !== "string" || !VALID_COUNTRIES.has(patch.countryCode.trim().toUpperCase())) {
      return NextResponse.json({ error: "Select a valid country." }, { status: 400 });
    }
  }
  if (patch.avatarUrl !== undefined) {
    if (typeof patch.avatarUrl !== "string" || !isSafeAvatarUrl(patch.avatarUrl)) {
      return NextResponse.json({ error: "Invalid avatar URL or image too large." }, { status: 400 });
    }
  }
  if (patch.preferences !== undefined && (typeof patch.preferences !== "object" || patch.preferences === null)) {
    return NextResponse.json({ error: "Invalid preferences payload." }, { status: 400 });
  }

  const updated = await updateUserProfile(user.id, {
    fullName: typeof patch.fullName === "string" ? patch.fullName : undefined,
    countryCode: typeof patch.countryCode === "string" ? patch.countryCode : undefined,
    bio: typeof patch.bio === "string" ? patch.bio : undefined,
    avatarUrl: typeof patch.avatarUrl === "string" ? patch.avatarUrl : undefined,
    preferences: patch.preferences !== undefined ? sanitizePreferences(patch.preferences) : undefined,
  });
  if (!updated) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }
  return withAppearanceCookie(
    NextResponse.json({ user: updated }),
    updated.preferences?.appearance,
  );
}
