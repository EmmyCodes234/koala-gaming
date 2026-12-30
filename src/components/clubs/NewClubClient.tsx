"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppShell, openAuthModal } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";

export function NewClubClient() {
  const router = useRouter();
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [city, setCity] = useState("");
  const [joinMode, setJoinMode] = useState<"open" | "approval">("open");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [dictionary, setDictionary] = useState<"CSW24" | "NWL23">("CSW24");
  const [minutesPerSide, setMinutesPerSide] = useState(15);
  const [overtimeMinutes, setOvertimeMinutes] = useState(5);
  const [challengeRule, setChallengeRule] = useState("double");
  const [rated, setRated] = useState(true);
  const [vegasScoring, setVegasScoring] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || user.isGuest) {
      openAuthModal("signup");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/clubs", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          city,
          visibility,
          joinMode,
          defaults: { dictionary, minutesPerSide, overtimeMinutes, challengeRule, rated, vegasScoring, incrementSec: 0 },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json.error === "string" ? json.error : "Could not create club.");
        return;
      }
      router.push(`/clubs/${json.club.slug}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell active="clubs">
      <main className="mx-auto w-full max-w-[760px] px-4 py-6 sm:px-6">
        <p className="text-[11px] font-extrabold tracking-[0.18em] text-muted-2 uppercase">Clubs</p>
        <h1 className="mt-2 text-[34px] font-extrabold tracking-[-0.03em] text-ink">Create a club</h1>
        <p className="mt-3 text-[14px] leading-relaxed text-muted">A permanent room for your club night, team, or friend group.</p>

        <form onSubmit={submit} className="mt-6 space-y-4 rounded-[18px] border border-line bg-surface p-5">
          <Field label="Club name">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required className={inputClass} placeholder="Lagos Scrabble Club" />
          </Field>
          <Field label="Description">
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={4} className={inputClass} placeholder="Who the club is for, when you meet, and how you play." />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="City (optional)">
              <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} className={inputClass} placeholder="Lagos" />
            </Field>
            <Field label="Join mode">
              <select value={joinMode} onChange={(e) => setJoinMode(e.target.value as "open" | "approval")} className={inputClass}>
                <option value="open">Open — anyone can join</option>
                <option value="approval">Approval — director accepts requests</option>
              </select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Visibility">
              <select value={visibility} onChange={(e) => setVisibility(e.target.value as "public" | "private")} className={inputClass}>
                <option value="public">Public — visible in club list</option>
                <option value="private">Private — link only</option>
              </select>
            </Field>
            <Field label="Dictionary">
              <select value={dictionary} onChange={(e) => setDictionary(e.target.value as "CSW24" | "NWL23")} className={inputClass}>
                <option value="CSW24">CSW24</option>
                <option value="NWL23">NWL23</option>
              </select>
            </Field>
          </div>

          <div className="rounded-[14px] border border-line bg-rail/40 p-4">
            <div className="text-[12px] font-extrabold tracking-[0.08em] text-muted-2 uppercase">Default table rules</div>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              <Field label="Minutes">
                <input type="number" min={1} max={60} value={minutesPerSide} onChange={(e) => setMinutesPerSide(Number(e.target.value))} className={inputClass} />
              </Field>
              <Field label="Overtime (min)">
                <input type="number" min={0} max={15} value={overtimeMinutes} onChange={(e) => setOvertimeMinutes(Number(e.target.value))} className={inputClass} />
              </Field>
              <Field label="Challenge">
                <select value={challengeRule} onChange={(e) => setChallengeRule(e.target.value)} className={inputClass}>
                  <option value="double">Double</option>
                  <option value="five">5-point</option>
                  <option value="single">Single</option>
                  <option value="void">Void</option>
                </select>
              </Field>
            </div>
            <div className="mt-3 flex flex-wrap gap-4 text-[13px] font-semibold text-ink">
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={rated} onChange={(e) => setRated(e.target.checked)} /> Rated</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={vegasScoring} onChange={(e) => setVegasScoring(e.target.checked)} /> Vegas scoring</label>
            </div>
          </div>

          {error ? <div className="rounded-[10px] border border-crimson/30 bg-crimson/10 px-3 py-2 text-[13px] text-crimson-ink">{error}</div> : null}

          <div className="flex items-center gap-3">
            <button type="submit" disabled={busy} className="koala-btn-amber inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-[12px] px-5 text-[13px] font-extrabold disabled:opacity-60">
              {busy ? "Creating…" : "Create club"}
            </button>
            <p className="text-[12px] text-muted">You’ll be the club owner.</p>
          </div>
        </form>
      </main>
    </AppShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="mb-1.5 text-[12px] font-bold text-muted">{label}</div>
      {children}
    </label>
  );
}

const inputClass =
  "w-full rounded-[10px] border border-line-strong bg-app px-3 py-2.5 text-[13px] text-ink placeholder:text-muted-2 focus:border-gold focus:outline-none";
