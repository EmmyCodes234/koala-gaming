import { NextRequest, NextResponse } from "next/server";
import { appendLobbyChat, listLobbyChat } from "@/server/chatStore";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { readJsonBody } from "@/server/httpBody";
import { getClientIp, rateLimit } from "@/server/rateLimit";

export async function GET(req: NextRequest) {
  return NextResponse.json(
    { messages: await listLobbyChat() },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user || user.isGuest) {
    return NextResponse.json(
      {
        error: user?.isGuest
          ? "Create a free account to chat in the clubroom."
          : "Sign in to chat in the clubroom.",
      },
      { status: 401 },
    );
  }

  const ip = getClientIp(req);
  const limited = rateLimit(`chat::${user.id}::${ip}`, 20, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Slow down." }, { status: 429 });
  }

  let body: { text?: unknown };
  try {
    body = (await readJsonBody<{ text?: unknown }>(req, 2_048)) ?? {};
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const text = (typeof body.text === "string" ? body.text : "").trim().slice(0, 240);
  if (!text) {
    return NextResponse.json({ error: "Message cannot be empty." }, { status: 400 });
  }
  const msg = await appendLobbyChat({
    sender: user.fullName,
    handle: user.handle,
    avatarUrl: user.avatarUrl,
    countryCode: user.countryCode,
    highestBadgeId: user.highestBadgeId ?? undefined,
    isFoundingPlayer: user.isFoundingPlayer ?? undefined,
    text,
  });
  return NextResponse.json({ message: msg });
}
