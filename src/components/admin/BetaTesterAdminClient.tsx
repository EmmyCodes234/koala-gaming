"use client";

import { useState } from "react";
import { AppShell, openAuthModal } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";

const ADMIN_HANDLES = new Set(["kingso33"]);

type Result = { handle: string; name: string; at: number };

export function BetaTesterAdminClient() {
  const { user, authLoaded } = useAuth();
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Result[]>([]);

  const isAdmin = !!user && !user.isGuest && ADMIN_HANDLES.has(user.handle.toLowerCase());

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!user || user.isGuest) {
      openAuthModal("signin");
      return;
    }
    const clean = handle.trim().replace(/^@/, "").toLowerCase();
    if (!clean) {
      setError("Enter a handle.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/beta-tester", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle: clean }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json.error === "string" ? json.error : "Could not assign badge.");
        return;
      }
      setResults((prev) => [{ handle: String(json.handle ?? clean), name: String(json.name ?? ""), at: Date.now() }, ...prev].slice(0, 20));
      setHandle("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell active="profile">
      <main className="mx-auto w-full max-w-[720px] px-4 py-8 sm:px-6">
        <p className="text-[11px] font-extrabold tracking-[0.18em] text-muted-2 uppercase">Admin</p>
        <h1 className="mt-2 text-[34px] font-extrabold tracking-[-0.03em] text-ink">Beta tester badges</h1>
        <p className="mt-3 text-[14px] leading-relaxed text-muted">
          Give a player the Beta Tester badge. Enter their Koala handle and it lands on their profile instantly.
        </p>

        {!authLoaded ? (
          <div className="mt-6 rounded-[18px] border border-line bg-surface p-5 text-[14px] text-muted">Loading…</div>
        ) : !isAdmin ? (
          <div className="mt-6 rounded-[18px] border border-line bg-surface p-5">
            <p className="text-[14px] text-muted">This page is private.</p>
            {!user || user.isGuest ? (
              <button type="button" onClick={() => openAuthModal("signin")} className="koala-btn-amber mt-4 inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-[10px] px-4 text-[13px] font-extrabold">
                Sign in
              </button>
            ) : null}
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <form onSubmit={submit} className="rounded-[18px] border border-line bg-surface p-5">
              <label className="block">
                <div className="mb-1.5 text-[12px] font-bold text-muted">Player handle</div>
                <div className="flex gap-2">
                  <input
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    placeholder="e.g. kingso33"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="min-h-[44px] w-full rounded-[10px] border border-line-strong bg-app px-3 py-2.5 text-[14px] text-ink placeholder:text-muted-2 focus:border-gold focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="koala-btn-amber inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[10px] px-4 text-[13px] font-extrabold disabled:opacity-60"
                  >
                    {busy ? "Assigning…" : "Assign badge"}
                  </button>
                </div>
              </label>
              {error ? <div className="mt-3 rounded-[10px] border border-crimson/30 bg-crimson/10 px-3 py-2 text-[13px] text-crimson-ink">{error}</div> : null}
              <p className="mt-3 text-[12px] text-muted">The badge is added once per player. Re-assigning is safe.</p>
            </form>

            <section className="rounded-[18px] border border-line bg-surface p-5">
              <h2 className="text-[15px] font-extrabold text-ink">Assigned this session</h2>
              {results.length === 0 ? (
                <p className="mt-3 text-[13px] text-muted">No badges assigned yet.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {results.map((r) => (
                    <li key={`${r.handle}-${r.at}`} className="flex items-center justify-between gap-3 rounded-[10px] border border-line bg-rail/30 px-3 py-2.5">
                      <div>
                        <div className="text-[13px] font-bold text-ink">@{r.handle}</div>
                        {r.name ? <div className="text-[11px] text-muted">{r.name}</div> : null}
                      </div>
                      <span className="text-[11px] font-bold text-emerald-ink">Badge assigned</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>
    </AppShell>
  );
}
