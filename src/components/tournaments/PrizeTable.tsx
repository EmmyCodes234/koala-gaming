"use client";

import { useEffect, useRef, useState } from "react";
import {
  computePrizeAwards,
  prizePoolForPlayers,
  prizeTableForFieldSize,
  type PrizeConfig,
  type StandingRow,
} from "@/lib/tournaments";
import { useDialogFocus } from "../useDialogFocus";

function fmtMoney(n: number): string {
  return `\u20a6${Math.round(n).toLocaleString("en-US")}`;
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function placeDotClass(place: number): string {
  if (place === 1) return "bg-gold text-[#201806]";
  if (place === 2) return "bg-[#dcdcdc] text-[#333333]";
  if (place === 3) return "bg-[#e3a76f] text-[#3a2110]";
  return "bg-wash text-muted";
}

function PrizeBreakdownSheet({
  prizes,
  playerCount,
  capacity,
  standings,
  isFinal,
  onClose,
}: {
  prizes: PrizeConfig;
  playerCount: number;
  capacity: number;
  standings?: StandingRow[];
  isFinal?: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(false);
  useDialogFocus(dialogRef, { onEscape: onClose });

  useEffect(() => {
    const id = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const presets = Array.from(
    new Set([playerCount, capacity, 32, 24, 20, 16].filter((n) => n >= 2 && n <= capacity)),
  ).sort((a, b) => b - a);
  const [selected, setSelected] = useState(playerCount);
  const finalAwards =
    isFinal && standings ? computePrizeAwards(prizes, standings, playerCount) : null;
  const pool = prizePoolForPlayers(prizes, selected);
  const table = prizeTableForFieldSize(prizes, selected);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close prize breakdown"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/45"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Prize breakdown"
        className={`relative flex max-h-[92dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-[20px] border border-line-strong bg-surface shadow-2xl transition-all duration-200 sm:rounded-[20px] ${
          entered ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <div className="text-[19px] font-extrabold text-ink">
              {finalAwards ? "Final payouts" : "Prize pool"}
            </div>
            <div className="mt-0.5 text-[12.5px] text-muted">
              {finalAwards
                ? `Pool ${fmtMoney(prizePoolForPlayers(prizes, playerCount))} \u00b7 ${fmtMoney(prizes.baseAmountNgn)} + ${fmtMoney(prizes.perPlayerAmountNgn)} per player`
                : `${fmtMoney(prizes.baseAmountNgn)} + ${fmtMoney(prizes.perPlayerAmountNgn)} per player \u00b7 paid to ${ordinal(prizes.places.length)}`}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-rail text-[15px] font-bold text-muted transition hover:text-ink"
          >
            ✕
          </button>
        </div>

        {finalAwards ? (
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {finalAwards.length === 0 ? (
              <p className="text-[13.5px] text-muted">No prizes paid for this event.</p>
            ) : (
              <div className="divide-y divide-line">
                {finalAwards.map((a) => (
                  <div key={a.userId} className="flex items-center gap-3 py-2.5">
                    <span
                      className={`flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold tabular-nums ${placeDotClass(a.rank)}`}
                    >
                      {a.rank}
                      {a.tied ? "=" : ""}
                    </span>
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="truncate text-[14.5px] font-semibold text-ink">
                        @{a.handle}
                      </div>
                      {a.placesCovered.length > 1 && (
                        <div className="truncate text-[11.5px] text-muted">
                          tied {ordinal(a.placesCovered[0])}–{ordinal(a.placesCovered[a.placesCovered.length - 1])} · split
                        </div>
                      )}
                    </div>
                    <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-gold-ink">
                      {fmtMoney(a.amountNgn)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="flex gap-2 overflow-x-auto border-b border-line px-5 py-3.5">
              {presets.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setSelected(n)}
                  aria-pressed={selected === n}
                  className={`min-h-[38px] shrink-0 cursor-pointer rounded-full px-4 text-[12.5px] font-bold whitespace-nowrap transition ${
                    selected === n
                      ? "bg-gold text-[#201806] shadow-sm"
                      : "bg-rail text-muted hover:text-ink"
                  }`}
                >
                  {n === playerCount ? `Now (${n})` : `At ${n} players`}
                </button>
              ))}
            </div>

            <div className="border-b border-line bg-rail/60 px-5 py-4 text-center">
              <div className="text-[10.5px] font-bold tracking-[0.12em] text-muted-2 uppercase">
                Prize pool at {selected} players
              </div>
              <div className="mt-1 text-[32px] leading-none font-extrabold tabular-nums text-ink">
                {fmtMoney(pool)}
                {prizes.perPlayerAmountNgn > 0 && selected < capacity ? "+" : ""}
              </div>
              <div className="mt-1.5 text-[12px] text-muted">
                {fmtMoney(prizes.baseAmountNgn)} + {fmtMoney(prizes.perPlayerAmountNgn)} × {selected}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
              <div className="divide-y divide-line">
                {table.map((r) => (
                  <div key={r.place} className="flex items-center gap-3 py-2.5">
                    <span
                      className={`flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold tabular-nums ${placeDotClass(r.place)}`}
                    >
                      {r.place}
                    </span>
                    <span className="truncate text-[14.5px] font-semibold text-ink">
                      {ordinal(r.place)} place
                    </span>
                    <span className="text-[12px] font-medium tabular-nums text-muted">
                      {r.percent}%
                    </span>
                    <span className="ml-auto shrink-0 text-[15.5px] font-extrabold tabular-nums text-ink">
                      {fmtMoney(r.amountNgn)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="shrink-0 border-t border-line px-5 py-3 text-[11.5px] leading-relaxed text-muted">
          Pool locks when Round 1 is published. Tied places split their combined money equally
          {prizes.roundToNgn > 0
            ? `, rounded to the nearest ${fmtMoney(prizes.roundToNgn)} (remainder to 1st).`
            : "."}
        </div>
      </div>
    </div>
  );
}

export function PrizePoolCard({
  prizes,
  playerCount,
  capacity,
  standings,
  isFinal,
}: {
  prizes: PrizeConfig;
  playerCount: number;
  capacity: number;
  standings?: StandingRow[];
  isFinal?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pool = prizePoolForPlayers(prizes, playerCount);
  const table = prizeTableForFieldSize(prizes, playerCount);
  const awards =
    isFinal && standings ? computePrizeAwards(prizes, standings, playerCount) : null;

  return (
    <section className="overflow-hidden rounded-[10px] border border-line bg-surface shadow-[0_12px_32px_rgba(6,18,12,0.35)]">
      <div className="px-5 py-4">
        <div className="text-[12px] font-semibold text-muted-2">
          {isFinal ? "Final payouts" : "Prize pool"}
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-[26px] leading-none font-extrabold tabular-nums text-ink">
            {fmtMoney(pool)}
            {!isFinal && prizes.perPlayerAmountNgn > 0 && playerCount < capacity ? "+" : ""}
          </span>
          <span className="text-[12px] font-medium text-muted">
            {isFinal
              ? "paid out"
              : playerCount === 0
                ? "starting pool"
                : `at ${playerCount} player${playerCount === 1 ? "" : "s"}`}
          </span>
        </div>
        <div className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
          {isFinal || playerCount >= capacity
            ? `${fmtMoney(prizes.baseAmountNgn)} + ${fmtMoney(prizes.perPlayerAmountNgn)} per player · paid to ${ordinal(prizes.places.length)}`
            : `Grows by ${fmtMoney(prizes.perPlayerAmountNgn)} for every player who enters — up to ${fmtMoney(prizePoolForPlayers(prizes, capacity))} at a full house of ${capacity}. Paid to ${ordinal(prizes.places.length)}.`}
        </div>

        <div className="mt-3 space-y-1.5">
          {(awards && awards.length > 0
            ? awards.slice(0, 3).map((a) => ({
                key: a.userId,
                place: a.rank,
                label: `@${a.handle}`,
                amount: a.amountNgn,
              }))
            : table.slice(0, 3).map((r) => ({
                key: `place-${r.place}`,
                place: r.place,
                label: `${ordinal(r.place)} place`,
                amount: r.amountNgn,
              }))
          ).map((row) => (
            <div key={row.key} className="flex items-center gap-2.5 text-[13px]">
              <span
                className={`flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-1 text-[11px] font-extrabold tabular-nums ${placeDotClass(row.place)}`}
              >
                {row.place}
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold text-ink">{row.label}</span>
              <span className="shrink-0 font-bold tabular-nums text-gold-ink">
                {fmtMoney(row.amount)}
              </span>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-4 w-full cursor-pointer rounded-[10px] bg-gold px-4 py-2.5 text-[13px] font-extrabold text-[#201806] transition hover:brightness-105"
        >
          {isFinal ? "See all payouts" : "Full prize breakdown"}
        </button>
      </div>

      {open && (
        <PrizeBreakdownSheet
          prizes={prizes}
          playerCount={playerCount}
          capacity={capacity}
          standings={standings}
          isFinal={isFinal}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}
