"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppShell, openAuthModal } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import type { ClubMemberRecord, ClubRoomSnapshot } from "@/server/clubStore";

type ClubTournament = {
  id: string;
  slug: string;
  name: string;
  status: string;
  startsAt: number;
  totalRounds: number;
  currentRound: number;
};

export function ClubRoomClient({ slug }: { slug: string }) {
  const { user } = useAuth();
  const [room, setRoom] = useState<(ClubRoomSnapshot & { tournaments?: ClubTournament[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annPinned, setAnnPinned] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/clubs/${encodeURIComponent(slug)}`, { cache: "no-store", credentials: "same-origin" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json.error === "string" ? json.error : "Club not found.");
        return;
      }
      setRoom(json as ClubRoomSnapshot & { tournaments?: ClubTournament[] });
      setError(null);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => {
      if (document.hidden) return;
      void load();
    }, 15000);
    return () => window.clearInterval(t);
  }, [load]);

  async function act(path: string, body?: unknown) {
    if (!user || user.isGuest) {
      openAuthModal("signup");
      return;
    }
    setBusy(path);
    try {
      const res = await fetch(path, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(typeof json.error === "string" ? json.error : "Something went wrong.");
        return;
      }
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function postMessage(e: React.FormEvent) {
    e.preventDefault();
    const text = msg.trim();
    if (!text) return;
    await act(`/api/clubs/${encodeURIComponent(slug)}/messages`, { body: text });
    setMsg("");
  }

  async function postAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    await act(`/api/clubs/${encodeURIComponent(slug)}/announcements`, { title: annTitle, body: annBody, pinned: annPinned });
    setAnnTitle("");
    setAnnBody("");
    setAnnPinned(false);
  }

  async function deleteAnnouncement(id: string) {
    if (!confirm("Delete this announcement?")) return;
    setBusy(id);
    try {
      const res = await fetch(`/api/clubs/${encodeURIComponent(slug)}/announcements?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        window.alert(typeof json.error === "string" ? json.error : "Could not delete.");
        return;
      }
      await load();
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return <AppShell active="clubs"><main className="mx-auto max-w-[1120px] px-4 py-8 text-[13px] text-muted">Loading club…</main></AppShell>;
  }
  if (error || !room) {
    return <AppShell active="clubs"><main className="mx-auto max-w-[1120px] px-4 py-8 text-[13px] text-muted">{error ?? "Club not found."}</main></AppShell>;
  }

  const { club, members, messages, announcements, myMember, isDirector } = room;
  const activeMembers = members.filter((m) => m.status === "active");
  const pendingMembers = members.filter((m) => m.status === "pending");
  const isMember = myMember?.status === "active";
  const isPending = myMember?.status === "pending";
  const tournaments = room.tournaments ?? [];

  async function startClubNight() {
    if (!user || user.isGuest) { openAuthModal("signup"); return; }
    setBusy("night");
    try {
      const res = await fetch("/api/tournaments", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${club.name} club night`,
          clubSlug: club.slug,
          dictionary: club.defaults.dictionary,
          minutesPerSide: club.defaults.minutesPerSide,
          overtimeMaxSec: club.defaults.overtimeMinutes * 60,
          challengeRule: club.defaults.challengeRule,
          rated: club.defaults.rated,
          vegasScoring: club.defaults.vegasScoring,
          kind: "swiss",
          totalRounds: 4,
          publishNow: false,
          startsAt: Date.now() + 60 * 60 * 1000,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { window.alert(typeof json.error === "string" ? json.error : "Could not create event."); return; }
      window.location.href = `/tournaments/${json.tournament.slug}`;
    } finally {
      setBusy(null);
    }
  }

  return (
    <AppShell active="clubs">
      <main className="mx-auto w-full max-w-[1180px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <Link href="/clubs" className="text-[12px] font-bold text-muted hover:text-ink">← Clubs</Link>
            <p className="mt-3 text-[11px] font-extrabold tracking-[0.18em] text-muted-2 uppercase">Club room</p>
            <h1 className="mt-2 text-[34px] leading-none font-extrabold tracking-[-0.03em] text-ink sm:text-[44px]">{club.name}</h1>
            <p className="mt-2 text-[13px] font-semibold text-muted">
              @{club.ownerHandle}{club.city ? ` · ${club.city}` : ""} · {activeMembers.length} member{activeMembers.length === 1 ? "" : "s"}
            </p>
            {club.description ? <p className="mt-3 max-w-[760px] text-[14px] leading-relaxed text-muted">{club.description}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/play" className="inline-flex min-h-[40px] items-center justify-center rounded-[11px] border border-line-strong bg-surface px-4 text-[12.5px] font-bold text-ink hover:bg-surface-2">
              Start a table
            </Link>
            {isDirector ? (
              <button type="button" disabled={busy === "night"} onClick={() => void startClubNight()} className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-[11px] border border-line-strong bg-surface px-4 text-[12.5px] font-bold text-ink hover:bg-surface-2 disabled:opacity-60">
                {busy === "night" ? "Creating…" : "Start club night"}
              </button>
            ) : null}
            {!isMember && !isPending ? (
              <button type="button" disabled={busy === "join"} onClick={() => act(`/api/clubs/${encodeURIComponent(slug)}/join`)} className="koala-btn-amber inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-[11px] px-4 text-[12.5px] font-extrabold disabled:opacity-60">
                {busy === "join" ? "Joining…" : club.joinMode === "approval" ? "Request to join" : "Join club"}
              </button>
            ) : isPending ? (
              <span className="inline-flex min-h-[40px] items-center rounded-[11px] border border-line bg-rail px-4 text-[12.5px] font-bold text-muted">Request pending</span>
            ) : club.ownerUserId !== user?.id ? (
              <button type="button" disabled={busy === "leave"} onClick={() => act(`/api/clubs/${encodeURIComponent(slug)}/leave`)} className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-[11px] border border-line-strong bg-surface px-4 text-[12.5px] font-bold text-muted hover:text-ink disabled:opacity-60">
                {busy === "leave" ? "Leaving…" : "Leave club"}
              </button>
            ) : (
              <span className="inline-flex min-h-[40px] items-center rounded-[11px] border border-gold/30 bg-gold/10 px-4 text-[12.5px] font-bold text-gold-ink">You own this club</span>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2 text-[11px] font-bold text-muted-2">
          <span className="rounded-full bg-rail px-2.5 py-1.5">{club.defaults.dictionary}</span>
          <span className="rounded-full bg-rail px-2.5 py-1.5">{club.defaults.minutesPerSide} min + {club.defaults.overtimeMinutes} OT</span>
          <span className="rounded-full bg-rail px-2.5 py-1.5">{club.defaults.challengeRule} challenge</span>
          <span className="rounded-full bg-rail px-2.5 py-1.5">{club.defaults.rated ? "Rated" : "Casual"}</span>
          {club.defaults.vegasScoring ? <span className="rounded-full bg-gold/15 px-2.5 py-1.5 text-gold-ink">Vegas scoring</span> : null}
          <span className="rounded-full bg-rail px-2.5 py-1.5">{club.joinMode === "approval" ? "Approval to join" : "Open to join"}</span>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.8fr)]">
          <div className="space-y-5">
            <section className="rounded-[18px] border border-line bg-surface p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-extrabold text-ink">Club events</h2>
                  <p className="mt-1 text-[12.5px] text-muted">Club nights and tournaments hosted by this club.</p>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                {tournaments.length === 0 ? (
                  <div className="rounded-[12px] border border-line bg-rail/30 px-4 py-5 text-[13px] text-muted">No club events yet.</div>
                ) : tournaments.map((t) => (
                  <Link key={t.id} href={`/tournaments/${t.slug}`} className="flex items-center justify-between gap-3 rounded-[12px] border border-line bg-rail/25 px-4 py-3 transition hover:bg-surface-2">
                    <div className="min-w-0">
                      <div className="truncate text-[13.5px] font-bold text-ink">{t.name}</div>
                      <div className="mt-0.5 text-[11.5px] text-muted">
                        {new Date(t.startsAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                        {t.totalRounds ? ` · ${t.totalRounds} rounds` : ""}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-rail px-2 py-1 text-[10px] font-extrabold tracking-[0.06em] text-muted uppercase">{t.status}</span>
                  </Link>
                ))}
              </div>
            </section>

            <section className="rounded-[18px] border border-line bg-surface p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-extrabold text-ink">Club board</h2>
                  <p className="mt-1 text-[12.5px] text-muted">Announcements and house notes from the directors.</p>
                </div>
              </div>

              {isDirector ? (
                <form onSubmit={postAnnouncement} className="mt-4 space-y-2 rounded-[14px] border border-line bg-rail/35 p-3">
                  <input value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Announcement title" maxLength={100} className={inputClass} />
                  <textarea value={annBody} onChange={(e) => setAnnBody(e.target.value)} placeholder="What members need to know…" maxLength={2000} rows={3} className={inputClass} />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-muted"><input type="checkbox" checked={annPinned} onChange={(e) => setAnnPinned(e.target.checked)} /> Pin to top</label>
                    <button type="submit" disabled={busy !== null} className="koala-btn-amber inline-flex min-h-[36px] cursor-pointer items-center rounded-[10px] px-3 text-[12px] font-extrabold disabled:opacity-60">Post announcement</button>
                  </div>
                </form>
              ) : null}

              <div className="mt-4 space-y-3">
                {announcements.length === 0 ? (
                  <div className="rounded-[12px] border border-line bg-rail/30 px-4 py-5 text-[13px] text-muted">No announcements yet.</div>
                ) : announcements.map((a) => (
                  <article key={a.id} className="rounded-[14px] border border-line bg-rail/25 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {a.pinned ? <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-extrabold tracking-[0.08em] text-gold-ink uppercase">Pinned</span> : null}
                          <h3 className="text-[14px] font-bold text-ink">{a.title}</h3>
                        </div>
                        <p className="mt-1 text-[11.5px] text-muted">@{a.authorHandle} · {new Date(a.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
                      </div>
                      {isDirector ? (
                        <button type="button" onClick={() => deleteAnnouncement(a.id)} className="cursor-pointer text-[11px] font-bold text-muted hover:text-crimson-ink">Delete</button>
                      ) : null}
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-2">{a.body}</p>
                  </article>
                ))}
              </div>
            </section>

            <section className="rounded-[18px] border border-line bg-surface p-5">
              <h2 className="text-[16px] font-extrabold text-ink">Club chat</h2>
              <p className="mt-1 text-[12.5px] text-muted">For check-ins, pairings, and club talk.</p>
              <div className="mt-4 max-h-[360px] space-y-3 overflow-y-auto rounded-[14px] border border-line bg-rail/25 p-3">
                {messages.length === 0 ? (
                  <div className="px-2 py-4 text-[13px] text-muted">No messages yet.</div>
                ) : messages.map((m) => (
                  <div key={m.id} className="flex items-start gap-2.5">
                    <PlayerAvatar src={m.avatarUrl} name={m.name} size={28} />
                    <div className="min-w-0">
                      <div className="text-[12px] font-bold text-ink">@{m.handle} <span className="font-medium text-muted-2">· {new Date(m.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span></div>
                      <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-2">{m.body}</p>
                    </div>
                  </div>
                ))}
              </div>
              {isMember ? (
                <form onSubmit={postMessage} className="mt-3 flex gap-2">
                  <input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Message the club…" maxLength={800} className={inputClass} />
                  <button type="submit" disabled={busy !== null} className="koala-btn-amber inline-flex min-h-[42px] shrink-0 cursor-pointer items-center rounded-[10px] px-4 text-[12px] font-extrabold disabled:opacity-60">Send</button>
                </form>
              ) : (
                <p className="mt-3 text-[12px] text-muted">Join the club to chat.</p>
              )}
            </section>
          </div>

          <div className="space-y-5">
            <section className="rounded-[18px] border border-line bg-surface p-5">
              <h2 className="text-[16px] font-extrabold text-ink">Members</h2>
              <div className="mt-4 space-y-2">
                {activeMembers.map((m) => (
                  <MemberRow key={m.id} member={m} canManage={isDirector} isOwner={club.ownerUserId === user?.id} slug={slug} onDone={load} />
                ))}
              </div>
              {isDirector && pendingMembers.length > 0 ? (
                <div className="mt-5 border-t border-line pt-4">
                  <div className="text-[12px] font-extrabold tracking-[0.08em] text-muted-2 uppercase">Pending requests</div>
                  <div className="mt-3 space-y-2">
                    {pendingMembers.map((m) => (
                      <MemberRow key={m.id} member={m} canManage={isDirector} isOwner={club.ownerUserId === user?.id} slug={slug} onDone={load} />
                    ))}
                  </div>
                </div>
              ) : null}
            </section>

            <section className="rounded-[18px] border border-line bg-surface p-5">
              <h2 className="text-[16px] font-extrabold text-ink">How this club plays</h2>
              <dl className="mt-4 space-y-2 text-[13px]">
                <Row label="Dictionary" value={club.defaults.dictionary} />
                <Row label="Clock" value={`${club.defaults.minutesPerSide} min + ${club.defaults.overtimeMinutes} OT`} />
                <Row label="Challenge" value={club.defaults.challengeRule} />
                <Row label="Rated" value={club.defaults.rated ? "Yes" : "No"} />
                <Row label="Vegas scoring" value={club.defaults.vegasScoring ? "On" : "Off"} />
              </dl>
              <p className="mt-4 text-[12px] leading-relaxed text-muted">Club defaults are shown here so everyone knows the house rules. Use “Start a table” to open a game and pick the same settings.</p>
            </section>
          </div>
        </div>
      </main>
    </AppShell>
  );
}

function MemberRow({ member, canManage, isOwner, slug, onDone }: { member: ClubMemberRecord; canManage: boolean; isOwner: boolean; slug: string; onDone: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  async function action(action: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/clubs/${encodeURIComponent(slug)}/members`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, userId: member.userId }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        window.alert(typeof json.error === "string" ? json.error : "Could not update member.");
      } else {
        await onDone();
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex items-center gap-3 rounded-[12px] border border-line bg-rail/25 px-3 py-2.5">
      <PlayerAvatar src={member.avatarUrl} name={member.name} size={32} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-bold text-ink">@{member.handle}</div>
        <div className="text-[11px] text-muted">
          {member.role === "owner" ? "Owner" : member.role === "director" ? "Director" : "Member"}
          {member.status === "pending" ? " · pending" : ""}
        </div>
      </div>
      {canManage && member.role !== "owner" ? (
        <div className="flex shrink-0 items-center gap-1.5">
          {member.status === "pending" ? (
            <button type="button" disabled={busy} onClick={() => action("approve")} className="cursor-pointer rounded-[8px] bg-emerald/15 px-2 py-1 text-[10px] font-extrabold text-emerald-ink disabled:opacity-60">Approve</button>
          ) : null}
          {isOwner && member.status === "active" ? (
            <button type="button" disabled={busy} onClick={() => action(member.role === "director" ? "demote" : "promote")} className="cursor-pointer rounded-[8px] bg-rail px-2 py-1 text-[10px] font-bold text-muted hover:text-ink disabled:opacity-60">
              {member.role === "director" ? "Demote" : "Make director"}
            </button>
          ) : null}
          {member.status !== "banned" ? (
            <button type="button" disabled={busy} onClick={() => action("remove")} className="cursor-pointer rounded-[8px] bg-rail px-2 py-1 text-[10px] font-bold text-muted hover:text-crimson-ink disabled:opacity-60">Remove</button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line/70 pb-2 last:border-b-0 last:pb-0">
      <dt className="text-muted">{label}</dt>
      <dd className="font-semibold text-ink">{value}</dd>
    </div>
  );
}

const inputClass =
  "w-full rounded-[10px] border border-line-strong bg-app px-3 py-2.5 text-[13px] text-ink placeholder:text-muted-2 focus:border-gold focus:outline-none";
