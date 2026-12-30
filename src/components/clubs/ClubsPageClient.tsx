"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import type { ClubListItem, ClubAccent } from "@/server/clubStore";

const ACCENTS: Record<ClubAccent, { ring: string; soft: string; text: string; badge: string }> = {
  gold: { ring: "ring-gold/30", soft: "bg-gold/10", text: "text-gold-ink", badge: "bg-gold/15 text-gold-ink" },
  emerald: { ring: "ring-emerald/30", soft: "bg-emerald/10", text: "text-emerald-ink", badge: "bg-emerald/15 text-emerald-ink" },
  sky: { ring: "ring-sky/30", soft: "bg-sky/10", text: "text-sky-ink", badge: "bg-sky/15 text-sky-ink" },
  crimson: { ring: "ring-crimson/30", soft: "bg-crimson/10", text: "text-crimson-ink", badge: "bg-crimson/15 text-crimson-ink" },
  slate: { ring: "ring-line-strong", soft: "bg-rail", text: "text-ink", badge: "bg-rail text-muted" },
};

function clubInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = (parts.length === 1 ? parts[0].slice(0, 2) : parts.slice(0, 2).map((p) => p[0])).toString();
  return letters.replace(/,/g, "").toUpperCase().slice(0, 2) || "K";
}

function Crest({ name, logoUrl, accent }: { name: string; logoUrl?: string; accent: ClubAccent }) {
  const a = ACCENTS[accent] ?? ACCENTS.gold;
  if (logoUrl) {
    return (
      <div className={`h-12 w-12 shrink-0 overflow-hidden rounded-[16px] ring-1 ${a.ring} bg-surface`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt="" className="h-full w-full object-cover" />
      </div>
    );
  }
  return <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] ring-1 ${a.ring} ${a.soft} ${a.text} text-[15px] font-extrabold`}>{clubInitials(name)}</div>;
}

export function ClubsPageClient() {
  const { user } = useAuth();
  const [clubs, setClubs] = useState<ClubListItem[]>([]);
  const [myClubs, setMyClubs] = useState<ClubListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [allRes, mineRes] = await Promise.all([
          fetch("/api/clubs", { cache: "no-store", credentials: "same-origin" }),
          user ? fetch("/api/clubs?mine=1", { cache: "no-store", credentials: "same-origin" }) : Promise.resolve(null),
        ]);
        const allJson = await allRes.json().catch(() => ({}));
        const mineJson = mineRes ? await mineRes.json().catch(() => ({})) : {};
        if (!alive) return;
        setClubs(Array.isArray(allJson.clubs) ? allJson.clubs : []);
        setMyClubs(Array.isArray(mineJson.clubs) ? mineJson.clubs : []);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [user?.id]);

  return (
    <AppShell active="clubs">
      <main className="mx-auto w-full max-w-[1120px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-extrabold tracking-[0.18em] text-muted-2 uppercase">Community</p>
            <h1 className="mt-2 text-[34px] leading-none font-extrabold tracking-[-0.03em] text-ink sm:text-[42px]">Clubs</h1>
            <p className="mt-3 max-w-[640px] text-[14px] leading-relaxed text-muted">
              A home for your Scrabble people. Meet in one room, play by your house rules, and make it yours.
            </p>
          </div>
          <Link href="/clubs/new" className="koala-btn-amber inline-flex min-h-[42px] items-center justify-center rounded-[12px] px-4 text-[13px] font-extrabold">
            Create a club
          </Link>
        </div>

        {user && myClubs.length > 0 ? (
          <section className="mt-8">
            <h2 className="text-[13px] font-extrabold tracking-[0.08em] text-muted-2 uppercase">Your clubs</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {myClubs.map((club) => (
                <ClubCard key={club.id} club={club} mine />
              ))}
            </div>
          </section>
        ) : null}

        <section className="mt-8">
          <h2 className="text-[13px] font-extrabold tracking-[0.08em] text-muted-2 uppercase">Public clubs</h2>
          {loading ? (
            <div className="mt-3 rounded-[16px] border border-line bg-surface p-6 text-[13px] text-muted">Loading clubs…</div>
          ) : clubs.length === 0 ? (
            <div className="mt-3 rounded-[16px] border border-line bg-surface p-8 text-center">
              <div className="text-[16px] font-bold text-ink">No clubs yet</div>
              <p className="mt-2 text-[13px] text-muted">Be the first to start one for your club night or friend group.</p>
            </div>
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {clubs.map((club) => (
                <ClubCard key={club.id} club={club} mine={myClubs.some((c) => c.id === club.id)} />
              ))}
            </div>
          )}
        </section>
      </main>
    </AppShell>
  );
}

function ClubCard({ club, mine }: { club: ClubListItem; mine: boolean }) {
  const a = ACCENTS[club.accent] ?? ACCENTS.gold;
  return (
    <Link
      href={`/clubs/${club.slug}`}
      className="group rounded-[18px] border border-line bg-surface p-4 transition hover:border-line-strong hover:bg-surface-2"
    >
      <div className="flex items-start gap-3">
        <Crest name={club.name} logoUrl={club.logoUrl} accent={club.accent} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-[17px] font-extrabold tracking-[-0.01em] text-ink">{club.name}</div>
              <div className="mt-0.5 text-[12px] font-semibold text-muted">
                @{club.ownerHandle}
                {club.city ? ` · ${club.city}` : ""}
              </div>
            </div>
            {mine ? (
              <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-extrabold tracking-[0.08em] uppercase ${a.badge}`}>
                {club.myStatus === "pending" ? "Pending" : "Joined"}
              </span>
            ) : null}
          </div>
        </div>
      </div>
      {club.motto ? <p className="mt-3 line-clamp-1 text-[12.5px] font-semibold italic text-ink-2">“{club.motto}”</p> : null}
      {club.description ? (
        <p className={`${club.motto ? "mt-1.5" : "mt-3"} line-clamp-2 text-[13px] leading-relaxed text-muted`}>{club.description}</p>
      ) : !club.motto ? (
        <p className="mt-3 text-[13px] text-muted-2">A club room for games that matter.</p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] font-bold text-muted-2">
        <span className="rounded-full bg-rail px-2 py-1">{club.memberCount} member{club.memberCount === 1 ? "" : "s"}</span>
        <span className="rounded-full bg-rail px-2 py-1">{club.defaults.dictionary}</span>
        <span className="rounded-full bg-rail px-2 py-1">{club.defaults.minutesPerSide}+{club.defaults.overtimeMinutes}</span>
        {club.meetingRhythm ? <span className="rounded-full bg-rail px-2 py-1">{club.meetingRhythm}</span> : null}
        {club.defaults.vegasScoring ? <span className={`rounded-full px-2 py-1 ${a.badge}`}>Vegas</span> : null}
      </div>
    </Link>
  );
}
