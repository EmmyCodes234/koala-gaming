"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { HandleAutocompleteInput } from "../HandleAutocompleteInput";

const FORMAT_CHIPS = [1, 3, 5, 7, 9, 11, 13, 15];
const inputCls =
  "min-h-[48px] w-full rounded-xl border border-line-strong bg-surface px-3.5 py-2.5 text-[15px] text-ink outline-none placeholder:text-faint focus:border-gold";
const labelCls = "block text-[13px] font-semibold text-muted";
const helpCls = "mt-1.5 text-[13px] leading-relaxed text-faint";
const sectionTitleCls = "text-[16px] font-extrabold text-ink";

export function CreateBoutForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"direct" | "link">("direct");
  const [invitedHandle, setInvitedHandle] = useState("");
  const [directedHandle, setDirectedHandle] = useState("");
  const [format, setFormat] = useState<number>(7);
  const [customFormat, setCustomFormat] = useState("");
  const [useCustom, setUseCustom] = useState(false);
  const [stake, setStake] = useState("50000");
  const [biggieValue, setBiggieValue] = useState("5000");
  const [rated, setRated] = useState(true);
  const [visibility, setVisibility] = useState<"public" | "unlisted">("public");
  const [scheduled, setScheduled] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const formatBestOf = useCustom ? Number(customFormat) : format;
    if (!Number.isInteger(formatBestOf) || formatBestOf < 1 || formatBestOf > 15 || formatBestOf % 2 === 0) {
      setError("Choose an odd format between 1 and 15, for example, best of 5.");
      return;
    }
    const stakeNaira = Number(stake);
    const biggieValueNaira = Number(biggieValue);
    if (!Number.isFinite(stakeNaira) || stakeNaira < 0 || !Number.isFinite(biggieValueNaira) || biggieValueNaira < 0) {
      setError("Stake and Biggie value must be ₦0 or more.");
      return;
    }
    if (mode === "direct" && !invitedHandle.trim()) {
      setError("Pick the player you are challenging, or switch to a shareable link.");
      return;
    }
    const scheduledStartAt = scheduled ? new Date(scheduled).getTime() : undefined;
    if (scheduled && (!scheduledStartAt || Number.isNaN(scheduledStartAt))) {
      setError("That start time does not look right. Check it and try again.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/vegas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          invitedHandle: mode === "direct" ? invitedHandle.trim() : directedHandle.trim() || undefined,
          title: title.trim() || undefined,
          description: description.trim() || undefined,
          formatBestOf,
          stakeNaira,
          biggieValueNaira,
          rated,
          visibility,
          scheduledStartAt,
        }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; id?: string; inviteToken?: string; error?: string } | null;
      if (!res.ok || !data?.ok || !data.id) throw new Error(data?.error ?? "Could not create the bout. Try again in a moment.");
      const qs = data.inviteToken ? `?t=${data.inviteToken}` : "";
      router.push(`/vegas/bout/${data.id}${qs}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the bout. Try again in a moment.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8" noValidate>
      <section>
        <h2 className={sectionTitleCls}>Who are you playing?</h2>
        <div className="mt-3 inline-flex rounded-full border border-line-strong bg-surface-2 p-1" role="tablist" aria-label="Invite type">
          {(
            [
              ["direct", "Invite a player"],
              ["link", "Shareable link"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => setMode(value)}
              className={`min-h-[40px] cursor-pointer rounded-full px-4 text-[13.5px] font-bold transition ${
                mode === value ? "bg-ink text-surface" : "text-muted hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === "direct" ? (
          <div className="mt-3.5">
            <HandleAutocompleteInput
              value={invitedHandle}
              onChange={setInvitedHandle}
              placeholder="@handle"
              ariaLabel="Opponent handle"
              className={inputCls}
            />
            <p className={helpCls}>They get a challenge in Koala and have to accept these exact terms.</p>
          </div>
        ) : (
          <div className="mt-3.5">
            <HandleAutocompleteInput
              value={directedHandle}
              onChange={setDirectedHandle}
              placeholder="Only for one player (optional)"
              ariaLabel="Directed invite handle (optional)"
              className={inputCls}
            />
            <p className={helpCls}>
              Leave this blank and the first player who accepts becomes your opponent. You get a link to share.
            </p>
          </div>
        )}
      </section>

      <section>
        <h2 className={sectionTitleCls}>How many games?</h2>
        <p className={helpCls}>Best of, the first player to win the majority of games takes the bout.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {FORMAT_CHIPS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => {
                setFormat(n);
                setUseCustom(false);
              }}
              aria-pressed={!useCustom && format === n}
              className={`min-h-[44px] min-w-[52px] cursor-pointer rounded-full border px-3 text-[14.5px] font-extrabold tabular-nums transition ${
                !useCustom && format === n ? "border-ink bg-ink text-surface" : "border-line-strong bg-surface text-muted hover:text-ink"
              }`}
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setUseCustom(true)}
            aria-pressed={useCustom}
            className={`min-h-[44px] cursor-pointer rounded-full border px-4 text-[14.5px] font-bold transition ${
              useCustom ? "border-ink bg-ink text-surface" : "border-line-strong bg-surface text-muted hover:text-ink"
            }`}
          >
            Custom
          </button>
        </div>
        {useCustom ? (
          <input
            className={`${inputCls} mt-2.5 max-w-[180px]`}
            inputMode="numeric"
            value={customFormat}
            onChange={(e) => setCustomFormat(e.target.value.replace(/[^0-9]/g, ""))}
            placeholder="Odd number, 1-15"
            aria-label="Custom best-of number"
          />
        ) : null}
      </section>

      <section>
        <h2 className={sectionTitleCls}>What is at stake?</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="vegas-stake">Stake per game, each player</label>
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[15px] font-bold text-faint" aria-hidden="true">
                ₦
              </span>
              <input id="vegas-stake" className={`${inputCls} pl-8`} inputMode="numeric" value={stake} onChange={(e) => setStake(e.target.value)} />
            </div>
          </div>
          <div>
            <label className={labelCls} htmlFor="vegas-biggie">Value of each Biggie</label>
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[15px] font-bold text-faint" aria-hidden="true">
                ₦
              </span>
              <input id="vegas-biggie" className={`${inputCls} pl-8`} inputMode="numeric" value={biggieValue} onChange={(e) => setBiggieValue(e.target.value)} />
            </div>
            <p className={helpCls}>The winner of each game takes that game's stake. Biggies are paid per Biggie won, on top of the game stakes.</p>
          </div>
        </div>
      </section>

      <section>
        <h2 className={sectionTitleCls}>Details</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <span className={labelCls}>Who can watch</span>
            <div className="mt-1.5 inline-flex rounded-full border border-line-strong bg-surface-2 p-1">
              {(
                [
                  ["public", "Anyone"],
                  ["unlisted", "Invite only"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setVisibility(value)}
                  aria-pressed={visibility === value}
                  className={`min-h-[40px] cursor-pointer rounded-full px-4 text-[13.5px] font-bold transition ${
                    visibility === value ? "bg-ink text-surface" : "text-muted hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className={helpCls}>Invite-only bouts do not appear in public lists, only people with the link can open them.</p>
          </div>
          <div>
            <label className={labelCls} htmlFor="vegas-scheduled">Start time (optional)</label>
            <input id="vegas-scheduled" type="datetime-local" className={`${inputCls} mt-1.5`} value={scheduled} onChange={(e) => setScheduled(e.target.value)} />
          </div>
          <div>
            <label className={labelCls} htmlFor="vegas-title">Title (optional)</label>
            <input id="vegas-title" className={`${inputCls} mt-1.5`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="e.g. Sunday grudge match" />
          </div>
          <label className="flex cursor-pointer items-start gap-3 self-end pb-1 sm:pb-2">
            <input type="checkbox" checked={rated} onChange={(e) => setRated(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#F5B800]" />
            <span>
              <span className="block text-[14.5px] font-bold text-ink">Rated games</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-muted">These games count towards your Koala rating.</span>
            </span>
          </label>
        </div>
        <div className="mt-4">
          <label className={labelCls} htmlFor="vegas-description">Note for your opponent (optional)</label>
          <textarea id="vegas-description" className={`${inputCls} mt-1.5 min-h-[76px]`} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} placeholder="Anything they should know, house rules, mind games, beef…" />
        </div>
      </section>

      <p className="max-w-xl text-[13.5px] leading-relaxed text-muted">
        Standard Koala settings apply: CSW24 dictionary, 10-minute clocks, double challenge. The terms above lock once both players
        accept the same version. Koala does not hold or move money, the figures are the terms you both agreed.
      </p>

      {error ? (
        <p role="alert" className="rounded-2xl border border-crimson/30 bg-surface px-4 py-3 text-[14px] font-semibold text-crimson-ink">
          {error}
        </p>
      ) : null}

      <div>
        <button
          type="submit"
          disabled={busy}
          className="koala-btn-amber min-h-[52px] w-full cursor-pointer rounded-full text-[16px] font-extrabold disabled:opacity-60"
        >
          {busy ? "Creating bout…" : "Create bout"}
        </button>
        <p className="mt-2.5 text-center text-[13px] text-faint">You will get an invite link. The bout starts after your opponent accepts.</p>
      </div>
    </form>
  );
}
