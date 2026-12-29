"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { HandleAutocompleteInput } from "../HandleAutocompleteInput";

const FORMAT_CHIPS = [1, 3, 5, 7, 9, 11, 13, 15];
const inputCls =
  "w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-[15px] text-ink outline-none placeholder:text-faint focus:border-gold";
const labelCls = "block text-[11px] font-bold tracking-[0.14em] text-muted-2";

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
      setError("Format must be an odd best-of from 1 to 15.");
      return;
    }
    const stakeNaira = Number(stake);
    const biggieValueNaira = Number(biggieValue);
    if (!Number.isFinite(stakeNaira) || stakeNaira < 0 || !Number.isFinite(biggieValueNaira) || biggieValueNaira < 0) {
      setError("Stake and Biggie value must be ₦0 or more.");
      return;
    }
    if (mode === "direct" && !invitedHandle.trim()) {
      setError("Pick the player you’re challenging — or switch to a shareable link.");
      return;
    }
    const scheduledStartAt = scheduled ? new Date(scheduled).getTime() : undefined;
    if (scheduled && (!scheduledStartAt || Number.isNaN(scheduledStartAt))) {
      setError("That scheduled start time doesn’t look right.");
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
      if (!res.ok || !data?.ok || !data.id) throw new Error(data?.error ?? "Could not create the bout.");
      const qs = data.inviteToken ? `?t=${data.inviteToken}` : "";
      router.push(`/vegas/bout/${data.id}${qs}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the bout. Try again in a moment.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      <section>
        <span className={labelCls}>OPPONENT</span>
        <div className="mt-2 inline-flex rounded-full border border-line bg-surface p-1" role="tablist" aria-label="Invite type">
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
              className={`min-h-[38px] cursor-pointer rounded-full px-4 text-[13px] font-bold transition ${
                mode === value ? "bg-gold text-black" : "text-muted hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === "direct" ? (
          <div className="mt-3">
            <HandleAutocompleteInput
              value={invitedHandle}
              onChange={setInvitedHandle}
              placeholder="Challenge: @handle"
              ariaLabel="Opponent handle"
              className={inputCls}
            />
            <p className="mt-1.5 text-xs text-muted">They’ll get an in-app challenge and must accept these exact conditions.</p>
          </div>
        ) : (
          <div className="mt-3">
            <HandleAutocompleteInput
              value={directedHandle}
              onChange={setDirectedHandle}
              placeholder="Only for @handle (optional)"
              ariaLabel="Directed invite handle (optional)"
              className={inputCls}
            />
            <p className="mt-1.5 text-xs text-muted">
              Leave blank and the first registered player to accept becomes your opponent. You’ll get a link to share.
            </p>
          </div>
        )}
      </section>

      <section>
        <span className={labelCls}>FORMAT — BEST OF</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {FORMAT_CHIPS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => {
                setFormat(n);
                setUseCustom(false);
              }}
              aria-pressed={!useCustom && format === n}
              className={`min-h-[40px] min-w-[52px] cursor-pointer rounded-full border px-3 text-[14px] font-bold transition ${
                !useCustom && format === n ? "border-gold bg-gold text-black" : "border-line bg-surface text-muted hover:text-ink"
              }`}
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setUseCustom(true)}
            aria-pressed={useCustom}
            className={`min-h-[40px] cursor-pointer rounded-full border px-4 text-[14px] font-bold transition ${
              useCustom ? "border-gold bg-gold text-black" : "border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            Custom
          </button>
        </div>
        {useCustom ? (
          <input
            className={`${inputCls} mt-2 max-w-[180px]`}
            inputMode="numeric"
            value={customFormat}
            onChange={(e) => setCustomFormat(e.target.value.replace(/[^0-9]/g, ""))}
            placeholder="Odd number 1–15"
            aria-label="Custom best-of number"
          />
        ) : null}
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls} htmlFor="vegas-stake">MATCH STAKE PER PLAYER (₦)</label>
          <input id="vegas-stake" className={`${inputCls} mt-2`} inputMode="numeric" value={stake} onChange={(e) => setStake(e.target.value)} />
        </div>
        <div>
          <label className={labelCls} htmlFor="vegas-biggie">VALUE PER BIGGIE (₦)</label>
          <input id="vegas-biggie" className={`${inputCls} mt-2`} inputMode="numeric" value={biggieValue} onChange={(e) => setBiggieValue(e.target.value)} />
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div>
          <span className={labelCls}>VISIBILITY</span>
          <div className="mt-2 inline-flex rounded-full border border-line bg-surface p-1">
            {(
              [
                ["public", "Public"],
                ["unlisted", "Unlisted"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setVisibility(value)}
                aria-pressed={visibility === value}
                className={`min-h-[38px] cursor-pointer rounded-full px-4 text-[13px] font-bold transition ${
                  visibility === value ? "bg-gold text-black" : "text-muted hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-muted">Unlisted bouts never appear in feeds — only people with the link can open them.</p>
        </div>
        <div>
          <label className={labelCls} htmlFor="vegas-scheduled">SCHEDULED START (OPTIONAL)</label>
          <input id="vegas-scheduled" type="datetime-local" className={`${inputCls} mt-2`} value={scheduled} onChange={(e) => setScheduled(e.target.value)} />
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls} htmlFor="vegas-title">TITLE (OPTIONAL)</label>
          <input id="vegas-title" className={`${inputCls} mt-2`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="e.g. Sunday Grudge Match" />
        </div>
        <label className="flex cursor-pointer items-center gap-3 self-end pb-2 text-[14px] font-semibold text-ink">
          <input type="checkbox" checked={rated} onChange={(e) => setRated(e.target.checked)} className="h-5 w-5 accent-[#F5B800]" />
          Rated games
        </label>
      </section>

      <section>
        <label className={labelCls} htmlFor="vegas-description">DESCRIPTION (OPTIONAL)</label>
        <textarea id="vegas-description" className={`${inputCls} mt-2 min-h-[72px]`} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} placeholder="Anything your opponent should know — venue rules, mind games, beef…" />
      </section>

      <p className="text-[13px] leading-relaxed text-muted">
        Standard Koala settings apply: CSW24, 10-minute clocks, double challenge. Conditions lock when both
        players have accepted the same version. Koala never holds or moves money; figures are the conditions
        you both agreed.
      </p>

      {error ? (
        <p role="alert" className="rounded-xl border border-crimson/30 bg-surface px-4 py-3 text-[14px] font-semibold text-crimson-ink">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className="koala-btn-amber min-h-[52px] w-full cursor-pointer rounded-full text-[16px] font-extrabold disabled:opacity-60"
      >
        {busy ? "Creating bout…" : "Create bout"}
      </button>
    </form>
  );
}
