# Koala vs Woogles tournaments — parity audit (24 Dec 2026)

Basis: Koala codebase inventory (this repo, HEAD after `96672f6`), Woogles public code
(`woogles-io/liwords` HEAD `97698d0`, 2026-12-23), official Woogles guides/blogs
(online guide, IRL guide 2025-07-11, broadcasts 2026-04-14, tips), and the earlier
code audit in `woogles-pairing-and-reports-audit.md`. Woogles live UI is an SPA, so
newest UI is code-verified, not screenshot-verified.

## Verdict in one paragraph

Full capability parity is achievable — nothing in Koala's architecture blocks it, and
the pure pairing function + canonical score slips + idempotent Convex writes make
several Woogles features *easier* to add correctly here than Woogles added them.
Literal 1:1 parity is the wrong target in two places: Woogles exposes 13 pairing
methods behind a 23-field RoundControl form (its own acknowledged UX debt; Swiss is
now deprecated in its UI), and COP is a multi-week simulation solver. Recommended
goal: **capability parity with Koala UX** — presets up front, expert controls behind
an "advanced" disclosure, COP only if national-scale events demand it. No pairing
changes before the 25–27 Dec Christmas tournament.

## Parity matrix

Legend: ✅ both · 🟦 Koala only/ahead · 🟥 Woogles only (gap) · ⬜ neither

| Area | Verdict | Notes |
|---|---|---|
| Self-serve event creation | 🟦 Koala ahead | Koala: anyone can create. Woogles: wizard exists but gated by `CanCreateTournaments`; guides still route through a volunteer-created tournament (form + ≥2 weeks). |
| Clone/copy setup | ✅ | Koala clone past event + manual next occurrence. Woogles copy-from-existing (own events) incl. round controls. |
| Registration | ✅ (Koala deeper) | Koala: capacity, waitlist + FIFO promotion, mid-event join guard. Woogles: open/close toggle only; **no capacity/waitlist/deadlines/payments**. Woogles self-registrants are seeded rating=1 (code XXX) — Koala snapshots the real bucket rating. |
| Check-in | ✅ | Woogles: check-in toggle + delete-unchecked + clear-checkins. Koala: self check-in + full door list (toggle_here/walk_in/no_show/close_door). |
| Entry fees/payments/invitations | ⬜ | Neither side. |
| Divisions (basic) | ✅ | Both multi-division, rename/move/split. Woogles: rename/remove division UI tools. Koala: auto-split suggestion; rename is API-only (no UI); no custom flight creation. |
| Per-division game settings (lexicon, clock, challenge, rated **per division**) | 🟥 | Woogles sets these per division (mixed CSW/NWL event possible). Koala: one rules snapshot per event; `DivisionConfig` is name + rating bounds only. |
| Teams (assigned 2-team events) | 🟥 | Woogles: per-player team, Assigned Team RR. Koala: no team concept in tournaments. |
| Pairing methods | 🟥 (biggest gap) | Woogles UI: Random, Round Robin, Initial Fontes, Shirts&Skins, Snaked, Assigned Team RR, King of the Hill, Factor, Austrian… Australian Draw, Win Groups, COP, Manual (+Swiss deprecated). Koala: 3 intents, of which only `top_seeds_late` has a distinct algorithm — `similar_records` and `everyone_plays_everyone` run the identical greedy path (no true RR scheduler either). |
| Per-division + per-round-range controls | 🟥 | Woogles pre-configures method per division per round range (e.g. Swiss R1–3, KOTH R4–5; Fontes R1–5 → Swiss → KOTH). Koala chooses one intent per publish, same for all divisions. |
| Auto-pairing / pre-pairing / rolling starts | 🟥 | Woogles: standings-independent rounds pre-paired at setup; next round auto-pairs on completion; lagged pairing (lag 0/1, "paired from two rounds back"); IRL rolling starts. Koala: explicit director click per round; `earlyPair` manual override exists; no lag setting, no pre-pairing. |
| Repeats policy | ✅ partial | Both avoid/price repeats + reset_round. Koala: hard block + allowRepeat + resetRound (API-only, no UI). Woogles: max-repeats + RRW/WDRW weights (Swiss/Factor), hard block (Australian/Win Groups/COP). |
| Byes | ✅ partial | Both: 1pt/50, fewest-byes preference, top-down option. Gap: Woogles `maximumByePlacement` cutoff (byes only at/below a rank). Koala has no placement cutoff. |
| Firsts | ✅ partial | Both balance firsts. Woogles: schedule-dictated firsts for RR-family + "Count firsts" audit tool. Koala: greedy balance + counts in standings. |
| Gibsonization | ✅ partial | Woogles: catchability model (`gibsonSpread`, `minimumPlacement`, per-round override; COP overrides). Koala: final-round-only simple rule (leader >1pt ahead pairs down). |
| Spread cap | 🟥 | Woogles: per-game spread contribution clamped in standings. Koala: `spreadCap` field exists in `AdvancedPairingOptions` but is **never read** — dead option. |
| Suspended results (late entrants) | 🟥 | Woogles: mid-event joiner auto-gets Forfeit −50 / Bye +50 / Void for each past round (per-division setting). Koala: late joiner simply starts now (no past-round results either way). |
| Pairing planner | ✅ different strengths | Koala: next-round preview + full simulated remaining schedule matrix + chooser trade-off lines. Woogles: pre-paired scheme comparator (7 schemes × stats: repeats, byes, first imbalance, missed opponents…) with one-click apply. |
| Manual pairing / repair | ✅ | Both tap/manual editors. Koala repair is restricted to unstarted rounds; Woogles locks pairings once round opens (only Unstart wipes). |
| Waiting room / ready handshake | 🟦 Koala ahead | Koala: seats, presence, hold (2 min, once), nudges with cooldown, escalate-to-director, lookers, deal countdown. Woogles: both-click Ready handshake + per-player status card ("waiting for opponent", "bye — return next round"…). Koala has no per-player status card equivalent beyond NextUp strip. |
| Round deadlines / auto-forfeit | ⬜ | Woogles has a `deadline` field that is never set (TODO). Koala: grace-escalation flags only. |
| Room chat | 🟥 | Woogles: tournament-wide chat beside the tables (also the clubhouse-mode pairing channel). Koala: one-way feed only; no room or waiting-room chat. (`allowTableTalk` stored, unenforced.) |
| Announcements | 🟦 Koala ahead | Koala: pinned director announcements in room + waiting room. Woogles: no announcements tool — chat + Markdown description only. |
| Online auto results | ✅ | Both file engine results automatically. |
| Manual/IRL result entry | ✅ | Both director-entered scores (Woogles: per-player outcome + end-reason enums; Koala: scores + firsts + reason presets). |
| Player self-entry (IRL) | 🟥 | Woogles: printable scorecards (ZIP PDFs, optional QR/opponents/seeds) with per-player QR links → players enter both scores themselves. Koala: crew-only sheet (self-locked); offline queue exists for crew devices but players cannot enter results. |
| Amend / void / forfeit / disputes | 🟦 Koala ahead | Koala: versioned slips with history, required reasons, player-filed disputes that block finish/pairing, self-table lock, full audit log. Woogles: Amendment switch + chat; no dispute workflow/audit UI found. |
| Offline result capture | 🟦 Koala only | Offline queue (10-min TTL, latest-wins, conflict surfacing) has no Woogles equivalent found. |
| Standings | ✅ | Both points → spread → seed (Koala inserts wins before seed; tied-rank rendering on both). Neither has Buchholz/head-to-head tiebreaks. |
| TSH export | ✅ (Koala ahead on metadata) | Both multi-file archives, bye/forfeit/void encodings. Woogles NASPA/director IDs are commented placeholders; Koala writes real event name/date and now a multi-division archive envelope + per-division files. |
| TOU export | ✅ (Koala ahead) | Woogles high-word line is a hardcoded `0` TODO; Koala writes the real high word. Both ASCII-fold, handle >99 players. |
| CSV / print | ✅ | Both standings CSV + printable views. Woogles scorecard PDFs are the richer print path (see self-entry). |
| AUPair export | ⬜ | Woogles: commented out. Koala: absent. |
| Direct federation submission | ⬜ | Both are download-only. |
| Ratings | 🟦 Koala ahead | Koala: live Elo applied at game finish from current ratings, provisional 24h window with enforced archive gate, net-delta correction on amend/void/forfeit, auto-archive cron. Woogles: `rated` is a per-division game-request toggle; exact tournament rating processing unverified in code pass; external rating is export-only with director-typed ratings. |
| Pause/resume | 🟦 Koala only | Woogles: no pause found. |
| Finish/reopen | ✅ | Both can reopen a finished event (Woogles Unfinish; Koala reopen from `final` only — archived is immutable, stricter). Woogles Unstart (delete everything) has no Koala equivalent beyond draft deletion/repair-round. |
| Timeout settlement (no viewer) | 🟦 Koala only | Koala sweeper settles expired games incl. tournament filing. Woogles: read-time only (guide: director adjusts timed-out games manually). |
| Watch/spectate/analyze | ✅ | Both live watch + finished-game analysis from the pairings list. |
| Broadcasts + annotators + OBS | 🟥 | Woogles (2026): external TSH `tourney.js` feed consumption, annotator claim-and-enter-moves for physical boards, viewer live boards, director slots + per-user alias OBS browser sources (score, unseen tiles, marquee, blank words) over SSE. Koala: online watch only; `/streams` is a placeholder; no annotator mode, no OBS endpoints, no external-feed ingestion. |
| Invigilation/proctoring | 🟥 | Woogles: optional vdo.ninja monitoring (screen + webcam + audio, director dashboard, read-only proctor role). Koala: none tournament-specific. |
| Director record / audit | 🟦 Koala ahead | Koala: public director record page + audit log (~20 actions). Woogles: no audit-log UI found. |
| Notifications (email/push) | ⬜ | Neither notifies on pairings/nudges/results. |
| Elimination brackets | ⬜ in UI | Woogles has backend-only elimination pairings (not director-selectable); Koala none. Parity in practice. |
| Tests/golden files for pairing+exports | 🟥 Woogles ahead | Woogles: COP ~350KB tests + golden export files. Koala: 113 tests incl. pairing/preview/exports, but no golden-file suite and no `verifyreq`-style invariant catalogue as tests. |

## The gaps that matter (prioritised)

1. **Pairing engine depth** — distinct algorithms per intent (true round robin with
   cycles, King of the Hill, Factor), plus Australian Draw and Win Groups
   (hand-checkable fairness — the methods directors can defend to a room), Initial
   Fontes, and a `PAIR_AUTO`-style default ("fair start": fit RR cycles if the round
   count allows, else Fontes-then-Swiss-like). Wire the dead `spreadCap`, add
   `maximumByePlacement`, expose `resetRound` in UI, add suspended-result handling
   for late entrants, and a fuller Gibsonize (catchability with a spread parameter).
2. **Controls structure** — per-division round controls and round-range schedules
   (pre-configured method sequence per division), applied automatically at publish
   with per-round override. This is mostly schema + plumbing on top of (1); the
   current per-publish chooser becomes the override, not the only path.
3. **Auto-pairing** — pre-pair standings-independent rounds, auto-pair the next
   round when its basis completes (including a pairing-lag setting), and rolling
   starts for IRL. Koala's timeout sweeper pattern (interval job + OCC) is the
   natural host for this.
4. **Per-division rules** — lexicon/clock/challenge/rated per division (mixed
   CSW+NWL events). Touches engine-game creation (already per-game), TSH/TOU
   (already per-division), and creation/settings UI.
5. **QR scorecard self-entry** — printable scorecards (Koala-styled PDFs or a
   print view) with per-player signed links; submission is final for players,
   crew amendment path already exists. Highest-value IRL feature per director guides.
6. **Room chat** — Convex-backed tournament chat channel (feed kind or dedicated
   table), shown beside tables; waiting-room chat optional.
7. **Broadcasts/annotator mode + OBS overlays** — annotator move-entry for physical
   games reusing the existing game/watch stack; SSE/Convex-live OBS field endpoints
   (score, unseen, last-play marquee). External TSH-feed ingestion is the niche
   half; Koala-native annotating is the valuable half.
8. **Teams** — assigned two-team events (entry team field + Team RR methods).
9. **Small parity items** — division rename UI, crew role-change UI, copy-controls-
   across-divisions, per-player competitor status card, IRL standings-based table
   numbers + tentative-pairing display, golden-file export tests + pairing invariant
   tests (`verifyreq`-style).
10. **COP** — defer. Simulation constraint solver (contender analysis, control loss,
    100k sims as async jobs). Only after (1)–(3) exist behind the same pure contract,
    and only if national-series-scale events actually demand it.
11. **Invigilation** — optional vdo.ninja-style links/dashboard; only relevant for
    prize events. Lowest priority.

## Both-sides-missing (parity already; decide on merit, not parity)

Entry fees/payments · email/push notifications · round deadlines with auto-forfeit ·
AUPair export · direct NASPA/WESPA submission · configurable tiebreaks
(Buchholz/head-to-head) · cross-division playoffs.

## Timing recommendation

Freeze the pairing engine until after the 25–27 Dec Christmas tournament. Sequence
afterwards: (0) invariant/golden tests → (1) pairing methods + controls structure →
(2) per-division rules + suspended results → (3) auto-pairing/lag → (4) QR self-entry
+ room chat → (5) annotator/broadcast/OBS → (6) COP only on demonstrated demand.
