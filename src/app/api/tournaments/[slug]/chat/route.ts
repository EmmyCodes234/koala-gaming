import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/server/httpAuth";
import { getClientIp, rateLimit } from "@/server/rateLimit";
import {
  closeTournamentPoll,
  createTournamentPoll,
  deleteTournamentChat,
  editTournamentChat,
  postTournamentChat,
  postTournamentVoice,
  reactTournamentChat,
  reportTournamentChat,
  voteTournamentPoll,
} from "@/server/tournamentStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { slug } = await context.params;
  const ip = getClientIp(req);
  const limited = rateLimit(`trn_chat_post::${user.id}::${ip}`, 30, 60_000);
  if (!limited.allowed) {
    return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  }
  const body = (await req.json().catch(() => ({}))) as {
    text?: string;
    action?: string;
    id?: string;
    emoji?: string;
    optionId?: string;
    parentId?: string;
    question?: string;
    options?: string[];
    audio?: string;
    durationSec?: number;
  };
  try {
    return await dispatchChatAction(body, slug, user);
  } catch (err) {
    console.error("[chat] unhandled error", err);
    return NextResponse.json(
      { error: "Chat had a hiccup — please try sending again." },
      { status: 500 },
    );
  }
}

async function dispatchChatAction(
  body: {
    text?: string;
    action?: string;
    id?: string;
    emoji?: string;
    optionId?: string;
    parentId?: string;
    question?: string;
    options?: string[];
    audio?: string;
    durationSec?: number;
  },
  slug: string,
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
) {
  const fail = (res: { error: string; status: number }) =>
    NextResponse.json({ error: res.error }, { status: res.status });
  const ok = (extra?: Record<string, unknown>) =>
    NextResponse.json({ ok: true, ...extra }, { headers: { "Cache-Control": "no-store" } });

  switch (body.action) {
    case "delete": {
      const res = await deleteTournamentChat({ slug, actor: user, chatId: body.id ?? "" });
      return res.ok ? ok() : fail(res);
    }
    case "react": {
      const res = await reactTournamentChat({
        slug,
        user,
        chatId: body.id ?? "",
        emoji: body.emoji ?? "",
      });
      return res.ok ? ok() : fail(res);
    }
    case "voice": {
      const res = await postTournamentVoice({
        slug,
        user,
        audio: body.audio ?? "",
        durationSec: typeof body.durationSec === "number" ? body.durationSec : 0,
      });
      return res.ok ? ok({ item: res.item }) : fail(res);
    }
    case "edit": {
      const res = await editTournamentChat({
        slug,
        user,
        chatId: body.id ?? "",
        text: body.text ?? "",
      });
      return res.ok ? ok() : fail(res);
    }
    case "report": {
      const res = await reportTournamentChat({ slug, user, chatId: body.id ?? "" });
      return res.ok ? ok() : fail(res);
    }
    case "poll_create": {
      const res = await createTournamentPoll({
        slug,
        actor: user,
        question: body.question ?? "",
        options: Array.isArray(body.options) ? body.options : [],
      });
      return res.ok ? ok({ item: res.item }) : fail(res);
    }
    case "poll_vote": {
      const res = await voteTournamentPoll({
        slug,
        user,
        chatId: body.id ?? "",
        optionId: body.optionId ?? "",
      });
      return res.ok ? ok() : fail(res);
    }
    case "poll_close": {
      const res = await closeTournamentPoll({ slug, actor: user, chatId: body.id ?? "" });
      return res.ok ? ok() : fail(res);
    }
    default: {
      const res = await postTournamentChat({
        slug,
        user,
        text: body.text ?? "",
        parentId: body.parentId,
      });
      return res.ok ? ok({ item: res.item }) : fail(res);
    }
  }
}
