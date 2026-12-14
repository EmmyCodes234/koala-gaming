"use client";

import { useEffect, useMemo, useState } from "react";
import type { PublicUser } from "@/server/authStore";
import type { LobbyChatMessage } from "@/server/chatStore";
import { useAuth } from "../AuthProvider";
import { LobbySocialCard } from "./LobbySocialCard";
import { usePlayerSearch } from "./lobbyApi";
import { RosterRow } from "./RosterRow";

/**
 * Desktop lobby rail: who is here (players, searchable, flair visible) and
 * the clubroom chat, behind Woogles-style tabs. Mobile starts on chat,
 * where the conversation already lived.
 */
export function PlayersPanel({
  user,
  lobbyChat,
  chatInput,
  onChatInputChange,
  onSendChat,
  onSignIn,
  onSignUp,
}: {
  user: PublicUser | null;
  lobbyChat: LobbyChatMessage[];
  chatInput: string;
  onChatInputChange: (value: string) => void;
  onSendChat: (event: React.FormEvent) => void;
  onSignIn: () => void;
  onSignUp: () => void;
}) {
  const { clubroomPlayers } = useAuth();
  const [tab, setTab] = useState<"players" | "chat">("players");
  const [searchText, setSearchText] = useState("");

  useEffect(() => {
    if (window.matchMedia("(max-width: 1023px)").matches) setTab("chat");
  }, []);

  const onlineCount = useMemo(
    () => clubroomPlayers.filter((p) => p.online).length,
    [clubroomPlayers],
  );
  const roster = useMemo(() => {
    const term = searchText.trim().toLowerCase();
    return [...clubroomPlayers]
      .sort((a, b) => Number(b.online) - Number(a.online))
      .filter(
        (p) =>
          !term ||
          p.fullName.toLowerCase().includes(term) ||
          p.handle.toLowerCase().includes(term),
      );
  }, [clubroomPlayers, searchText]);

  // Server suggestions find any registered player, not just clubroom rows.
  const { suggestions, searching } = usePlayerSearch(searchText);
  const extraPlayers = useMemo(() => {
    const ids = new Set(clubroomPlayers.map((p) => p.id));
    return suggestions.filter((p) => !ids.has(p.id));
  }, [suggestions, clubroomPlayers]);

  const tabClass = (active: boolean) =>
    `min-h-[38px] flex-1 cursor-pointer border-b-2 px-2 text-[11px] font-bold tracking-[0.08em] uppercase transition ${
      active ? "border-gold-ink text-ink" : "border-transparent text-muted hover:text-ink"
    }`;

  return (
    <section className="flex min-w-0 flex-col rounded-[16px] border border-line bg-surface">
      <div className="flex items-center border-b border-line px-3" role="tablist" aria-label="Lobby panel">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "players"}
          onClick={() => setTab("players")}
          className={tabClass(tab === "players")}
        >
          Players
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "chat"}
          onClick={() => setTab("chat")}
          className={tabClass(tab === "chat")}
        >
          Chat
        </button>
        <span className="shrink-0 pr-1 text-[11px] font-bold tabular-nums text-emerald-ink">
          {onlineCount} online
        </span>
      </div>

      {tab === "players" ? (
        <div className="p-3.5">
          <input
            type="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Search players"
            aria-label="Search players"
            className="min-h-[38px] w-full rounded-[10px] border border-line bg-rail px-3 text-xs text-ink placeholder:text-muted-2 focus:border-gold focus:outline-none"
          />
          <div className="mt-3 max-h-[420px] divide-y divide-line/70 overflow-y-auto pr-0.5">
            {roster.length === 0 && extraPlayers.length === 0 ? (
              <p className="px-1 py-4 text-center text-[12px] text-muted">
                {searching
                  ? "Searching…"
                  : searchText
                    ? "No players match that search."
                    : "Nobody else is online right now."}
              </p>
            ) : (
              <>
                {roster.map((p) => (
                  <RosterRow key={p.id} player={p} isSelf={user?.id === p.id} />
                ))}
                {extraPlayers.length > 0 && (
                  <>
                    <div className="px-1 pt-3 pb-1 text-[10.5px] font-extrabold tracking-wide text-muted-2 uppercase">
                      All players
                    </div>
                    {extraPlayers.map((p) => (
                      <RosterRow key={p.id} player={p} isSelf={user?.id === p.id} />
                    ))}
                  </>
                )}
                {searching && (
                  <p className="px-1 py-2 text-center text-[11px] text-muted-2">Searching…</p>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="p-3.5">
          <LobbySocialCard
            embedded
            user={user}
            lobbyChat={lobbyChat}
            chatInput={chatInput}
            onChatInputChange={onChatInputChange}
            onSendChat={onSendChat}
            onSignIn={onSignIn}
            onSignUp={onSignUp}
          />
        </div>
      )}
    </section>
  );
}
