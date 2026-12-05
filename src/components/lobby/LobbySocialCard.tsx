"use client";

import Link from "next/link";
import { useState } from "react";
import { KOALA_BOTS, type KoalaBot } from "@/lib/scrabbleData";
import { playTactileCue } from "@/lib/soundEffects";
import type { PublicUser } from "@/server/authStore";
import type { LobbyChatMessage } from "@/server/chatStore";
import { CountryFlag } from "../CountryFlag";
import { PlayerAvatar } from "../PlayerAvatar";

export function LobbySocialCard({
  user,
  onlinePlayers,
  lobbyChat,
  chatInput,
  onChatInputChange,
  onSendChat,
  onInvite,
  onPlayBot,
  onSignIn,
  onSignUp,
}: {
  user: PublicUser | null;
  onlinePlayers: PublicUser[];
  lobbyChat: LobbyChatMessage[];
  chatInput: string;
  onChatInputChange: (value: string) => void;
  onSendChat: (event: React.FormEvent) => void;
  onInvite: () => void;
  onPlayBot: (bot: KoalaBot) => void;
  onSignIn: () => void;
  onSignUp: () => void;
}) {
  const [tab, setTab] = useState<"players" | "chat">("players");

  return (
    <section className="flex min-w-0 flex-col rounded-[16px] border border-white/[0.05] bg-[#262421] p-4">
      <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-[#21201D] p-1 text-xs font-bold">
        <button
          type="button"
          onClick={() => {
            playTactileCue("tick");
            setTab("players");
          }}
          className={`min-h-[38px] cursor-pointer rounded-[8px] px-1 py-1.5 transition duration-150 ${
            tab === "players"
              ? "bg-white/[0.06] text-white"
              : "text-[#9E998E] hover:text-white"
          }`}
        >
          Players ({onlinePlayers.length + KOALA_BOTS.length})
        </button>
        <button
          type="button"
          onClick={() => {
            playTactileCue("tick");
            setTab("chat");
          }}
          className={`min-h-[38px] cursor-pointer rounded-[8px] px-1 py-1.5 transition duration-150 ${
            tab === "chat" ? "bg-white/[0.06] text-white" : "text-[#9E998E] hover:text-white"
          }`}
        >
          Lobby chat
        </button>
      </div>

      {tab === "players" ? (
        <div className="mt-2 divide-y divide-white/[0.05]">
          {onlinePlayers.slice(0, 3).map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between gap-3 px-1 py-3"
            >
              <div className="flex min-w-0 items-center gap-2">
                <PlayerAvatar
                  src={p.avatarUrl}
                  name={p.fullName}
                  size={30}
                  statusDot={p.online ? "online" : null}
                />
                <div className="min-w-0 text-xs">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Link
                      href={`/u/${encodeURIComponent(p.handle)}`}
                      className="min-w-0 break-words font-bold text-white hover:text-[#F5B800]"
                    >
                      @{p.handle}
                    </Link>
                    <CountryFlag code={p.countryCode} size={12} />
                  </div>
                  <div className="break-words text-[11px] tabular-nums text-[#9E998E]">
                    {p.ratings.cswRapid} · {p.online ? "Online" : "Club member"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onInvite}
                className="min-h-[34px] shrink-0 cursor-pointer rounded-[8px] px-2.5 text-[11px] font-bold text-[#9E998E] transition hover:bg-white/[0.05] hover:text-white"
              >
                Invite
              </button>
            </div>
          ))}

          {KOALA_BOTS.slice(0, onlinePlayers.length >= 2 ? 2 : 4).map((bot) => (
            <div
              key={bot.id}
              className="flex items-center justify-between gap-3 px-1 py-3"
            >
              <div className="flex min-w-0 items-center gap-2">
                <PlayerAvatar src={bot.avatarUrl} name={bot.name} size={30} statusDot="online" />
                <div className="min-w-0 text-xs">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="min-w-0 break-words font-bold text-white">{bot.name}</span>
                    <CountryFlag code={bot.countryCode} size={12} />
                    <span className="font-semibold tabular-nums text-[#9E998E]">{bot.rating}</span>
                  </div>
                  <div className="break-words text-[11px] text-[#8C877D]">{bot.tag} Bot</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onPlayBot(bot)}
                className="min-h-[34px] shrink-0 cursor-pointer rounded-[8px] px-2.5 text-[11px] font-bold text-[#6AD1A3] transition hover:bg-white/[0.05] hover:text-white"
              >
                Play
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-3 flex min-h-0 flex-1 flex-col justify-between">
          <div className="max-h-56 divide-y divide-white/[0.05] overflow-y-auto pr-0.5 sm:max-h-64">
            {lobbyChat.length === 0 ? (
              <p className="rounded-[10px] bg-[#2E2C28] p-3 text-center text-xs text-[#9E998E]">
                Clubroom chat is quiet — say hello to start a conversation.
              </p>
            ) : (
              lobbyChat.map((c) => (
                <div
                  key={c.id}
                  className="flex items-start gap-2.5 px-1 py-3 text-xs"
                >
                  <PlayerAvatar src={c.avatarUrl} name={c.sender} size={22} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="min-w-0 break-words font-bold text-[#F5B800]">@{c.handle}</span>
                      <CountryFlag code={c.countryCode} size={12} />
                      <span className="ml-auto shrink-0 text-[10px] text-[#8C877D]">{c.time}</span>
                    </div>
                    <p className="mt-0.5 break-words text-[#E6E2D8]">{c.text}</p>
                  </div>
                </div>
              ))
            )}
          </div>

          {user && !user.isGuest ? (
            <form onSubmit={onSendChat} className="mt-2.5 flex gap-1.5">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => onChatInputChange(e.target.value)}
                placeholder="Say hello..."
                maxLength={280}
                className="min-h-[38px] min-w-0 flex-1 rounded-[9px] border border-white/[0.1] bg-[#21201D] px-3 py-2 text-xs text-white placeholder:text-[#8C877D] focus:border-[#F5B800] focus:outline-none"
              />
              <button
                type="submit"
                className="koala-btn-amber min-h-[38px] cursor-pointer rounded-[9px] px-3.5 py-2 text-xs font-extrabold"
              >
                Send
              </button>
            </form>
          ) : (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-white/[0.07] bg-[#21201D] px-3 py-2 text-xs">
              <span className="text-[#9E998E]">Sign in to join clubroom chat</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onSignIn}
                  className="koala-btn-slate min-h-[32px] cursor-pointer rounded-[8px] px-2.5 py-1 text-[11px] font-bold"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={onSignUp}
                  className="koala-btn-amber min-h-[32px] cursor-pointer rounded-[8px] px-2.5 py-1 text-[11px] font-extrabold"
                >
                  Sign up
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
