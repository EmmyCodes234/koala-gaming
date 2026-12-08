# Koala Tournaments — the UX redesign

Status: proposal. Supersedes the wizard + tabbed-console shape in
`koala-tournament-blueprint.md` §5 and §11. The product strategy in that
document (one engine, two operators; Canopy becomes the Arena format) still
holds.

Goal: make Koala tournaments feel like **walking into a clubroom**, not
operating tournament software.

---

## 1. The bet

Woogles answers "how do I configure a tournament?" Koala should answer
"how do I run a club night?"

That single change of question rewrites every screen. A club night has a
beginning, a middle and an end. It has a host with a clipboard, players who
want to know where to sit, and a result that should appear without anyone
hunting for a form. It does not have 18 tools in a tab.

Three ideas carry the whole design:

1. **A room, not a dashboard.** One page per event. It knows whether a round is
   being played or not, and shows the thing that matters now.
2. **A baton, not a toolbox.** Exactly one primary action at any moment. When
   it is done, the same button becomes the next action.
3. **A run sheet, not settings.** The director's night-of surface is a short
   checklist with times and states. All configuration happened before the
   players arrived.

If those three hold, everything else follows: no wizard, no tabs, no 18-button
console, no modal maze, no desktop tables on a phone.

---

## 2. Why Woogles' shape cannot be fixed

Woogles is coherent, but it is coherent around the wrong centre of gravity.

| Woogles pattern | What it optimises | What it costs |
|---|---|---|
| 4-step create wizard | Completeness of the data model | A listed event that is not runnable; settings discovered later as errors |
| GAMES / STANDINGS / TOOLS tabs | Separation of concerns | The player has to know which tab holds their game; the director has to know which tab holds the next step |
| 18 director tools in groups | Power | No answer to "what do I do now?"; every action has equal weight |
| Dense antd tables | Information density on desktop | Horizontal scroll and 9px labels on a phone |
| Modal per setting | Isolation | Settings become invisible; the event's real state is spread across 10 dialogs |
| Amendment toggle | Immutability | A secret mode to fix a mistake, instead of undo + audit |
| Raw enums (`COP`, `VOID`, `FORFEIT_LOSS`) | Fidelity to the engine | The director has to learn the engine's vocabulary |

The lesson is not "Woogles is bad". It is that Woogles was designed for the
people who already know how a NASPA tournament works. Koala's audience includes
the club organizer who has never read a pairing manual.

---

## 3. The Koala shape

```
Discover  →  Room  →  Table  →  Result  →  Room  →  Ceremony
              ↑                                  │
              └──────── director run sheet ──────┘
```

Every surface is one of five things:

- **The noticeboard** — what is on (`/tournaments`).
- **The room** — one event, one state, one action (`/tournaments/[slug]`).
- **The table** — one pairing (`/tournaments/[slug]/table/[n]` or an overlay).
- **The result sheet** — one score entry, thumb-sized.
- **The ceremony** — the finish (`/tournaments/[slug]/report`).

Director mode is not a different product. It is the same room with the
clipboard visible.

### The state line

At the top of every room, one sentence and one button:

```
Club Night · Round 2 of 6
6 of 9 tables finished                      [ Pair round 3 ]
```

The sentence changes with state. The button is the baton. Nothing else in the
header is a filled button.

### The baton

| State | State line | Baton |
|---|---|---|
| Draft | "Not published yet · only you can see this" | **Publish event** |
| Registration | "8 of 16 players · closes in 2 days" | **Open check-in** |
| Check-in | "11 of 16 checked in · 5 to go" | **Start round 1** |
| Live, between rounds | "Round 2 complete · standings updated" | **Pair round 3** |
| Live, during round | "Round 2 · 6 of 9 tables finished" | **Post a result** |
| Final | "All 6 rounds complete" | **Finish event** |
| Archived | "Finished 8 Dec · 12 players" | **View report** |

The baton is the only filled button on the page. Everything else is a text
action, a quiet button, or an inline affordance.

---

## 4. Screen map

| Route | Purpose | Notes |
|---|---|---|
| `/tournaments` | Noticeboard | Sections: On now / Tonight / This week / Later |
| `/tournaments/new` | Set the table | One sheet, not a wizard |
| `/tournaments/[slug]` | The room | Auto-switches between Tables and Standings |
| `/tournaments/[slug]?mode=director` | The room with clipboard | Same page; adds run sheet and inline edits |
| `/tournaments/[slug]/table/[n]` | One table | Deep link; also opens as an overlay from the room |
| `/tournaments/[slug]/report` | Ceremony | Final standings, personal card, trophy, export |
| `/tournaments/[slug]/settings` | Preflight settings | Reached from the run sheet, not the night-of surface |
| `/directors/[handle]` | Public director record | Trust, not approval |
| `/canopy` | Redirect | 308 to `/tournaments/canopy` |

No `/tournaments/[slug]/run` console. If someone bookmarks it, redirect to
`?mode=director`.

### Why no tabs

The room has two content modes:

- **Tables** — while a round is open, or when the player has a table.
- **Standings** — between rounds, after the last result, and whenever the
  player taps Standings.

The room chooses the default from state and remembers an explicit override for
the session. `Details` is a disclosure in the header, not a tab: description,
rules, players, directors, share link, report link. This removes the
GAMES/STANDINGS/ABOUT tab row entirely.

---

## 5. Flow — the player

**Before the event**

1. `/tournaments` noticeboard. Card: "Club Night · Thursday 7pm · 6 rounds ·
   similar records · 8/16 players". One action: **Join** (or **Notify me** if
   registration is closed).
2. Join sheet: "You're in. We'll remind you 1 hour before." Add to calendar is
   a quiet link. No check-in toggle yet.
3. Home (`/play`) now carries a **Next up** strip: "Club Night · Thursday 7pm ·
   starts in 2 days" with **View**.

**On the night**

4. One hour before, the strip becomes "Check in for Club Night" → one tap.
5. When round 1 is paired, the strip becomes "Round 1 · Table 3 vs @mara ·
   starts now" → **Join table**.
6. Tapping Join goes straight into the game. No event page required. The event
   page is for the room, not a mandatory lobby.
7. Between rounds, the strip updates in place: "Round 2 paired · Table 5 vs
   @kojo" with **Join**. A quiet "Standings" link sits beside it.
8. After the event, the strip becomes "You finished 3rd · +214" → **See report**.

**Inside the room**

- The player's own table is pinned at the top, highlighted, with a Join button.
- Other tables are below, as cards, with a Watch link.
- Standings are one tap away and remember the player's row.
- The room feed shows "Round 2 paired", "Table 4 result: @ana 412–388 @ben",
  "Result amended by @director (score correction)". That feed is the audit log,
  the notification stream, and the chat context in one place.

The design rule: **a player never has to navigate to find their game.** If the
Next up strip is empty, they are not in a live event.

---

## 6. Flow — the director creates an event

Creation is one sheet, defaulted from the club's house rules. Target: 30
seconds for a weekly event, 2 minutes for a new club.

```
┌ Set the table ─────────────────────────────────────────────┐
│                                                           │
│  Name       Club Night · Thursday                         │
│                                                           │
│  When       Thu 11 Dec, 7:00 pm        [ Change ]         │
│                                                           │
│  Players    ● Anyone   ○ Club members   ○ Link only       │
│                                                           │
│  Format     ┌──────────────┐ ┌──────────────┐             │
│             │ Similar      │ │ Everyone     │             │
│             │ records meet │ │ plays        │             │
│             │  Recommended │ │ everyone     │             │
│             └──────────────┘ └──────────────┘             │
│             ┌──────────────┐ ┌──────────────┐             │
│             │ Top seeds    │ │ I'll set the │             │
│             │ meet late    │ │ pairings     │             │
│             └──────────────┘ └──────────────┘             │
│                                                           │
│  Rules      5 min · NWL · 5-point challenge · casual      │
│             [ Change ]                                    │
│                                                           │
│  Rated      ○ Casual   ● Rated        (locked until 2     │
│                                        completed events)  │
│                                                           │
│  Preview    ┌───────────────────────────────────────────┐ │
│             │ Club Night · Thursday                     │ │
│             │ 6 rounds · similar records · 7:00 pm      │ │
│             │ 0/16 players · registration open           │ │
│             └───────────────────────────────────────────┘ │
│                                                           │
│  [ Create draft ]                    Start from last week │
└───────────────────────────────────────────────────────────┘
```

Key decisions:

- **No stepper.** One scroll, one decision per row, live preview.
- **House rules, not per-event interrogation.** The club stores lexicon, clock,
  challenge rule and default format. A new event inherits them. "Change" opens
  a compact sheet; the summary stays visible.
- **Format is four outcomes, not fourteen algorithms.** Each card carries a
  one-line consequence and a "Recommended" badge based on field size and round
  count.
- **Draft first, publish second.** Creating an event never lists it. The
  readiness checklist gates publish:
  - name and time
  - a format
  - a rule set
  - at least one division
  - a share link
- **Copy is a first-class card**, not a corner button: "Start from last week"
  clones the format, rules, divisions and director team, then drops the players
  and results.
- **Rated is visible and explained at the point of choice**, with the ladder
  progress line. It is never a checkbox hidden on another form.

After **Create draft**, the director lands in the room with the baton on
**Publish event** and a preflight checklist:

```
Before you publish
  ✓ Name and time
  ✓ Format: similar records meet
  ✓ Rules: 5 min · NWL · 5-point challenge
  ✓ One open division
  ○ Share link
                                            [ Publish event ]
```

No ghost events. No "listed but not runnable".

---

## 7. Flow — the night of

Director mode is a two-position switch in the room header: **Player / Director**.
It does not navigate. It adds the clipboard.

```
┌ Run sheet ───────────────────────────────┐
│ 6:30  Check-in                          │
│       11 of 16 here            [ Open ] │
│ 7:00  Round 1                           │
│       Not paired               [ Pair ] │
│ 7:45  Round 2                           │
│       Waiting                   [ ]     │
│ ...                                     │
│ 9:30  Finish                            │
│       Not started               [ ]     │
└─────────────────────────────────────────┘
```

The run sheet is five rows, not eighteen tools. Each row is a time, a state and
one action. Rows expand in place for the rare case:

- Check-in → open/close, remove no-shows, add a walk-in.
- Round → pairing intent, edit one pairing, unpair, add a late joiner.
- Finish → trophies, report, export.

A **More** menu at the bottom of the run sheet holds what a director needs
rarely: event settings, directors and stewards, printable scorecards, exports,
unstart, delete. It is quiet, below the fold, and never next to the baton.

**During a round**, the room shows the table grid:

```
Table 1  @ana 412   @ben 388      Final
Table 2  @cy  301   @dee 355      Final
Table 3  @eli  —    @fay  —       Playing
Table 4  @gus  —    @hal  —       Overdue 6m
```

Tap a table to post or edit a result. Overdue tables surface at the top of the
director's grid with a quiet amber dot, not a modal.

**When all results are in**, the baton turns into **Pair round 3**. If the
director pairs early, the confirm sheet says what will happen to unfinished
tables: "2 tables still playing. Their results will be carried into the
standings when posted." One confirmation, no hidden behaviour.

---

## 8. Flow — posting a result

The result sheet is the most-used surface in the whole product. It must be
faster than writing on paper.

```
┌ Result · Table 3 ───────────────────────┐
│                                         │
│         @eli            @fay            │
│        [ 412 ]         [ 388 ]          │
│                                         │
│  Who went first?   ● Eli   ○ Fay        │
│                                         │
│  [ Post result ]                        │
│                                         │
│  Something else: bye · forfeit · void   │
└─────────────────────────────────────────┘
```

- Two numeric fields, big enough for a thumb, with the numeric keypad.
- Winner is inferred from the scores and highlighted. Equal scores reveal a
  **Draw** button; the director never picks an enum.
- First-player is a two-option segmented control.
- The primary action is **Post result**. After posting: a toast with **Undo**
  for 10 seconds, and a line in the room feed.
- Edge cases are behind a quiet "Something else" link: bye, forfeit win, forfeit
  loss, void. These are rare; they should not sit beside the normal path.
- **Editing a posted result** is only available in Director mode. The sheet
  becomes "Editing a posted result" and asks for a one-line reason. The room
  feed records it: "Result amended by @director · score correction". No secret
  Amendment toggle.

If both players can enter scores (an optional club setting), disagreements
surface as: "Both players entered a score. Eli says 412–388, Fay says 412–390.
Choose one or edit." One screen, one decision.

---

## 9. Flow — standings

Standings are a list, not a table.

```
Standings after round 2          3 results pending
──────────────────────────────────────────────────
 1   @ana            4–0   +312
 2=  @ben            3–1   +180
 2=  @cy             3–1   +180
 4   @dee            3–1    +96
 ...
```

- Rank with `=` for ties. Tap a tied rank to see the tiebreak line:
  "Tied on wins and spread; seed order: Ben 3, Cy 5."
- Columns: rank, player, W–L, spread. Nothing else on the row. Tap a row for the
  player card: round-by-round opponent, score, first, running spread.
- A **Provisional** chip appears while results are outstanding, with the count.
  No toggle, no separate "partial standings" mode.
- A one-line legend under the heading: "Ranked by wins, then spread." The thing
  every new player asks.
- The player's own row is pinned and highlighted, even when scrolled.

---

## 10. Flow — the finish

The ceremony is a designed screen, not a CSV download.

```
┌ Club Night · Thursday ───────────────────┐
│                                          │
│   🏆  @ana                               │
│       4–0 · +312                         │
│                                          │
│   Your result                            │
│   3rd of 12 · 3–1 · +214                 │
│                                          │
│   [ Share your result ]   [ View report ]│
│                                          │
│   Report: standings · games · exports    │
└──────────────────────────────────────────┘
```

- Champion card with trophy, record and spread.
- Personal result card for every player, not just the winner.
- Share produces an image card (name, placement, record, event) — the growth
  loop.
- **View report** is the director/archivist surface: final standings, full game
  list, TSH / TOU / CSV exports, and a link to the public director record.
- Trophies land on the profile and in the trophy case with the event name, date
  and division. No separate "achievements" hunt.

---

## 11. The component language

Five components cover almost every tournament screen. Build these once and the
product stays coherent.

### `TournamentCard`

For the noticeboard and the preview.

```
Club Night · Thursday
Riverside Club · 7:00 pm
6 rounds · similar records · 8/16 players
[ Join ]                                  Live
```

One metadata line. One action. State as a quiet chip, not a coloured banner.

### `StateLine`

The sentence + baton at the top of the room. It is the only place a filled
button is allowed.

### `TableCard`

```
Table 3                    Playing
@eli  —     @fay  —
[ Join ]  [ Watch ]        (player view)
[ Post result ]            (director view)
```

Same card, affordances change with role and state. Never a table element.

### `ResultSheet`

The bottom sheet from §8. One implementation, used by directors, players (if
enabled) and amendments.

### `RunSheet`

Five rows, one action each, expanding in place. This replaces the entire
director toolbox.

### `StandingsList`

Rows, not columns. Tap-to-expand player card. Tiebreak explanation on demand.

Supporting pieces: `FeedItem`, `ReadinessChecklist`, `PairingChooser`,
`ShareCard`, `EmptyRoom`.

---

## 12. The pairing chooser

This is where Koala can beat Woogles most clearly. Woogles asks the director to
choose an algorithm and then configures 23 fields. Koala asks what they want to
happen, then shows the schedule.

```
How should round 3 pair?

┌ Similar records meet ───────────── Recommended ┐
│ Players on 2–0 play each other, then 1–1,      │
│ then 0–2. Spread breaks ties.                  │
│                                                 │
│ R3  @ana v @ben    @cy v @dee    @eli v @fay    │
│ R4  winners meet   …                            │
│                                                 │
│ 2 players have already met; one repeat needed.  │
└─────────────────────────────────────────────────┘
```

Each card shows:

- a plain-language outcome,
- the **actual** next two rounds for this field (the planner from the audit),
- the trade-off in one line ("Top 4 meet only in the final two rounds"),
- a Recommended badge when it fits the field and round count,
- an unavailable state with an action ("Needs an even number of players. Add a
  bye or remove one player.").

A quiet **All formats** link reveals the full list for power users, with the
same preview. The four presets:

1. **Similar records meet** — the default. Swiss-style weighted matching.
2. **Everyone plays everyone** — round robin, with a cycle-fit note.
3. **Top seeds meet late** — factor/COP-style, for finals and championships.
4. **I'll set the pairings** — manual, with drag-free tap-to-pair.

No raw enums, no per-round form, no modal per range. Advanced controls
(spread cap, max repeats, reset round, Gibson) live under **Advanced** inside
the chosen card, collapsed, with defaults already correct.

---

## 13. The director ladder, in the UI

The trust model should be visible, not a hidden permission.

- A **Director level** chip on the profile and in the create sheet:
  `Host` · `Community` · `Rated` · `Certified`.
- A progress line where it matters:
  "Run 2 more events with 8+ players to unlock rated events."
- A **public director record**: events run, completion rate, average fill,
  corrections, disputes. Linked from every event.
- No request form. Host is instant. Rated is earned. Certified is invited.

This turns the thing Woogles hides behind a pending queue into a progression
the organizer can see and act on.

---

## 14. Mobile and accessibility

The director console is where most tournament software fails on a phone. Koala
should be usable one-handed at a club table.

- **375px is the design width for the director surfaces**, not a degraded
  desktop. Table cards stack; the result sheet is full-height; the run sheet is
  a vertical list.
- **No horizontal tables anywhere.** Standings are rows. Pairings are cards.
- **Bottom action bar** on mobile for the baton, so the primary action is always
  under the thumb.
- **Minimum 44px targets**, 16px body text, no 9–10px labels.
- **Keyboard result entry** on desktop: Tab between scores, Enter to post.
- **Screen reader labels**: "Table 3, Eli versus Fay, playing"; "Post result for
  table 3".
- **Reduced motion**: pairings appear, they do not fly in.
- **Colour is never the only signal**: state chips carry words, not just dots.
- **Light and dark** both use the existing semantic tokens.

---

## 15. Copy system

Rules:

- Second person, present tense, verbs first.
- No engine vocabulary in the player surface.
- Numbers always carry context: "8 of 16 players", "3 tables still playing",
  "starts in 12 min".
- Relative time over clock time, except in the event header where the absolute
  start is the anchor.
- One sentence of explanation, then the action.

Examples:

| Instead of | Write |
|---|---|
| "Pairings have been generated." | "Round 2 is paired." |
| "No pairings available for this round." | "Round 3 is not paired yet." |
| "Cannot open check-ins for IRL tournaments." | "In-person events check players in at the door. Add them yourself, or switch to online." |
| "Invalid result: VOID not permitted." | "This table already has a result. Edit it instead." |
| "Tournament is not started." | "Start round 1 when at least 2 players are checked in." |
| "COP (Castellano O'Connor Pairings)" | "Top seeds meet late" |

---

## 16. Empty, error and edge states

These are where trust is won.

| Situation | Design |
|---|---|
| Draft, no players | A share card with copy link and QR, plus "Share in your club chat". Not an empty table. |
| No events tonight | "No tournaments tonight. Start one in 30 seconds." with the create sheet. |
| Pairing impossible | "Two players have already met and no other draw exists. Allow a repeat?" with **Allow repeat** / **Edit pairings**. |
| Late joiner | "Add @player to round 3? They'll get a bye for rounds 1–2." with **Add** / **Cancel**. |
| Result conflict | Both scores shown, one choice, one edit. |
| Director disconnect | The run sheet shows "Last synced 20s ago"; results queue locally and sync. |
| Round paired early | "2 tables are still playing. Their results will count when posted." |
| Player not checked in | "You're registered but not checked in. Check in to play round 1." One tap in the Next up strip. |
| Event cancelled | A single notice in the room and on the card; no silent disappearance. |

---

## 17. UX scorecard

How the redesign is expected to beat Woogles, stated testably.

### Nielsen heuristics

| Heuristic | Woogles | Koala mechanism |
|---|---|---|
| Visibility of system status | Tabs + tables; state scattered | One state line + live table grid + feed |
| Match to the real world | `COP`, `FORFEIT_LOSS`, `Amendment` | Club-night language; four outcomes |
| User control and freedom | Modal-by-modal; unstart is destructive | Undo window, draft, explicit confirmations, no hidden mode |
| Consistency | 18 tools, each its own modal | Five components, one baton pattern |
| Error prevention | Settings discovered later as errors | Preflight checklist, publish gate, defaults, inline constraints |
| Recognition over recall | Director must know which tool | Run sheet shows the next action |
| Flexibility | Expert surface everywhere | Simple/Director switch; Advanced disclosure |
| Aesthetic and minimalist design | Dense admin UI | Calm rules, one idea per row, surface over borders |
| Error recovery | Amendment toggle, no history | Edit with reason + feed audit |
| Help and documentation | Help tooltips per field | Inline consequence lines + planner previews |

### Task metrics to instrument

- **Time to create a weekly event**: target < 60s (Woogles: minutes, plus later
  configuration).
- **Taps from "round paired" to "in game"**: target 1 (Woogles: event → GAMES →
  find table → join).
- **Taps to post a result**: target 4 (Woogles: tool → modal → 7 fields →
  Amendment if editing).
- **Time to pair a round**: target < 15s including the preview decision.
- **Mobile task success at 375px**: target 100% for create, pair, post result.
- **Support questions per event**: target < 0.2.
- **Event completion rate** (started → finished): target > 90%.
- **Return rate of hosts**: the real product metric.

---

## 18. What not to do

- **Do not build a wizard.** A wizard hides the whole event behind steps; the
  director cannot see the consequence until the end.
- **Do not use tabs for the room.** Tabs make the player choose; the room
  should know.
- **Do not expose the engine's vocabulary.** No `COP`, `VOID`, `BYE`,
  `FORFEIT_LOSS`, `Amendment` in the player or default director surface.
- **Do not put advanced settings on the night-of screen.** Preflight is
  preflight. The run sheet has five rows.
- **Do not make the director console a separate app.** Same room, clipboard on.
- **Do not use a table element for pairings or standings on mobile.**
- **Do not hide the director's mistakes.** Undo, then an audit line. Never a
  silent edit.
- **Do not gate hosting behind approval.** Gate *rating*, not *creating*.

---

## 19. Build order

The UX should ship in three visible slices, each usable on its own.

**Slice A — the room (player-first)**
- `/tournaments` noticeboard, `/tournaments/[slug]` room, Next up strip.
- Auto-run Arena (Canopy) on the new room; `/canopy` redirect.
- Table cards, standings list, feed, ceremony.
- This proves the core loop with zero director complexity.

**Slice B — the sheet (director creation + night of)**
- `/tournaments/new` one-sheet creation with house rules and preview.
- Publish gate and preflight checklist.
- Run sheet, pairing chooser, result sheet.
- Director mode switch.

**Slice C — depth and trust**
- Advanced pairing controls, amendments with reasons.
- Public director record and the ladder.
- Reports (TSH / TOU / CSV) and printable scorecards.
- Clubs, stewards, recurring events.

This keeps the earlier strategic cut (Arena first) but changes the *shape* of
what ships: the Arena runs inside the room, not beside it.

---

## 20. Open decisions

1. **Do players ever post their own results?** Default: no for rated, optional
   for casual. The result sheet is director-first.
2. **Does the room auto-advance the baton?** Recommended: yes for pairing when
   all results are in, but never without a confirmation for the first round.
3. **How much of the run sheet is time-based vs state-based?** Recommended:
   state-based. Times are labels; the checklist is the truth.
4. **One room per division or one room with a division switcher?** Recommended:
   one room, divisions as a segmented control only when >1.
5. **Does the noticeboard show clubs or events first?** Recommended: events
   first, club as metadata; a club page is a filter, not the home.
6. **How loud is the ceremony?** Recommended: one champion card, one personal
   card, one share action. No confetti storm.

---

## 21. The one-sentence test

If a club organizer can run a six-round night from a phone, without opening a
settings page, and a first-time player can get to their table without being told
which tab to tap, the redesign worked.
