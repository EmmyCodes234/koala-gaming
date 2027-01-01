import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { enqueuePush } from "@/server/push";

/** Send a test push to the signed-in user's registered devices. */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const ip = getClientIp(req);
  const limited = rateLimit(`push-test::${user.id}::${ip}`, 5, 60_000);
  if (!limited.allowed) return NextResponse.json({ error: "Too many tests. Slow down." }, { status: 429 });
  const jobId = await enqueuePush({
    userId: user.id,
    kind: "test",
    category: "account",
    title: "Koala notifications are on",
    body: "Alerts and lock-screen updates are ready for your games.",
    url: "play",
    data: { test: true },
    priority: "high",
    channelId: "default",
    dedupeKey: `test:${user.id}:${Date.now()}`,
  });
  return NextResponse.json({ ok: true, queued: Boolean(jobId) });
}
