import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/server/httpAuth";
import { readVoiceNote } from "@/server/voiceStore";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> },
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const { fileId } = await context.params;
  if (!fileId || fileId.includes("/") || fileId.includes("\\")) {
    return NextResponse.json({ error: "Invalid file id." }, { status: 400 });
  }
  const data = await readVoiceNote(fileId);
  if (!data) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return new NextResponse(new Uint8Array(data), {
    headers: { "Content-Type": "audio/webm" },
  });
}
