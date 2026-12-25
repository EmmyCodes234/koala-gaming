"use client";

import { useState } from "react";
import { formatRelativeAge, type TournamentChatItem } from "@/lib/tournaments";
import { openAuthModal } from "../AppShell";
import { useAuth } from "../AuthProvider";

export function TournamentChat({
  slug,
  messages,
  isCrew = false,
  onChanged,
}: {
  slug: string;
  messages: TournamentChatItem[];
  isCrew?: boolean;
  onChanged: () => void;
}) {
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const post = async () => {
    const clean = text.trim();
    if (!clean || busy) return;
    if (!user) {
      openAuthModal("signin");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/tournaments/${slug}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        if (res.status === 401) {
          setError("Your session expired. Sign in again to chat.");
          openAuthModal("signin");
        } else {
          setError(data.error ?? "Could not send that message.");
        }
        return;
      }
      setText("");
      onChanged();
    } catch {
      setError("Network error — message not sent.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      const res = await fetch(`/api/tournaments/${slug}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id }),
      });
      if (res.ok) onChanged();
    } catch {
      // Refresh will reconcile; deletion is best-effort from here.
      onChanged();
    }
  };

  const isCrewViewer = isCrew;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-3 max-lg:max-h-[320px]">
        {messages.length === 0 ? (
          <p className="text-[12.5px] text-muted">
            No messages yet. Say hello — pairings and results still appear in the room feed.
          </p>
        ) : (
          [...messages].slice(-40).reverse().map((m) => {
            const mine = user?.id !== undefined && m.userId === user.id;
            const canDelete = mine || isCrewViewer;
            return (
              <div key={m.id} className="group">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className={`text-[12px] font-bold ${m.isCrew ? "text-gold-ink" : "text-ink-2"}`}>
                    @{m.handle}
                  </span>
                  {m.isCrew && (
                    <span className="rounded-full bg-gold/15 px-1.5 py-px text-[9.5px] font-bold text-gold-ink">
                      Director
                    </span>
                  )}
                  <span className="text-[10.5px] tabular-nums text-muted-2">
                    {formatRelativeAge(m.createdAt)}
                  </span>
                  {canDelete && (
                    <button
                      type="button"
                      aria-label="Delete message"
                      onClick={() => void remove(m.id)}
                      className="cursor-pointer text-[10.5px] font-semibold text-muted-2 opacity-0 transition group-hover:opacity-100 hover:text-crimson-ink"
                    >
                      Delete
                    </button>
                  )}
                </div>
                <p className="mt-0.5 text-[13px] leading-snug break-words text-ink-2">{m.text}</p>
              </div>
            );
          })
        )}
      </div>
      {error && (
        <p role="alert" className="px-4 pb-1 text-[11.5px] font-semibold text-crimson-ink">
          {error}
        </p>
      )}
      <form
        className="flex shrink-0 items-center gap-2 border-t border-line px-3 py-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          void post();
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          placeholder={user ? "Message the room…" : "Sign in to chat"}
          aria-label="Message the room"
          className="min-h-[40px] min-w-0 flex-1 rounded-[8px] border border-line-strong bg-rail px-3 text-[13px] text-ink placeholder:text-muted-2 focus:border-gold focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="koala-btn-amber min-h-[40px] shrink-0 cursor-pointer rounded-[8px] px-4 text-[12.5px] font-extrabold disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}
