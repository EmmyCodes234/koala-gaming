import { api } from "../../convex/_generated/api";
import { convexMutation, convexPublicQuery } from "./convex";

export interface LobbyChatMessage {
  id: string;
  sender: string;
  handle: string;
  avatarUrl: string;
  countryCode: string;
  text: string;
  time: string;
  createdAt: number;
}

export async function listLobbyChat(): Promise<LobbyChatMessage[]> {
  return await convexPublicQuery<LobbyChatMessage[]>(api.chat.listLobby, { limit: 80 });
}

export async function appendLobbyChat(
  msg: Omit<LobbyChatMessage, "id" | "time" | "createdAt">,
): Promise<LobbyChatMessage> {
  const now = Date.now();
  const d = new Date(now);
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const entry: LobbyChatMessage = {
    ...msg,
    id: `lc_${now}_${Math.random().toString(36).slice(2, 6)}`,
    time,
    createdAt: now,
  };
  await convexMutation(api.chat.postLobby, { message: entry });
  return entry;
}
