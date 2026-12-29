"use client";

import { useMemo, useState } from "react";

type LeagueEvent = { date: string; title: string; detail: string; kind: Kind };
type Kind = "admin" | "draw" | "league" | "knockout" | "final";

const KIND_COLORS: Record<Kind, string> = {
  admin: "#F1D100",
  draw: "#FF3980",
  league: "#005A37",
  knockout: "#FF7D00",
  final: "#08251A",
};

const KIND_LABELS: Record<Kind, string> = {
  admin: "Admin",
  draw: "Draw",
  league: "League",
  knockout: "Knockout",
  final: "Final Day",
};

const EVENTS: LeagueEvent[] = [
  { date: "2027-01-10", title: "Registration closes", detail: "23:59 WAT. Complete squads of six, captain included. The Album locks at 12 teams plus waitlist.", kind: "admin" },
  { date: "2027-01-13", title: "Logo deadline", detail: "20:00 WAT. Approved logos lock for the season — no logo means a tile crest is assigned at the draw.", kind: "admin" },
  { date: "2027-01-15", title: "The draw", detail: "19:00. Pots by team coefficient, then fixtures for the whole season, published.", kind: "draw" },
  { date: "2027-01-17", title: "Rehearsal ties", detail: "Non-competitive test ties on the new matchday system. Bring your questions, break things here.", kind: "league" },
  { date: "2027-01-24", title: "Matchday 1", detail: "League phase opens. Slots at 14:00 / 16:00 / 18:00, Matchday Centre live.", kind: "league" },
  { date: "2027-01-31", title: "Matchday 2", detail: "League phase. Lineups lock Thursday 20:00.", kind: "league" },
  { date: "2027-02-07", title: "Matchday 3", detail: "League phase. Lineups lock Thursday 20:00.", kind: "league" },
  { date: "2027-02-14", title: "Matchday 4", detail: "Valentine’s Day — late slots earn their keep today. League phase.", kind: "league" },
  { date: "2027-02-15", title: "Transfer window opens", detail: "After Matchday 4: captains may swap players with director approval.", kind: "admin" },
  { date: "2027-02-16", title: "Transfer window", detail: "One-for-one swaps, squads stay at six. Director approves every move.", kind: "admin" },
  { date: "2027-02-17", title: "Rosters lock", detail: "20:00 WAT. The transfer window closes — squads are frozen for the run-in.", kind: "admin" },
  { date: "2027-02-21", title: "Matchday 5", detail: "League phase resumes with refreshed squads.", kind: "league" },
  { date: "2027-02-28", title: "Matchday 6", detail: "League phase. Three matchdays left after this one.", kind: "league" },
  { date: "2027-03-07", title: "Matchday 7", detail: "League phase. Table pressure party begins.", kind: "league" },
  { date: "2027-03-14", title: "Matchday 8", detail: "Final league-phase Sunday. Every tie kicks off with the table to play for.", kind: "league" },
  { date: "2027-03-21", title: "Playoff leg 1", detail: "5th–12th, two-legged: 5v12 · 6v11 · 7v10 · 8v9. Winners join the top 4 in the Quarter-finals.", kind: "knockout" },
  { date: "2027-04-04", title: "Playoff leg 2", detail: "Aggregate boards, then cumulative spread. Easter Sunday (28 Mar) is deliberately left empty.", kind: "knockout" },
  { date: "2027-04-11", title: "Quarter-finals + Shield semis", detail: "Top 4 seeded against playoff winners, reseeded by league position. Shield semifinals alongside.", kind: "knockout" },
  { date: "2027-04-18", title: "Semi-final leg 1", detail: "Two-legged semifinals begin.", kind: "knockout" },
  { date: "2027-04-25", title: "Semi-final leg 2", detail: "Aggregate decides who lifts... almost. One week to the final.", kind: "knockout" },
  { date: "2027-05-02", title: "Final Day", detail: "Shield final in the afternoon. The Krown final at 18:00 — fifth-board decider if boards finish 2–2.", kind: "final" },
];

const MONTHS = ["January", "February", "March", "April", "May"];
const MONTH_OFFSET = 0; // Jan 2027
const YEAR = 2027;

function isoOf(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function LeagueCalendar() {
  const [monthIdx, setMonthIdx] = useState(0);
  const [selected, setSelected] = useState("2027-01-10");

  const byDate = useMemo(() => {
    const map = new Map<string, LeagueEvent[]>();
    for (const e of EVENTS) {
      const list = map.get(e.date) ?? [];
      list.push(e);
      map.set(e.date, list);
    }
    return map;
  }, []);

  const month = MONTH_OFFSET + monthIdx;
  const firstOffset = (new Date(YEAR, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(YEAR, month + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: firstOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => isoOf(YEAR, month, i + 1)),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const selectedEvents = byDate.get(selected) ?? [];
  const [sy, sm, sd] = selected.split("-").map(Number);
  const selectedLabel = new Date(sy, (sm ?? 1) - 1, sd ?? 1).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const selectedIsSunday = new Date(sy, (sm ?? 1) - 1, sd ?? 1).getDay() === 0;

  return (
    <div>
      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        {/* Month grid */}
        <section className="lg-card bg-white p-5 sm:p-7" aria-label={`${MONTHS[monthIdx]} 2027 calendar`}>
          <div className="flex items-center justify-between">
            <button
              type="button"
              disabled={monthIdx === 0}
              onClick={() => setMonthIdx((i) => Math.max(0, i - 1))}
              className="rounded-full border border-[#111111]/15 px-3 py-2 text-xs font-bold disabled:opacity-35 sm:px-4 sm:text-sm"
              aria-label="Previous month"
            >
              ← Prev
            </button>
            <h3 className="lg-display text-2xl sm:text-3xl">{MONTHS[monthIdx]} <span className="text-[#FF3980]">2027</span></h3>
            <button
              type="button"
              disabled={monthIdx === MONTHS.length - 1}
              onClick={() => setMonthIdx((i) => Math.min(MONTHS.length - 1, i + 1))}
              className="rounded-full border border-[#111111]/15 px-3 py-2 text-xs font-bold disabled:opacity-35 sm:px-4 sm:text-sm"
              aria-label="Next month"
            >
              Next →
            </button>
          </div>

          <div className="mt-5 grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold tracking-widest text-[#111111]/45">
            {["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map((d) => (
              <span key={d} className={d === "SUN" ? "text-[#732500]" : undefined}>{d}</span>
            ))}
          </div>

          <div className="mt-2 grid grid-cols-7 gap-1.5">
            {cells.map((iso, i) => {
              if (!iso) return <span key={`blank-${i}`} />;
              const day = Number(iso.slice(-2));
              const events = byDate.get(iso) ?? [];
              const isSunday = i % 7 === 6;
              const isSelected = iso === selected;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelected(iso)}
                  aria-pressed={isSelected}
                  aria-label={`${iso}${events.length ? ` — ${events.map((e) => e.title).join(", ")}` : ""}`}
                  className={`flex aspect-square flex-col items-center justify-start rounded-xl border pt-1.5 transition ${
                    isSelected
                      ? "border-[#08251A] bg-[#08251A] text-white"
                      : isSunday
                        ? "border-[#F1D100]/60 bg-[#FBF0D3] hover:border-[#08251A]"
                        : "border-[#111111]/10 bg-[#FCFCFC] hover:border-[#005A37]"
                  }`}
                >
                  <span className={`lg-num text-[13px] font-bold leading-none sm:text-[15px] ${isSelected ? "text-white" : ""}`}>{day}</span>
                  <span className="mt-1 flex gap-1">
                    {events.slice(0, 3).map((e) => (
                      <span key={e.title} className="h-2 w-2 rounded-full" style={{ background: KIND_COLORS[e.kind] }} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {(Object.keys(KIND_LABELS) as Kind[]).map((k) => (
              <span key={k} className="flex items-center gap-1.5 text-xs font-semibold text-[#111111]/65">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: KIND_COLORS[k] }} />
                {KIND_LABELS[k]}
              </span>
            ))}
          </div>
        </section>

        {/* Day detail */}
        <section className="lg-card flex flex-col bg-[#08251A] p-6 text-white sm:p-7" aria-live="polite">
          <span className="lg-burst inline-block w-fit -rotate-2 bg-[#F1D100] px-4 py-2.5 text-[11px] font-bold tracking-widest text-[#111111]">
            {selectedLabel.toUpperCase()}
          </span>
          {selectedEvents.length > 0 ? (
            <div className="mt-5 space-y-4">
              {selectedEvents.map((e) => (
                <article key={e.title}>
                  <span className="inline-block rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide" style={{ background: KIND_COLORS[e.kind], color: e.kind === "admin" ? "#111111" : "#FFFFFF" }}>
                    {KIND_LABELS[e.kind].toUpperCase()}
                  </span>
                  <h4 className="lg-display mt-2 text-2xl leading-tight">{e.title}</h4>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-white/70">{e.detail}</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="mt-5">
              <h4 className="lg-display text-2xl leading-tight">No league event</h4>
              <p className="mt-2 text-[15px] leading-relaxed text-white/70">
                {selectedIsSunday
                  ? "A quiet Sunday — perfect for a friendly, a rehearsal tie, or watching the replays."
                  : "The board is resting. Lineups and Matchday Centres land on Thursdays."}
              </p>
            </div>
          )}
          <p className="mt-auto pt-6 text-xs font-semibold tracking-wider text-white/45">
            ALL MATCHDAYS ARE SUNDAYS · KICKOFFS 14:00 / 16:00 / 18:00 WAT
          </p>
        </section>
      </div>

      {/* Agenda */}
      <section className="mt-10" aria-label="Full season agenda">
        <h3 className="lg-display text-3xl">Full agenda</h3>
        <div className="mt-4 space-y-2">
          {EVENTS.map((e) => {
            const [y, m, d] = e.date.split("-").map(Number);
            const active = e.date === selected;
            return (
              <button
                key={`${e.date}-${e.title}`}
                type="button"
                onClick={() => {
                  setMonthIdx(Math.max(0, (m ?? 1) - 1));
                  setSelected(e.date);
                }}
                className={`lg-card flex w-full items-center gap-4 bg-white p-4 text-left transition hover:-rotate-[0.3deg] ${active ? "ring-2 ring-[#08251A]" : ""}`}
              >
                <span className="min-w-[64px] rounded-2xl bg-[#08251A] px-2.5 py-2 text-center text-white">
                  <span className="lg-display lg-num block text-lg leading-none">{d}</span>
                  <span className="mt-0.5 block text-[10px] font-bold tracking-[0.2em] text-[#F1D100]">
                    {MONTHS[(m ?? 1) - 1]?.slice(0, 3).toUpperCase()}
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold">{e.title}</span>
                  <span className="mt-0.5 block truncate text-[13px] text-[#111111]/60">{e.detail}</span>
                </span>
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: KIND_COLORS[e.kind] }} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
