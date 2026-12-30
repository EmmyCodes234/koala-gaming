import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { BodyTooLargeError, InvalidJsonError, readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { getUserByHandle } from "@/server/authStore";
import { awardAchievements } from "@/server/achievements";

const ADMIN_HANDLES = new Set(["kingso33"]);

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user || user.isGuest) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (!ADMIN_HANDLES.has(user.handle.toLowerCase())) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  const ip = getClientIp(req);
  const limited = rateLimit(`admin_beta::${user.id}::${ip}`, 30, 60_000);
  if (!limited.allowed) return NextResponse.json({ error: "Too many requests." }, { status: 429 });

  let body: any = {};
  try {
    body = (await readJsonBody<any>(req, 4 * 1024)) ?? {};
  } catch (err) {
    if (err instanceof BodyTooLargeError || err instanceof InvalidJsonError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  const handle = String(body.handle ?? "").trim().replace(/^@/, "").toLowerCase();
  if (!handle) return NextResponse.json({ error: "Handle is required." }, { status: 400 });

  const target = await getUserByHandle(handle);
  if (!target) return NextResponse.json({ error: `No player found for @${handle}.` }, { status: 404 });

  await awardAchievements(target.id, [{ badgeId: "beta_tester", detail: "Beta tester" }]);
  return NextResponse.json({ ok: true, handle: target.handle, name: target.fullName }, { headers: { "Cache-Control": "no-store" } });
}
