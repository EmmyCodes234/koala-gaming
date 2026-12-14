"use client";

import type { PublicUser } from "@/server/authStore";
import type { LobbyChatMessage } from "@/server/chatStore";
import { openPlayersDrawer } from "../AppShell";
import { useAuth } from "../AuthProvider";
import { CountryFlag } from "../CountryFlag";
import { BadgeMedal } from "../badges/BadgeMedal";
import { FoundingBadge } from "../badges/FoundingBadge";
import { PlayerAvatar } from "../PlayerAvatar";

export function LobbySocialCard({
  user,
  lobbyChat,
  chatInput,
  onChatInputChange,
  onSendChat,
  onSignIn,
  onSignUp,
  embedded = false,
}: {
  user: PublicUser | null;
  lobbyChat: LobbyChatMessage[];
  chatInput: string;
  onChatInputChange: (value: string) => void;
  onSendChat: (event: React.FormEvent) => void;
  onSignIn: () => void;
  onSignUp: () => void;
  /** Rendered inside the Players/Chat tab panel: no own card or header. */
  embedded?: boolean;
}) {
  const { clubroomPlayers } = useAuth();
  const onlineNow = clubroomPlayers.filter((p) => p.online);
  const onlineLabel =
    onlineNow.length === 0
      ? "Nobody else online"
      : onlineNow.length <= 3
        ? onlineNow.map((p) => `@${p.handle}`).join(", ")
        : `${onlineNow
            .slice(0, 3)
            .map((p) => `@${p.handle}`)
            .join(", ")} +${onlineNow.length - 3}`;

  return (
    <section
      className={
        embedded
          ? "flex min-w-0 flex-col"
          : "flex min-w-0 flex-col rounded-[16px] border border-line bg-surface p-4"
      }
    >
      {!embedded ? (
        <>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold text-ink">Lobby chat</h2>
        <button
          type="button"
          onClick={() => openPlayersDrawer()}
          title="See who is online"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald/12 px-2 py-1 text-[10.5px] font-bold tabular-nums text-emerald-ink transition hover:bg-emerald/20"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full bg-emerald ${
              onlineNow.length > 0 ? "animate-live-breath" : ""
            }`}
          />
          {onlineNow.length} online
        </button>
      </div>

      <button
        type="button"
        onClick={() => openPlayersDrawer()}
        className="mt-2.5 flex w-full items-center gap-2 rounded-[10px] border border-line bg-surface-2 px-2.5 py-2 text-left transition hover:bg-wash"
      >
        {onlineNow.length > 0 ? (
          <span className="flex shrink-0 -space-x-1.5">
            {onlineNow.slice(0, 4).map((p) => (
              <PlayerAvatar
                key={p.id}
                src={p.avatarUrl}
                name={p.fullName}
                size={22}
                className="ring-2 ring-surface-2"
              />
            ))}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-ink-2">
          {onlineLabel}
        </span>
        <span className="shrink-0 text-[11px] font-bold text-ink-3">
          See all →
        </span>
      </button>
        </>
      ) : null}

      <div className={`${embedded ? "" : "mt-3 "}flex min-h-0 flex-1 flex-col justify-between`}>
        <div className="max-h-56 divide-y divide-line overflow-y-auto pr-0.5 sm:max-h-64">
          {lobbyChat.length === 0 ? (
            <p className="rounded-[10px] bg-surface-2 p-3 text-center text-xs text-muted">
              Clubroom chat is quiet — say hello to start a conversation.
            </p>
          ) : (
            lobbyChat.map((c) => (
              <div key={c.id} className="flex items-start gap-2.5 px-1 py-3 text-xs">
                <PlayerAvatar src={c.avatarUrl} name={c.sender} size={22} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="min-w-0 break-words font-bold text-ink">@{c.handle}</span>
                    <CountryFlag code={c.countryCode} size={12} />
                    {c.isFoundingPlayer && <FoundingBadge size={15} />}
                    {c.highestBadgeId && <BadgeMedal badgeId={c.highestBadgeId} size={15} />}
                    <span className="ml-auto shrink-0 text-[10px] text-muted-2">{c.time}</span>
                  </div>
                  <p className="mt-0.5 break-words text-ink-2">{c.text}</p>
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
              className="min-h-[38px] min-w-0 flex-1 rounded-[9px] border border-line-strong bg-rail px-3 py-2 text-xs text-ink placeholder:text-muted-2 focus:border-gold focus:outline-none"
            />
            <button
              type="submit"
              className="koala-btn-amber min-h-[38px] cursor-pointer rounded-[9px] px-3.5 py-2 text-xs font-extrabold"
            >
              Send
            </button>
          </form>
        ) : (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-rail px-3 py-2 text-xs">
            <span className="text-muted">Sign in to join clubroom chat</span>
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
    </section>
  );
}
