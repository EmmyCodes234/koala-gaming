"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatEventStateWord } from "@/lib/tournaments";
import type { DirectorPublicRecord } from "@/server/tournamentStore";
import { AppShell } from "../AppShell";
import { PageHeader, Panel } from "../lobby/LobbyBits";
import { PlayerAvatar } from "../PlayerAvatar";

export function DirectorRecordClient({ handle }: { handle: string }) {
  const [record, setRecord] = useState<DirectorPublicRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(`/api/directors/${encodeURIComponent(handle)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { record?: DirectorPublicRecord } | null) => {
        if (active && data?.record) setRecord(data.record);
      })
      .catch(() => null)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [handle]);

  if (loading && !record) {
    return (
      <AppShell active="tournaments">
        <div className="mx-auto w-full max-w-[820px] px-5 pt-8 sm:px-8">
          <Panel className="p-6 text-[13.5px] text-muted">Loading director record…</Panel>
        </div>
      </AppShell>
    );
  }

  if (!record) {
    return (
      <AppShell active="tournaments">
        <div className="mx-auto w-full max-w-[820px] px-5 pt-8 sm:px-8">
          <Panel className="p-6">
            <h1 className="text-[18px] font-bold text-ink">Director not found</h1>
            <Link
              href="/tournaments"
              className="koala-btn-amber mt-4 inline-flex min-h-[44px] items-center rounded-[10px] px-5 text-[13px] font-extrabold"
            >
              Back to noticeboard
            </Link>
          </Panel>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell active="tournaments">
      <div className="mx-auto w-full max-w-[820px] px-5 pt-6 pb-14 sm:px-8 sm:pt-8">
        <div className="mb-3 text-[12.5px] text-muted">
          <Link href="/tournaments" className="font-semibold hover:text-ink">
            &larr; Noticeboard
          </Link>
        </div>

        <PageHeader
          title={record.name}
          description={`@${record.handle} · ${
            record.eventsRun === 0
              ? "New host · 0 events"
              : `${record.eventsRun} event${record.eventsRun === 1 ? "" : "s"} run`
          }`}
          action={
            <Link
              href={`/u/${encodeURIComponent(record.handle)}`}
              className="inline-flex min-h-[42px] items-center rounded-[10px] border border-line bg-surface px-4 text-[12.5px] font-bold text-ink hover:bg-surface-2"
            >
              Player profile
            </Link>
          }
        />

        <Panel className="mb-6 p-5">
          <div className="flex flex-wrap items-center gap-4">
            <PlayerAvatar src={record.avatarUrl} name={record.name} size={48} />
            <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <div className="text-[11px] font-bold text-muted">Events run</div>
                <div className="mt-0.5 text-[18px] font-bold tabular-nums text-ink">
                  {record.eventsRun}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-muted">Completion</div>
                <div className="mt-0.5 text-[18px] font-bold tabular-nums text-ink">
                  {record.eventsRun > 0 ? `${record.completionRatePct}%` : ", "}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-muted">Average fill</div>
                <div className="mt-0.5 text-[18px] font-bold tabular-nums text-ink">
                  {record.eventsRun > 0 ? `${record.averageFillPct}%` : ", "}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-muted">Corrections · Disputes</div>
                <div className="mt-0.5 text-[18px] font-bold tabular-nums text-ink">
                  {record.correctionsCount} · {record.disputesCount}
                </div>
              </div>
            </div>
          </div>
        </Panel>

        <section>
          <h2 className="mb-2.5 text-[13px] font-bold text-ink-2">Past &amp; upcoming events</h2>
          {record.pastEvents.length === 0 ? (
            <Panel className="p-5 text-[13px] text-muted">
              New host · 0 public events yet.
            </Panel>
          ) : (
            <Panel className="divide-y divide-line">
              {record.pastEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5"
                >
                  <div>
                    <div className="text-[14px] font-bold text-ink">{ev.name}</div>
                    <div className="mt-0.5 text-[12px] text-muted">
                      {new Date(ev.startsAt).toLocaleDateString()} · {ev.playerCount} players ·{" "}
                      {formatEventStateWord(ev.status)} · {ev.rated ? "Rated" : "Casual"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/tournaments/${ev.slug}`}
                      className="min-h-[38px] rounded-[8px] border border-line bg-rail px-3 py-1.5 text-[12px] font-bold text-ink-2 hover:bg-surface-3"
                    >
                      Room
                    </Link>
                    {(ev.status === "final" || ev.status === "archived") && (
                      <Link
                        href={`/tournaments/${ev.slug}/report`}
                        className="min-h-[38px] rounded-[8px] border border-line bg-rail px-3 py-1.5 text-[12px] font-bold text-ink-2 hover:bg-surface-3"
                      >
                        Report
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </Panel>
          )}
        </section>
      </div>
    </AppShell>
  );
}
