"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { QrScorecard } from "@/server/tournamentStore";
import { AppShell } from "../AppShell";
import { ErrorBanner, Panel } from "../lobby/LobbyBits";

export function ScorecardsClient({ slug }: { slug: string }) {
  const [cards, setCards] = useState<QrScorecard[]>([]);
  const [qrByUser, setQrByUser] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/tournaments/${slug}/qr-cards`, { cache: "no-store" });
        const data = (await res.json()) as { cards?: QrScorecard[]; error?: string };
        if (!res.ok) {
          setError(data.error ?? "Could not load scorecards.");
          return;
        }
        const list = data.cards ?? [];
        if (cancelled) return;
        setCards(list);
        const entries = await Promise.all(
          list.map(async (card) => {
            try {
              const url = await QRCode.toDataURL(card.url, { margin: 1, width: 220 });
              return [card.userId, url] as const;
            } catch {
              return [card.userId, ""] as const;
            }
          }),
        );
        if (!cancelled) setQrByUser(Object.fromEntries(entries));
      } catch {
        setError("Could not reach Koala. Check your connection and reload.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return (
    <AppShell active="tournaments">
      <div className="mx-auto w-full max-w-[920px] px-4 pt-8 pb-14">
        <div className="mb-3 text-[12.5px] text-muted">
          <Link href={`/tournaments/${slug}?mode=director`} className="font-semibold hover:text-ink">
            &larr; Back to run sheet
          </Link>
        </div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div>
            <h1 className="text-[20px] font-bold text-ink">Printable scorecards</h1>
            <p className="mt-0.5 max-w-[560px] text-[12.5px] text-muted">
              One card per player. Players scan their own QR code after the game to enter both
              scores. Print before the event — the cards work for every round, and survive
              re-pairings or division moves.
            </p>
          </div>
          <button
            type="button"
            disabled={loading || cards.length === 0}
            onClick={() => window.print()}
            className="koala-btn-amber min-h-[44px] cursor-pointer rounded-[10px] px-5 text-[13px] font-extrabold disabled:opacity-50"
          >
            Print scorecards
          </button>
        </div>

        <ErrorBanner message={error} onDismiss={() => setError(null)} />

        {loading ? (
          <Panel className="p-6 text-[13.5px] text-muted">Preparing scorecards…</Panel>
        ) : cards.length === 0 ? (
          <Panel className="p-6 text-[13.5px] text-muted">
            No entered players yet. Add players first, then print their scorecards.
          </Panel>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-2">
            {cards.map((card) => (
              <div
                key={card.userId}
                className="rounded-[12px] border border-line bg-surface p-4 text-center print:break-inside-avoid print:border-black/30"
              >
                <div title={card.name} className="text-[14px] font-bold break-words text-ink">@{card.handle}</div>
                <div className="text-[12px] text-muted">
                  {card.divisionName}
                </div>
                <div className="mt-2 text-[11px] font-semibold tracking-wide text-muted uppercase">
                  Scan after your game
                </div>
                {qrByUser[card.userId] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={qrByUser[card.userId]}
                    alt={`Score entry QR code for ${card.handle}`}
                    width={148}
                    height={148}
                    className="mx-auto mt-1"
                  />
                ) : (
                  <div className="mx-auto mt-2 flex h-[148px] w-[148px] items-center justify-center rounded-[8px] border border-dashed border-line text-[11px] text-muted">
                    QR unavailable
                  </div>
                )}
                <div className="mt-1 text-[11px] break-all text-muted">{card.url}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
