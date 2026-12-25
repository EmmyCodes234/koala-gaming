import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import { deleteTournamentChat, postTournamentChat } from "@/server/tournamentStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { slug } = await context.params;
  const ip = getClientIp(req);
  const limited = rateLimit(`trn_chat_post::${user.id}::${ip}`, 30, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  }
  const body = (await req.json().catch(() => ({}))) as { text?: string; action?: string; id?: string };
  if (body.action === "delete") {
    const res = await deleteTournamentChat({ slug, actor: user, chatId: body.id ?? "" });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }
  const res = await postTournamentChat({ slug, user, text: body.text ?? "" });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
  return NextResponse.json({ ok: true, item: res.item }, { headers: { "Cache-Control": "no-store" } });
}
