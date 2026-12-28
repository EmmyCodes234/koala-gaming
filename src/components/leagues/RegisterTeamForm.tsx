"use client";

import { useState, type FormEvent } from "react";
import { HandleAutocompleteInput } from "../HandleAutocompleteInput";
import { TeamLogoUpload } from "./TeamLogoUpload";

type RegisterTeamFormProps = {
  captainHandle: string | null;
  isGuest: boolean;
  registeredTeamName: string | null;
  registeredStatus: string | null;
};

type Success = { teamName: string; position: number; status: string; claimed?: boolean };

function normalize(raw: string): string {
  return raw.trim().replace(/^@/, "").toLowerCase();
}

export function RegisterTeamForm({ captainHandle, registeredTeamName, registeredStatus }: RegisterTeamFormProps) {
  const [registered, setRegistered] = useState<string | null>(registeredTeamName);
  const [teamName, setTeamName] = useState("");
  const [contact, setContact] = useState("");
  const [others, setOthers] = useState<string[]>(["", "", "", "", ""]);
  const [captainInput, setCaptainInput] = useState(captainHandle ?? "");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<Success | null>(null);

  async function withdraw() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/leagues/register", { method: "DELETE" });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) throw new Error(data?.error ?? "Could not withdraw the registration.");
      setRegistered(null);
      setSuccess(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not withdraw the registration.");
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const captainEntered = normalize(captainInput);
    if (captainHandle && captainEntered !== normalize(captainHandle)) {
      setError(`Captain handle must match your logged-in account (@${captainHandle}). Log in as the captain to register them.`);
      return;
    }
    const handles = [captainEntered, ...others.map(normalize)].filter(Boolean);
    if (teamName.trim().length < 2 || teamName.trim().length > 40) {
      setError("Team name must be 2–40 characters.");
      return;
    }
    if (contact.trim().length < 7) {
      setError("Add the captain’s WhatsApp number or email so the director can reach you.");
      return;
    }
    if (handles.length < 1 || handles.length > 6 || handles.some((h) => !/^[a-z0-9_]{3,20}$/.test(h))) {
      setError("Add the captain now, plus up to five more squad handles — interest first, complete six by 10 January.");
      return;
    }
    if (new Set(handles).size !== handles.length) {
      setError("A squad cannot contain the same player twice.");
      return;
    }
    if (!agreed) {
      setError("Captains tick the box — that’s how we know the squad has read the rules.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/leagues/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamName: teamName.trim(), contact: contact.trim(), handles }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string; teamName?: string; position?: number; status?: string; claimed?: boolean }
        | null;
      if (!res.ok || !data?.ok) throw new Error(data?.error ?? "Registration failed. Try again in a moment.");
      setSuccess({
        teamName: data.teamName ?? teamName.trim(),
        position: typeof data.position === "number" ? data.position : 0,
        status: data.status ?? "registered",
        claimed: data.claimed,
      });
      setRegistered(data.teamName ?? teamName.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Registration failed. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  if (success || registered) {
    const name = success?.teamName ?? registered ?? "";
    const status = success?.status ?? registeredStatus;
    return (
      <div className="lg-card bg-white p-6 text-center sm:p-8" style={{ borderRadius: 26 }}>
        <span className="lg-burst inline-block bg-[#005A37] px-6 py-4 text-sm font-bold tracking-wide text-white">
          {status === "interest"
            ? "INTEREST NOTED"
            : status === "waitlist"
              ? "WAITLISTED"
              : success && success.position > 0
                ? `STICKER No. ${success.position}`
                : "YOU’RE IN"}
        </span>
        <p className="lg-display mt-5 text-3xl leading-tight">{name}</p>
        <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-[#111111]/70">
          {status === "interest"
            ? "That’s your interest staked — no league spot is held until the squad is complete. Add the rest any time before 10 January by resubmitting this form with all six handles."
            : status === "waitlist"
              ? "The first 12 complete squads are in. You’re on the waitlist — if a spot opens before the draw, the director will message you."
              : "Your sticker is stuck in the album above. Logo due by Wednesday 13 January — the director will message you, captain. Draw: Friday 15 January."}
        </p>
        {success?.claimed === false ? (
          <p className="mx-auto mt-3 max-w-sm text-[14px] leading-relaxed text-[#732500]">
            You submitted without logging in — the director will confirm with the captain at the contact you gave
            before the draw. Log in later with the captain account to upload the logo.
          </p>
        ) : null}
        <div className="mx-auto mt-6 max-w-sm text-left">
          <TeamLogoUpload />
        </div>
        <button
          type="button"
          onClick={withdraw}
          disabled={busy}
          className="mt-6 text-sm font-semibold text-[#C11F00] underline underline-offset-4 disabled:opacity-50"
        >
          {busy ? "Withdrawing…" : "Withdraw this registration"}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="lg-card bg-white p-6 sm:p-8" style={{ borderRadius: 26 }} noValidate>
      <label className="block text-xs font-bold tracking-[0.14em] text-[#111111]/60" htmlFor="lg-team-name">
        TEAM NAME
      </label>
      <input
        id="lg-team-name"
        className="lg-input mt-2"
        value={teamName}
        onChange={(e) => setTeamName(e.target.value)}
        placeholder="e.g. Mushin Rovers"
        maxLength={40}
        autoComplete="off"
      />

      <label className="mt-5 block text-xs font-bold tracking-[0.14em] text-[#111111]/60" htmlFor="lg-contact">
        CAPTAIN CONTACT — PRIVATE, NEVER PUBLISHED
      </label>
      <input
        id="lg-contact"
        className="lg-input mt-2"
        value={contact}
        onChange={(e) => setContact(e.target.value)}
        placeholder="WhatsApp number or email"
        autoComplete="off"
      />

      <p className="mt-6 text-xs font-bold tracking-[0.14em] text-[#111111]/60">YOUR SIX — CAPTAIN FIRST</p>
      <p className="mt-1 text-xs text-[#111111]/50">
        {captainHandle
          ? `Captain must match your logged-in account — you’re logged in as @${captainHandle}.`
          : "No Koala login needed yet — we’ll confirm with the captain at the contact above before the draw. Log in later with the captain account to add the logo."}
      </p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <HandleAutocompleteInput
          value={captainInput}
          onChange={setCaptainInput}
          placeholder="Captain: @handle"
          ariaLabel="Captain handle"
          className="lg-input"
        />
        {others.map((value, i) => (
          <HandleAutocompleteInput
            key={i}
            value={value}
            onChange={(nextValue) => {
              const next = [...others];
              next[i] = nextValue;
              setOthers(next);
            }}
            placeholder={`Player ${i + 2}: @handle`}
            ariaLabel={`Player ${i + 2} handle`}
            className="lg-input"
          />
        ))}
      </div>

      <label className="mt-5 flex cursor-pointer items-start gap-3 text-[14px] leading-relaxed text-[#111111]/75">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="mt-1 h-4 w-4 shrink-0 accent-[#005A37]"
        />
        <span>
          We’ve read the rules — open book, Sunday matchdays, captains responsible for lineups and kickoff times.
          Squad of six, locked at the draw.
        </span>
      </label>

      {error ? (
        <p role="alert" className="mt-4 rounded-xl bg-[#C11F00]/10 px-4 py-3 text-[14px] font-semibold text-[#C11F00]">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className="mt-6 w-full rounded-full bg-[#F1D100] px-6 py-3.5 text-[16px] font-bold text-[#111111] shadow-[0_0_0_3px_#ffffff,0_2px_8px_rgba(17,17,17,0.2)] transition-transform hover:-rotate-1 disabled:opacity-60"
      >
        {busy ? "Sticking your team in…" : "Register team — it’s free"}
      </button>
      <p className="mt-3 text-center text-xs text-[#111111]/50">
        Logos are due by 13 January. No logo? We assign a tile crest at the draw.
      </p>
    </form>
  );
}
