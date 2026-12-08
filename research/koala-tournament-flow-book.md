# Koala Tournaments — the flow book

Status: the source of truth for tournament flows. It supersedes the wizard and
organizer-console sections of `koala-tournament-blueprint.md` and the flow
sections of `koala-tournament-ux-redesign.md`. The strategy in the blueprint
(one engine, two operators; Canopy becomes the Arena format) still holds.

Read with:

- `koala-tournament-originality-audit.md` — what must not look like Woogles.
- `woogles-pairing-and-reports-audit.md` — what the engine must actually do.
- `koala-calm-ui-sprints.md` — the visual rules every screen follows.

---

## 0. How to read this

Every flow is written as a **flow card**:

- **Actor** — who starts it.
- **Trigger** — what makes it happen.
- **Pre** — what must already be true.
- **Steps** — what the person does and what the system does.
- **Ends** — the state it lands in.
- **Edges** — the cases that break naive designs.
- **Copy** — the exact words, where they carry weight.

If a flow is not here, it is not in scope. If a screen contradicts a flow, the
flow wins and the screen is wrong.

---

## 1. The promise

> **Run a club night from your phone. Play a tournament without leaving the
> room.**

Two audiences, one surface:

- A host who has never read a pairing manual can create, publish and run an
  event without opening a settings page on the night.
- A player can get from "round paired" to "in the game" in one tap, and always
  knows where they stand.

The product is a **clubroom**, not a control panel. It has a noticeboard, a
room, tables, a score slip and a ceremony. Everything else is plumbing.

---

## 2. The six laws

1. **The room knows what you need.** The event page chooses Tables or Standings
   from state. The player never picks a tab.
2. **One baton.** Exactly one filled button per surface. It becomes the next
   action when the current one is done.
3. **The table fills before it deals.** Presence is spatial: take a seat, see
   your opponent, then start. No ready button, no dead wait.
4. **The director never configures on the night.** Configuration is preflight.
   The night surface is a five-row run sheet.
5. **Nothing is lost and nothing is silent.** Every result, edit and override
   leaves a visible trace. Undo precedes audit.
6. **The player never hunts.** If a player is in a live event, their next action
   is on the home surface, not behind navigation.

---

## 3. The cast

### Hosting and access

- **Any signed-in player** can create and run tournaments (publicly listed or
  link-only, rated or casual). No tier lock or approval queue.
- **Clubs** are deferred (not in v1). Events are run by a Host and their
  event crew, using host-level house rules.

### Event crew

| Role | Can | Cannot |
|---|---|---|
| **Host** | Everything a Director can, plus crew and event deletion | Edit a rated result after final; award an official trophy; edit/override their own table |
| **Director** | Pair, seat, post IRL/forfeit/void results and amend with a reason, pause, finish | Delete the event; change the Host; edit/override their own table |
| **Steward** | See the run sheet, nudge, message, flag a table, look on | Change pairings or results |
| **Scorekeeper** | Post IRL results, amend with a reason | Pair, finish, change settings; edit/override their own table |

### Other actors

- **Guest** — can join casual events, play, look on; must create an account to
  join rated events or create tournaments.
- **Koala official** — rated review, void, official corrections, official trophies.
- **Moderator** — conduct, sanctions, fair-play investigations.

### Hard rules

1. **Players never enter results.** Online tables record automatically from
   the game engine when a game ends; only crew (`Host`, `Director`,
   `Scorekeeper`) enter in-person board scores or forfeits/voids/amendments.
2. **Directors and crew can play.** Online games are auto-scored; any manual
   result action (IRL entry, amendment, forfeit, void, dispute resolution) on a
   table where a crew member is playing must be performed by another crew member
   or an official (**self-table lock**).
3. Results are immutable after archive, except an official correction with an
   audit entry.
4. Every destructive action requires a reason.
5. A Steward can see everything and change nothing.
6. If a person holds two roles, the audit records which hat they wore.

---

## 4. The vocabulary

The player surface never uses engine words. The director surface uses them only
behind Advanced.

| Engine / Woogles | Player | Director |
|---|---|---|
| Pairing | Table | Table |
| Ready | Take your seat | Seat player |
| Watch | Look on | Look on |
| Check-in | I'm here | Door list |
| Registration | Join / RSVP | Entries |
| Bye | Sitting out | Bye |
| Forfeit | No result | Forfeit |
| Void | Cancelled game | Void |
| Swiss / COP | — | Similar records meet / Top seeds meet late |
| Amendment | — | Edit result |
| Unstart | — | Return to draft |
| Unfinish | — | Reopen |
| Export | — | Send results |

Words that stay because they are the sport's words: round, division, standings,
spread, bye.

---

## 5. The map

| Route | Surface | Who |
|---|---|---|
| `/tournaments` | Noticeboard | Everyone |
| `/tournaments/new` | Set the table (create sheet) | Host+ |
| `/tournaments/[slug]` | The room | Everyone with access |
| `/tournaments/[slug]?mode=director` | The room with the clipboard | Crew |
| `/tournaments/[slug]/table/[n]` | Waiting room / table | Seated players, lookers |
| `/tournaments/[slug]/settings` | Preflight settings | Host, Director |
| `/tournaments/[slug]/report` | Ceremony / report | Everyone |
| `/directors/[handle]` | Public director record | Everyone |
| `/canopy` | 308 redirect to `/tournaments/canopy` | Everyone |

Deferred (not in v1): `/clubs/[slug]`.
No `/tournaments/[slug]/run` console. Bookmarks redirect to `?mode=director`.

---

## 6. The state machines

### 6.1 Event

```
draft
  │ publish
  ▼
scheduled ──open registration──▶ registration ──close entries──▶ checkin ──start──▶ live
  │                                   │                              │
  │ cancel                            │ cancel                       │ cancel
  ▼                                   ▼                              ▼
cancelled                          cancelled                      cancelled
live ──pause──▶ paused ──resume──▶ live
live ──all rounds complete──▶ final ──finish──▶ archived
final ──reopen──▶ live
live ──void (official)──▶ voided ──archive──▶ archived
```

- `checkin` exists only for **Door list** events (in person, limited seats).
  **Open door** events go `registration → live`.
- `scheduled` means published and visible but registration has not opened.
- `final` is the correction window. `archived` is immutable. For rated events,
  `finish` starts the 24-hour window and archive happens automatically at the
  end; for casual events, `finish` archives immediately.

### 6.2 Entry

```
invited ──accept──▶ registered ──door──▶ checked_in ──start──▶ active ──done──▶ finished
                        │                   │
                        ├─ waitlisted ──────┘ (promotion)
                        ├─ withdrawn
                        └─ no_show
checked_in ──remove──▶ removed
active ──disqualify──▶ disqualified
```

### 6.3 Round

```
unpaired ──open──▶ pairing ──confirm──▶ paired ──publish──▶ open ──all results──▶ complete
                        │
                        └─ failure ──▶ unpaired (repair)
```

### 6.4 Table

```
waiting ──one seat──▶ half_seated ──second seat──▶ set ──deal──▶ live ──game end──▶ recorded
   │                      │                         │
   │                      ├─ hold ──▶ held ──resume─┘
   │                      └─ grace expires ──▶ abandoned
   └─ bye / forfeit / void ──▶ recorded

recorded ──amend──▶ recorded (new version)
live ──dispute──▶ disputed ──resolve──▶ recorded | voided
```

### 6.5 Result

```
pending ──record──▶ recorded ──▶ confirmed
                         ├─ amended (with reason)
                         ├─ disputed ──▶ resolved | voided
                         └─ voided
```

### 6.6 Role and tier

```
Host (0) ──1 completed event──▶ Community (1)
Community ──2 events, 8+ players, clean record, ID verified──▶ Rated (2)
Rated ──invitation──▶ Certified (3)
```

Demotion: upheld dispute on a rated event → one tier down, results voided,
rating reverted.

---

## 7. The flow atlas

| Group | Flows |
|---|---|
| **A · Arrival** | A1 first visit · A2 join · A3 account · A4 follow · A5 next-up |
| **B · Hosting** | B1 become host · B2 create · B3 start from last week · B4 house rules · B5 divisions · B6 rated · B7 publish · B8 invite · B9 crew · B10 recurring · B11 edit · B12 cancel |
| **C · Entry** | C1 open door · C2 club-only · C3 waitlist · C4 withdraw · C5 door list · C6 late arrival · C7 no-show · C8 walk-in · C9 remove · C10 changes after start |
| **D · Round** | D1 open · D2 chooser · D3 preview · D4 failure · D5 manual · D6 publish draw · D7 take your seat · D8 deal · D9 hold · D10 nudge · D11 escalate · D12 look on · D13 late joiner · D14 bye · D15 forfeit/void · D16 abandoned · D17 re-pair |
| **E · Play and result** | E1 handoff · E2 disconnect · E3 score slip · E4 player result · E5 conflict · E6 amend · E7 dispute · E8 undo · E9 void · E10 post-final correction |
| **F · Between rounds** | F1 standings · F2 close with pending · F3 pair early · F4 pause · F5 withdraw · F6 late entrant · F7 firsts · F8 division move |
| **G · Finish** | G1 finish · G2 ceremony · G3 share · G4 report · G5 send results · G6 reopen · G7 archive · G8 delete draft |
| **H · Trust and ops** | H1 promotion · H2 director record · H3 club · H4 steward · H5 audit · H6 safety · H7 table cam · H8 support · H9 provisional rated · H10 official correction |
| **I · System and edge** | I1 offline · I2 timezone · I3 accessibility · I4 empty states · I5 capacity · I6 identity · I7 integrity · I8 data |

# A · Arrival

### A1 · First visit to the noticeboard

**Actor** Guest · **Trigger** Opens `/tournaments` · **Pre** none

1. The page opens on **On now**, then **Tonight**, **This week**, **Later**.
2. Each card shows: name, club, time, format in plain words, players, state,
   one action.
3. The top strip shows **Your events** if signed in; otherwise a quiet
   "Sign in to keep your results".
4. The only filled button is **Start an event** in the header, and it is a
   quiet secondary for guests until they sign in.
5. Filters are three chips: Online / In person, Rated / Casual, Open now.

**Ends** A card is opened, or the create sheet is opened.

**Edges** No events tonight → "No tournaments tonight. Start one in 30
seconds." + create sheet. All events full → "Join a waitlist" is still the
action.

**Copy** "On now" not "Live tournaments". "8 of 16 players" not "8/16".

---

### A2 · Join an event

**Actor** Player or guest · **Trigger** Taps **Join** on a card · **Pre** event
in `registration`, capacity available (or waitlist on)

1. A join sheet shows the four things that matter: when, format, rules, rated.
2. If signed in: **Join** is the only filled button.
3. If guest and the event is casual: name/handle field + **Join as guest**.
4. If the event is rated or club-only: "Create an account to join rated
   events" inline, then resume the join without losing the sheet.
5. Full → **Join waitlist**, with position and the claim window explained.
6. On success: "You're in. We'll remind you 1 hour before." Add to calendar is
   a text link.
7. The Next-up strip appears on `/play` immediately.

**Ends** Entry `registered` (or `waitlisted`).

**Edges** Registration not open yet → **Notify me**. Event starts in < 10 min →
"Joining late. You'll start in round 2." with the consequence shown before
confirming.

---

### A3 · Account creation during join

**Actor** Guest · **Trigger** Rated/club event, or guest chooses to save ·
**Pre** join sheet open

1. The sheet expands inline: handle, email, password. No redirect.
2. The event context stays on screen.
3. On success, the join completes automatically.
4. A guest entry from a previous event can be claimed later from the profile.

**Ends** Entry `registered`.

**Edges** Email already exists → "Sign in instead" keeps the event context.
Abandoned sign-up → the guest entry remains, claimable for 7 days.

---

### A4 · Follow a club or get notified

**Actor** Player · **Trigger** Taps the club name on a card, or **Notify me**
on an unopened event

1. Club page opens: identity, upcoming events, house rules summary, crew.
2. **Follow** is one tap; it enables club-event notifications.
3. **Notify me** on an event adds a single reminder at registration open.
4. Preferences are one row: "Clubs and events: in-app, email, push" with
   sensible defaults.

**Ends** Following / reminder set.

**Edges** Unfollow removes future notifications, not past entries.

---

### A5 · The Next-up strip

**Actor** Player · **Trigger** Any visit to `/play`, `/tournaments`, or the app
home · **Pre** an active or upcoming entry

1. The strip shows exactly one event, the most urgent:
   - "Club Night · Thursday 7pm · starts in 2 days" → **View**
   - "Check in for Club Night" → **I'm here**
   - "Round 2 · Table 3 vs @mara" → **Take your seat**
   - "Table set · dealing in 3…" → automatic
   - "Round 2 · playing" → **Return to table**
   - "Round 2 recorded · you 412–388 Mara" → **See slip**
   - "You finished 3rd · +214" → **See report**
2. It never shows more than one event. A quiet "2 more events" link opens the
   noticeboard filtered to the player.
3. It is the only place the player needs for tournaments.

**Ends** The player acts or dismisses for this session.

**Edges** Two events overlap → the one in a live round wins; the other shows a
conflict line in the noticeboard.

---

# B · Hosting

### B1 · Become a host

**Actor** Signed-in player · **Trigger** Taps **Start an event** · **Pre** none

1. The create sheet opens immediately. No application, no queue, no tier lock.
2. Any signed-in player can create listed or link-only events, rated or casual.
3. Hosting is free and instant.

**Ends** Create sheet open.

**Edges** Guest → sign in inline, then the sheet opens with the same context.

---

### B2 · Create an event

**Actor** Signed-in host · **Trigger** **Start an event** · **Pre** signed in

1. One sheet, top to bottom:
   - **Name** — prefilled "Club Night · Thursday".
   - **When** — date, doors, first round. Default next Thursday 7pm.
   - **Where** — Online / In person / Hybrid.
   - **Players** — Anyone / Link only.
   - **Format** — four intent cards, one recommended.
   - **Rules** — one summary line from host house rules + **Change**.
   - **Rated** — toggle (on by default) with an explanation of the rated
     contract.
   - **Divisions** — "Division 1 · Open" + **Split into divisions**.
   - **Preview** — the live event card.
2. Primary: **Create draft**. Secondary: **Start from last week**.
3. Nothing is listed until publish.

**Ends** Event `draft`; the room opens with the baton on **Publish event** and a
readiness checklist.

**Edges** No rating history → format recommendation defaults to "Similar records
meet" for 8+ players, "Everyone plays everyone" for ≤ 8.

**Copy** "Set the table" as the sheet title. "Create draft", never "Create
tournament".

---

### B3 · Start from last week

**Actor** Signed-in host · **Trigger** Secondary action on the create sheet, or
a card on the noticeboard for hosts · **Pre** at least one past event

1. A compact list of past events, most recent first, with player counts.
2. Selecting one clones: name pattern, where, format, rules, divisions,
   visibility, crew, arrival model, notification settings.
3. It clears: entries, results, pairings, standings, trophies.
4. The date moves to the next matching slot; the name stays editable.
5. A one-line diff shows what changed: "Same format and rules. New date. 0
   players."

**Ends** New event `draft`.

**Edges** Past event used retired defaults → pre-fill current defaults and note
it once.

---

### B4 · House rules

**Actor** Signed-in host · **Trigger** **Rules → Change** on the create sheet ·
**Pre** none

1. House rules are stored at the host level, not per event (clubs deferred).
2. Fields: lexicon, clock, challenge rule, default format, arrival model,
   division policy, spectators, table talk.
3. Each row has a one-line consequence, not a help tooltip.
4. Changing house rules affects future events only. A live event keeps the
   rules it started with.

**Ends** Rules saved.

**Edges** A host has no rules yet → sensible defaults are pre-filled and marked
"Koala defaults". No blank form.

**Copy** "5 min · NWL · 5-point challenge" not "Initial minutes: 5, increment:
0, lexicon: NWL23, challenge: FIVE_POINT".

---

### B5 · Divisions and flights

**Actor** Host+ · **Trigger** **Split into divisions** · **Pre** entries are
known or expected

1. Default is one open division.
2. **Split into divisions** offers a suggested split by rating:
   - "2 divisions, balanced by rating" with a preview of who lands where.
   - "3 divisions" if the field is large.
3. The preview is editable: drag-free **Move to…** on a player row.
4. Divisions can be renamed inline; removing a division requires moving its
   players first.
5. Each division shows its own format and round count if they differ.

**Ends** Divisions set.

**Edges** Late entries → "Suggested division: 2" based on rating, with an
override. A division with < 2 players at start → merge prompt, never a silent
single-player division.

**Copy** "Division 1 · Open" and "Division 2 · Under 1600" not "General" and
"Division 2".

---

### B6 · Rated toggle

**Actor** Signed-in host · **Trigger** Toggles **Rated** · **Pre** event not
started

1. The **Rated** toggle is on by default and available to any signed-in host.
2. The toggle explains the contract:
   - players must have an account to join;
   - results are provisional for 24 hours after finish;
   - corrections require a reason and are auditable;
   - directors/crew may play, with manual edits on their own table locked to
     another crew member or an official.
3. Turning it on adds a rated badge to the preview and the event card; turning
   it off marks the event casual.

**Ends** Rated flag set.

**Edges** Fewer than 2 players at start → cannot start until 2+ players are
entered.

---

### B7 · Publish

**Actor** Host+ · **Trigger** **Publish event** · **Pre** draft

1. The readiness checklist auto-checks:
   - name and time
   - where
   - a format
   - a rule set
   - at least one division
   - a share link
2. Each unchecked row is a link to the exact control, not a modal maze.
3. **Publish** is enabled only when all required rows are checked.
4. Publishing sets `scheduled` (if registration opens later) or `registration`.
5. The event appears on the noticeboard per visibility.

**Ends** Event `scheduled` or `registration`.

**Edges** Publishing a link-only event skips the noticeboard but keeps the
share link. Publishing with 0 players is allowed; the room shows the share
card, not an empty table.

**Copy** "Ready to publish" not "Validation passed".

---

### B8 · Invite

**Actor** Host+ · **Trigger** **Invite** on the room or the share card · **Pre**
published or draft

1. Share sheet: copy link, QR, club chat, email.
2. The link is the same for public and link-only events; visibility controls
   listing, not access.
3. The invite list shows joined / pending / declined, with a nudge for pending.
4. QR is printable as a table card for in-person events.

**Ends** Invites sent.

**Edges** Link-only event forwarded outside the club → still works; the host
sees "joined via link" in the entry list.

---

### B9 · Crew

**Actor** Host · **Trigger** **Crew** in the run sheet · **Pre** event exists

1. Crew sheet lists Host, Directors, Stewards, Scorekeepers.
2. **Add** searches by handle or creates an invite link with a role attached.
3. Each role card states its powers in one sentence.
4. Public credit line: "Run by @ana, with @ben (steward)".
5. Only the Host can remove crew. The last Host cannot leave; transfer first.

**Ends** Crew set.

**Edges** A Director tries to add a Director → allowed if the Host enabled
"Directors can invite crew"; otherwise a request goes to the Host.

---

### B10 · Recurring events

**Actor** Host+ · **Trigger** **Repeat** in the When row · **Pre** none

1. Repeat weekly / biweekly / monthly, with an end date or occurrence count.
2. Each occurrence is its own event and room; house rules and crew are shared.
3. A series page lists past and upcoming occurrences.
4. Editing the series changes future occurrences only; a live occurrence is
   untouched.

**Ends** Series created.

**Edges** A skipped week → the occurrence is cancelled, not silently missing.
A holiday break → "Pause series" with a resume date.

---

### B11 · Edit a published event

**Actor** Host+ · **Trigger** **Event settings** in the run sheet · **Pre**
event exists

1. Settings open as a preflight sheet, not a tab.
2. Rows show their lock state:
   - name/time: editable until start
   - where/format/rules: editable until the first pairing
   - visibility: editable until start
   - rated: editable until start, with eligibility re-check
   - divisions: editable until the first game in that division
3. A locked row says "Locked at start" and why.
4. Changing a play-affecting rule after the first pairing offers **Cancel and
   recreate**, never a silent mutation.

**Ends** Settings saved or a new draft created.

**Edges** Shortening the round count mid-event → not allowed; finish the event
or void remaining rounds with a reason.

---

### B12 · Cancel or reschedule

**Actor** Host+ · **Trigger** **Cancel** / **Reschedule** · **Pre** event not
archived

1. Before start: choose **Cancel** or **Reschedule**.
2. Cancel notifies every entry, releases waitlists, and archives the event with
   a visible reason. If payment exists later, refund follows automatically.
3. Reschedule proposes a new time; entries choose **Keep my place** or
   **Withdraw**. Non-responders keep their place by default.
4. After start: only **Pause** or **Void** (official) are available; cancel is
   gone.

**Ends** `cancelled`, `scheduled` with a new time, or `voided`.

**Edges** Cancel 10 minutes before start → same flow, with a stronger notice:
"This starts in 10 minutes. Cancel anyway?"

---

# C · Entry

### C1 · Open-door registration

**Actor** Player · **Trigger** Joins an online event · **Pre** `registration`

1. Join is immediate; no check-in step exists for open-door events.
2. The entry is `registered`; it becomes `active` at start.
3. At the first round, a player who does not take a seat is handled by the
   table grace flow, not by a pre-event check-in.
4. This is the default for Arena and online club events.

**Ends** `active` at start.

**Edges** A player joins 2 minutes before start → allowed; they are seeded last
and may get a bye.

---

### C2 · Club-only registration (deferred)

Deferred until clubs ship. Until then, `Players` is **Anyone** or **Link
only**.

---

### C3 · Waitlist

**Actor** Player · **Trigger** Event full · **Pre** waitlist enabled

1. **Join waitlist** shows position and the claim rule:
   "You'll get 15 minutes to claim a seat when one opens."
2. Promotion sends one in-app + push/email notification.
3. Claiming opens the join sheet with the seat held.
4. Expiry passes the seat to the next person and tells the player.

**Ends** `registered` or `expired`.

**Edges** Two seats open at once → the first two on the list are promoted
together. A player already in another overlapping event → warning, not a block.

---

### C4 · Withdraw

**Actor** Player · **Trigger** **Withdraw** on the event · **Pre** entry exists

1. Before start: one confirmation, free.
2. After start: the sheet explains the consequence: "Your completed results
   stand. Future rounds will not include you."
3. The director sees the withdrawal in the run sheet immediately.

**Ends** `withdrawn`.

**Edges** Withdraw during a live game → the game is forfeited per the event
policy; the player confirms.

---

### C5 · Door list check-in

**Actor** Player or Host · **Trigger** Door opens 30 minutes before an in-person
event · **Pre** `checkin`

1. Player sees "I'm here" in the Next-up strip; one tap checks them in.
2. Host sees the **Door list**: names, avatars, here/not here, search, walk-in.
3. Host can tap a player in on their behalf.
4. At start, unchecked entries become `no_show`; their seats release to the
   waitlist.
5. The door list is the only check-in surface. There is no open/close check-in
   modal.

**Ends** `checked_in` or `no_show`.

**Edges** Player has no phone → host taps them in. Player arrives late → late
arrival flow (C6).

---

### C6 · Late arrival and grace

**Actor** Player, Director · **Trigger** Round starts and a player is not seated
· **Pre** round `open`

1. The table shows "Waiting for Mara" with presence.
2. The grace window runs: 3 minutes online, 5 minutes in person (configurable).
3. At expiry, the table appears in the run sheet as "Table 3 · waiting 3m".
4. Director chooses: **Seat player** (manual), **Substitute**, **Bye**, or
   **Forfeit**.
5. The choice notifies both players and writes a feed line.

**Ends** `live`, `recorded` (bye/forfeit), or `abandoned`.

**Edges** Player messages "2 minutes" → the director can extend the grace once
by 2 minutes, visibly.

---

### C7 · No-show

**Actor** Director · **Trigger** Grace expired or player absent at the door ·
**Pre** round open or check-in closed

1. Director taps **No-show** on the entry or the table.
2. The entry becomes `no_show`; future pairings are removed.
3. The opponent gets a bye or forfeit win per the event policy, shown before
   confirming.
4. The player is notified and can appeal to the director.

**Ends** `no_show`; table `recorded`.

**Edges** Player appears after being marked → director can reinstate before the
next round; the current round result stands.

---

### C8 · Walk-in

**Actor** Director · **Trigger** A person arrives without an entry · **Pre**
event live or check-in open

1. **Add walk-in** searches by handle or creates a guest name.
2. Before round 1: normal entry, seeded last.
3. After round 1: late-join flow (D13), with the bye consequence shown.
4. A guest walk-in can be claimed later by creating an account.

**Ends** `active`.

**Edges** Full event → walk-in only if the director removes someone or the
division has space.

---

### C9 · Remove or disqualify

**Actor** Director or official · **Trigger** **Remove** on an entry · **Pre**
event live

1. Remove between rounds: future pairings are removed; completed results stand.
2. Disqualify: same, plus a flag and a reason; rated events require official
   review.
3. A reason is mandatory; the audit and the feed record it.
4. The player is notified with the reason.

**Ends** `removed` or `disqualified`.

**Edges** Removing the last opponent in a division → merge or bye prompt, never
an empty round.

---

### C10 · Entry changes after start

**Actor** Director · **Trigger** Add, remove or move a player mid-event ·
**Pre** event live

1. **Add** → late-join flow.
2. **Remove** → between rounds only; if a game is live, finish or forfeit first.
3. **Move division** → only before that player's first game in the current
   division; confirm the reset of their standing in the new division.
4. Every change shows its consequence before confirming.

**Ends** Updated entry.

**Edges** Moving a player with a completed game → not allowed; create a new
entry in the target division with a fresh record.

---

# D · The round

### D1 · Open a round

**Actor** Director (or scheduler) · **Trigger** The baton **Pair round N**, or
the scheduled time · **Pre** event live, at least 2 active players

1. The system checks readiness:
   - previous round complete, or early pairing explicitly chosen;
   - enough active players;
   - no unresolved table disputes.
2. If a check fails, the baton explains the one blocker and the action.
3. Otherwise the pairing chooser opens.

**Ends** Draw proposed.

**Edges** Auto-pair at a scheduled time → a 2-minute warning in the run sheet,
with **Hold** to delay.

---

### D2 · Pairing chooser

**Actor** Director · **Trigger** Opening a round · **Pre** draw not yet paired

1. Four intent cards, one recommended:
   - **Similar records meet** (default for 8+)
   - **Everyone plays everyone** (default for ≤ 8)
   - **Top seeds meet late**
   - **I'll set the pairings**
2. Each card shows the actual next two rounds for this field, not a sample.
3. Each card states one trade-off: "Top 4 meet only in the final two rounds."
4. **Advanced** inside a card reveals spread cap, repeat policy, reset round,
   Gibson and bye placement, with defaults already correct.
5. Selecting a card opens the draw preview.

**Ends** Intent chosen.

**Edges** A field that cannot support an intent → the card is disabled with an
action: "Needs 8 players. You have 6. Add players or choose another."

**Copy** No algorithm names in the main flow. "Similar records meet", not
"Swiss".

---

### D3 · Preview the draw

**Actor** Director · **Trigger** Selecting an intent · **Pre** intent chosen

1. The preview shows every table, in table order, with names and firsts.
2. A summary line states the facts that matter:
   - "11 tables · 1 bye · 1 repeat (Ana and Ben met in round 2)."
3. Repeats and byes are highlighted with a plain explanation.
4. **Edit tables** switches to manual pairing with the preview as the starting
   point.
5. **Pair round** publishes the draw.

**Ends** Draw confirmed or manual edit.

**Edges** A repeat is unavoidable → offer **Allow repeat** once, with the
reason shown. Never hide it.

---

### D4 · Pairing failure and repair

**Actor** Director · **Trigger** No legal draw exists · **Pre** pairing

1. The error is a sentence and an action, never a code:
   "Two players have already met and no other draw exists."
2. Options: **Allow one repeat**, **Change this round's format**, **Edit tables
   manually**.
3. If a repeat is allowed, the draw marks it: "Repeat · round 2".
4. The decision is audited and visible in the feed as "Pairing adjusted: repeat
   allowed".

**Ends** Draw published.

**Edges** Over-constrained manual blocks → the same screen lists the specific
block: "Ana cannot play Ben or Cy. Clear one block or add a player."

---

### D5 · Manual pairing

**Actor** Director · **Trigger** **I'll set the pairings** or **Edit tables** ·
**Pre** round unpaired

1. The player list sits beside empty table slots.
2. Tap a player, then another, to pair them. Tap a player, then **Bye**, to sit
   them out.
3. Validation is live: already paired, already met, division mismatch, blocked.
4. **Publish draw** is enabled only when every active player is placed.
5. The director can undo a pair with one tap before publishing.

**Ends** Draw.

**Edges** Odd field → the bye slot appears automatically; the director can move
it to another player.

---

### D6 · Publish the draw

**Actor** Director · **Trigger** **Pair round** · **Pre** draw previewed

1. Tables become visible in the room; the round state becomes `open`.
2. Every active player gets one notification: "Round N · Table X · take your
   seat."
3. The state line changes to "Round N · 0 of 11 tables finished", and the baton
   becomes **Post a result**.
4. Lookers can open any table; seating is reserved for the two players.

**Ends** Round `open`.

**Edges** Publishing a round with an unresolved repeat → the repeat is marked
on the table card, not hidden.

---

### D7 · Take your seat

**Actor** Player · **Trigger** Draw published · **Pre** active entry, table
assigned

1. The Next-up strip shows "Round N · Table X vs @opponent" → **Take your
   seat**.
2. Tapping opens the waiting room, not the game. The player's tile drops into
   their seat.
3. The table card moves to `half_seated`; the room shows one tile down.
4. The opponent sees presence: "Eli is at the table."
5. If the opponent is offline, the card shows "last seen 4m ago" rather than a
   dead wait.
6. Leaving the waiting room lifts the tile before the deal; no penalty.

**Ends** `half_seated`.

**Edges** Player taps **Take your seat** twice → idempotent. Player opens the
table from two devices → the second tab becomes a looker, not a second seat.

---

### D8 · Table set and deal

**Actor** System · **Trigger** Both seats filled · **Pre** `half_seated`

1. The table state becomes `set`.
2. A three-tile countdown runs, always on, for every online event.
3. During the countdown, either player can press **Not yet** once (D9).
4. At zero, the game is created server-side with the correct table, round,
   first player, clock, lexicon and challenge rule.
5. Both players route into the game. The table card becomes `live`.
6. Spectators who were looking on stay in the look-on view.

**Ends** `live`.

**Edges** One player closes the tab during the countdown → the countdown pauses
for 10 seconds, then returns to `half_seated` with "Mara's connection dropped.
Waiting…". The game is never created for one player.

---

### D9 · Hold

**Actor** Player · **Trigger** **Not yet** during the countdown or while
waiting · **Pre** table not live

1. The table shows "Mara needs a minute."
2. The hold lasts up to 2 minutes; a visible timer is shown to both players.
3. One hold per player per round.
4. When the hold ends, the table returns to `half_seated` or `set` and the
   countdown restarts.

**Ends** Resume or expire.

**Edges** Both players hold → the longer hold wins; the table shows "Both
players need a minute."

---

### D10 · Nudge

**Actor** Seated player · **Trigger** Alone for 45 seconds · **Pre**
`half_seated`

1. **Nudge Mara** appears as a quiet text action.
2. It sends one in-app notification ("Eli is waiting at Table 3") and, if
   enabled, one push.
3. Rate limit: one nudge per two minutes.
4. The nudge is visible in the run sheet as a count, not a public callout.

**Ends** Opponent seats, or the director escalates.

**Edges** Opponent has notifications off → the nudge still appears in their
Next-up strip when they return.

---

### D11 · Escalate to a director

**Actor** Player or system · **Trigger** Waiting 2 minutes, or the player taps
**Ask a director** · **Pre** table not live

1. The table is flagged in the run sheet: "Table 3 · waiting 2m".
2. The director can **Seat player**, **Substitute**, **Bye**, **Message**, or
   **Forfeit**.
3. The chosen action notifies both players and writes a feed line.
4. If no director is online, the event falls back to the Host; if neither is
   online, the table waits and the player sees "A director will be with you
   shortly."

**Ends** Resolved.

**Edges** Director is also a player in another live game → the escalation goes
to the next crew member, not into a black hole.

---

### D12 · Look on

**Actor** Player or guest · **Trigger** **Look on** on a table card · **Pre**
table exists

1. A third chair slides up; the spectator view opens.
2. The spectator sees the board read-only, the scores, the move count and the
   lookers count.
3. The players see "2 looking on" but not who, unless the event enables named
   spectators.
4. Leaving is one tap; no trace in the result.

**Ends** Spectator leaves or the game ends.

**Edges** A player in the same round tries to look on another table → allowed;
their own table stays pinned in the Next-up strip.

---

### D13 · Late joiner

**Actor** Player or Director · **Trigger** Entry added after round 1 · **Pre**
event live

1. The join sheet states the consequence: "You'll join from round N. Rounds 1–N
   will be byes."
2. The director approves if the event requires it (rated or club-only).
3. The entry is seeded last; byes are recorded for missed rounds.
4. The player appears in the next draw.

**Ends** `active` with byes.

**Edges** Late joiner in a round with an odd field → they take the bye, not an
existing player.

---

### D14 · Bye

**Actor** System or Director · **Trigger** Odd active field · **Pre** pairing or
manual assignment

1. The bye goes to the lowest-ranked player with the fewest prior byes, never
   the leader.
2. The table card shows "Sitting out · +50" and no seat flow.
3. The player can look on any table.
4. The bye counts in standings as a win with a 50-point spread.

**Ends** `recorded` (bye).

**Edges** A player would receive a second bye before others have one → the
system picks the next eligible player. If everyone has one, the director
chooses.

**Copy** "Sitting out this round" not "BYE".

---

### D15 · Forfeit and void

**Actor** Director · **Trigger** **Something else** on a table · **Pre** table
not recorded

1. Options: **Forfeit win**, **Forfeit loss**, **Void**.
2. A reason is required for void and for any forfeit after the round is open.
3. The score slip shows the outcome in words, with the reason on tap.
4. Void removes the game from standings; forfeit counts as a win/loss with the
   event's configured spread.

**Ends** `recorded` or `voided`.

**Edges** A forfeit in a rated event → provisional, auditable, and visible on
the director record.

---

### D16 · Abandoned table

**Actor** System → Director · **Trigger** Grace expires with no game · **Pre**
table `half_seated` or `waiting`

1. The table moves to `abandoned` and appears at the top of the run sheet.
2. The director resolves it with the same choices as D11.
3. The room feed shows "Table 4 resolved by @director" with the outcome.
4. If the director does nothing, the round cannot complete; the baton says
   "1 table needs attention."

**Ends** Resolved.

**Edges** Both players are absent → void the table or double-forfeit per the
event policy; the director chooses and the reason is recorded.

---

### D17 · Swap and re-pair

**Actor** Director · **Trigger** **Edit tables** before or after publish · **Pre**
round not complete

1. Before publish: edit freely.
2. After publish, before any seat: swap two players or re-pair with a
   confirmation; both affected players are notified.
3. After a game is live: no swaps; use result correction.
4. **Re-pair round** clears the draw and returns to the chooser, with a warning
   that any seated players will be unseated.

**Ends** Updated draw.

**Edges** A swap creates a repeat → the same repeat warning as D3, with **Allow
repeat** or **Cancel**.

# E · Play and result

### E1 · Game handoff

**Actor** System · **Trigger** Deal countdown reaches zero · **Pre** table `set`

1. The game is created server-side with: event, round, table, both entries,
   first player, clock, lexicon, challenge rule and rated flag.
2. Both players are routed to `/game/[id]`; the browser back button returns to
   the waiting room, not the noticeboard.
3. The game HUD carries one small event line: "Club Night · Round 2 · Table 3".
   No extra tournament chrome around the board.
4. Lookers stay in the look-on view; they do not enter the game route.

**Ends** Game `live`.

**Edges** Game creation fails → the table returns to `set` with "Couldn't start
the game. Retrying…" and a **Try again** action. Never a dead screen.

---

### E2 · Disconnect and reconnect

**Actor** Player · **Trigger** Network loss or tab close during a game · **Pre**
game `live`

1. The table card shows "Mara disconnected" to the opponent and the run sheet.
2. The game clock follows the game's own disconnect rules.
3. The player returns through the Next-up strip: "Round 2 · playing" →
   **Return to table**.
4. On reconnect, the board resumes at the current position.

**Ends** Game continues or ends by the game's timeout rule.

**Edges** Both players disconnect → the game pauses if the engine supports it;
otherwise the clock decides. The director sees the table flagged.

---

### E3 · Game ends and the score slip is filed

**Actor** System · **Trigger** Game reaches a result · **Pre** game `live`

1. The result is written once, idempotently: scores, winner, spread, first
   player, end reason, timestamp, game id.
2. The table state becomes `recorded`; the card flips into a **score slip**:
   `Table 3 · Eli 412 · Mara 388 · Eli +24 · recorded 7:42 pm`.
3. A slip line enters the room feed.
4. Standings recompute; the player's row moves with a quiet rank tick.
5. The Next-up strip shows "Round 2 recorded · you 412–388 Mara" →
   **See slip**.
6. No modal. No toast storm. The slip is the confirmation.

**Ends** `recorded`; round may become `complete`.

**Edges** Slow write → the slip shows "Finishing…" and retries; the game result
is never lost. Duplicate game-end events → idempotent by game id.

---

### E4 · Players never enter results

Removed by design. Players never enter or edit scores: online games record
automatically via `E3` when the game ends, and in-person board scores or
administrative forfeits/voids are entered only by crew (`Host`, `Director`,
`Scorekeeper`) with an audit trail.

---

### E5 · Result conflict or self-table lock

**Actor** Crew (`Host`, `Director`, `Scorekeeper`) or system · **Trigger**
Two different results arrive for one table (e.g. offline crew sync), or a
crew member attempts a manual result action on their own table · **Pre**
table `recorded` or `disputed`

1. If two manual/offline entries disagree, the slip shows both versions side by
   side with actor and timestamp.
2. Another crew member (not playing at that table) chooses the valid result or
   edits with a one-line reason.
3. **Self-table lock:** a crew member who is a player at the table cannot
   enter an IRL score, amend, void, forfeit, or resolve a conflict on that
   table; the UI explains "Ask another crew member or an official to adjust
   your table."
4. The resolution writes a new slip version and a feed line: "Result resolved
   by @director."

**Ends** `recorded` (resolved).

**Edges** No other crew member online → the table stays `disputed` and
escalates to an official, or waits for another crew member.

---

### E6 · Amend a result

**Actor** Director · **Trigger** **Edit result** on a completed slip · **Pre**
table `recorded`

1. The score sheet opens in edit mode: "Editing a posted result."
2. The previous values are shown, greyed, beside the new inputs.
3. A reason is required: score correction, wrong table, mis-entered first,
   other.
4. Posting writes a new slip version and a feed line visible to players:
   "Result amended by @director · score correction."
5. Standings recompute; the audit keeps both versions.

**Ends** `recorded` (amended).

**Edges** Amending a result that changed the winner → the slip shows "Winner
changed"; the director confirms once more.

---

### E7 · Dispute

**Actor** Player · **Trigger** **Something's wrong** on a slip · **Pre** table
`recorded`

1. A short sheet: what is wrong? (score, first player, wrong opponent, other) +
   optional note.
2. The table becomes `disputed`; the director is notified.
3. The director resolves with E5/E6, or escalates to an official for a rated
   event.
4. The player sees the outcome in the feed and on the slip.

**Ends** Resolved or escalated.

**Edges** Dispute after archive → official correction (H10), not a normal
amendment.

---

### E8 · Undo a posted result

**Actor** Director · **Trigger** **Undo** in the 10-second toast · **Pre** just
posted a result

1. Undo restores the previous table state and removes the slip.
2. The feed records "Result withdrawn by @director" only if the slip was visible
   to players.
3. After 10 seconds, undo is gone; use amendment with a reason.

**Ends** Previous state.

**Edges** The opponent already saw the slip → the withdrawal is visible; no
silent edit.

---

### E9 · Void a game

**Actor** Director or official · **Trigger** **Void** on a table · **Pre** table
exists

1. A reason is required: technical failure, abandoned, conduct, other.
2. The result is removed from standings; the slip shows "Cancelled game" with
   the reason on tap.
3. In a rated event, a void is provisional until the official review.

**Ends** `voided`.

**Edges** Voiding a game that decided a trophy → the ceremony updates; the
trophy is provisional until archive.

---

### E10 · Correction after the final

**Actor** Official · **Trigger** An error found after archive · **Pre** archived

1. Official correction reopens the event for one result, not the whole event.
2. Reason, before/after, re-rate, trophy adjustment, audit.
3. The public report shows a correction note; the director record is updated.

**Ends** Archived again with a correction entry.

**Edges** Correction changes a champion → both players are notified; the
ceremony shows the corrected champion.

---

# F · Between rounds

### F1 · Standings update

**Actor** System · **Trigger** Any result recorded, amended or voided · **Pre**
event live

1. Standings recompute from the canonical results, not from cached totals.
2. The list reorders; the player's row stays pinned.
3. Ties show `2 (tied)` and a tap explains the tiebreak: wins, then spread, then
   seed.
4. A **Provisional** count sits in the state line: "3 results pending", not a
   banner.
5. The player detail shows round-by-round opponent, score, first and running
   spread.

**Ends** Updated standings.

**Edges** A correction changes a rank → the tick shows `↑2` / `↓1` for one
session, then settles.

---

### F2 · Close a round with pending games

**Actor** Director · **Trigger** **Pair next round** with tables still playing ·
**Pre** round `open`

1. The confirmation states: "2 tables still playing. Their results will count
   when posted."
2. The next round is paired from the standings as they are now.
3. When a pending result arrives, it updates the standings but does not
   retroactively change the next round's draw.
4. The state line shows "Round 2 · 2 results pending" until they land.

**Ends** Next round `open`, previous round partial.

**Edges** A pending game is abandoned → resolve it before the following round if
it affects the top places; otherwise let it stand as a void.

---

### F3 · Pair early

**Actor** Director · **Trigger** **Pair round N+1** before all results are in ·
**Pre** round N open

1. The same consequence sheet as F2.
2. The pairing basis is the current standings; the director sees "Based on 9 of
   11 results."
3. Late results can change the standings but not the draw.

**Ends** Next round `open`.

**Edges** A late result would have changed the top pairing → the director sees a
note after the fact: "This result would have changed table 1." No automatic
re-pair.

---

### F4 · Pause and resume

**Actor** Director · **Trigger** **Pause** in the run sheet · **Pre** event live

1. Pause stops new pairings and freezes the event clock; live games continue
   unless the director also pauses tables.
2. The room shows a quiet banner: "Paused by @director · 8:12 pm" with
   **Resume** for crew.
3. Players see "Event paused" in the Next-up strip; their live game is
   unaffected.
4. Resume restores the baton and notifies players.

**Ends** `paused` / `live`.

**Edges** Pause during a round → the round timer stops; games already live
continue. Pause for a fire alarm → a one-tap announcement in the feed.

---

### F5 · Withdraw between rounds

**Actor** Player or Director · **Trigger** **Withdraw** after start · **Pre**
entry active

1. The confirmation explains: completed results stand, future pairings removed.
2. If the current round is already paired but not started, the opponent gets a
   bye or a re-pair prompt.
3. Standings keep the player's record but mark them "withdrawn".

**Ends** `withdrawn`.

**Edges** Withdrawing the leader → the standings keep the record; the trophy
path notes the withdrawal.

---

### F6 · Late entrant between rounds

**Actor** Director · **Trigger** **Add player** between rounds · **Pre** event
live

1. The entry is added with byes for missed rounds, seeded last.
2. The director confirms the division and the bye count.
3. The next draw includes them.

**Ends** `active`.

**Edges** Late entrant in a division with an odd field → they take the bye in
their first round, not an existing player.

---

### F7 · Firsts imbalance

**Actor** System or Director · **Trigger** A manual pairing or a correction
creates an imbalance · **Pre** before publish

1. The draw shows each player's firsts balance: "Ana 3–2".
2. The director can swap firsts on a table before publishing.
3. After the game, firsts are part of the result and are not editable except by
   amendment.

**Ends** Balanced draw or recorded result.

**Edges** A player has a large imbalance across rounds → the player detail flags
it; the next automatic draw corrects it.

---

### F8 · Division move

**Actor** Director · **Trigger** **Move to…** on an entry · **Pre** event live,
before that player's first game in the current division

1. The confirmation explains that the player starts fresh in the new division.
2. Their completed results in the old division stand for that division's
   standings.
3. The move is audited and visible in the feed.

**Ends** Entry moved.

**Edges** After a game in the division → not allowed; create a new entry in the
target division.

---

# G · Finish

### G1 · Finish the event

**Actor** Director · **Trigger** **Finish event** at `final` · **Pre** all rounds
complete, or an explicit early finish

1. If rounds remain, the confirmation states: "Finish with 1 round unplayed?
   Standings will be final as they are."
2. Casual: finish archives immediately; trophies are final.
3. Rated: finish starts the 24-hour correction window; results stay
   **provisional** until it closes; archive is automatic unless a dispute is
   open.
4. The ceremony is available immediately in both cases.

**Ends** `archived` (casual) or `final` with a closing window (rated).

**Edges** A dispute is open → finish is blocked with "Resolve the dispute on
Table 4 first." No silent finalization.

---

### G2 · The ceremony

**Actor** Everyone · **Trigger** Event reaches `final` · **Pre** play complete

1. Champion card: name, record, spread, division, trophy.
2. Personal card for every player: placement, record, spread, best game.
3. For rated events, a quiet line: "Provisional until 8 Dec, 7:00 pm."
4. **Share your result** and **View report** are the only actions.
5. Multiple divisions → a division switcher, champion per division.

**Ends** Player leaves or shares.

**Edges** A tie for first → co-champions shown with the tiebreak explanation, or
a shared trophy if the event allows it.

---

### G3 · Share card

**Actor** Player · **Trigger** **Share your result** · **Pre** ceremony

1. Generates an image: event name, date, placement, record, spread, handle.
2. No real name, no email, no opponent handles without consent.
3. Native share sheet on mobile; download on desktop.
4. The image carries a link back to the public report.

**Ends** Shared or dismissed.

**Edges** Guest → "Create an account to keep this result and share it" with the
card preserved.

---

### G4 · Report

**Actor** Everyone · **Trigger** **View report** · **Pre** event final

1. Final standings, per division.
2. Full game list: round, table, players, scores, first, outcome.
3. Correction and audit summary, with reasons for public-facing changes.
4. Director record link.
5. **Send results** for crew.
6. Printable layout.

**Ends** Export or leave.

**Edges** Provisional results → the report carries the same provisional badge.

---

### G5 · Send results

**Actor** Director · **Trigger** **Send results** in the report · **Pre** event
final

1. Destinations are named, not formats:
   - "NASPA tournament file (TSH)"
   - "TOU file"
   - "Spreadsheet (CSV)"
   - "Copy to club sheet"
2. A preflight shows what will be included and what is missing:
   "12 players · 6 rounds · 1 forfeit · 2 players have no real name."
3. Missing real names are fixable inline; forfeits and voids are flagged, not
   silently included.
4. **Download** or **Send by email** (if configured).
5. The file is generated from the canonical results, never re-keyed.

**Ends** File sent or downloaded.

**Edges** A correction after sending → "Results changed since your last export.
Send again?" with a diff count.

---

### G6 · Reopen

**Actor** Director (before archive) or official (after archive) · **Trigger**
**Reopen** · **Pre** `final` or `archived`

1. A reason is required: dispute, scoring error, technical issue.
2. The event returns to `live` for the affected round; trophies become
   provisional.
3. Re-archiving requires the same finish flow.
4. Rated events require official approval after archive.

**Ends** `live`.

**Edges** Reopening a rated event after rating → the rating is recomputed for the
affected games; the director record notes the correction.

---

### G7 · Archive

**Actor** System or Director · **Trigger** Correction window closes, or casual
finish · **Pre** `final`, no open disputes

1. Results become immutable.
2. Trophies are awarded to profiles and the club shelf.
3. The report freezes; the public record stays.
4. An archive line enters the feed: "Event archived · 12 players · 6 rounds."

**Ends** `archived`.

**Edges** Archive with an open dispute → blocked. Archive with a pending export →
allowed; the export remains available.

---

### G8 · Delete a draft

**Actor** Host · **Trigger** **Delete draft** · **Pre** `draft`

1. Typed confirmation of the event name.
2. No audit entry is required because nothing public happened.
3. Published events cannot be deleted; they are cancelled and archived.

**Ends** Gone.

**Edges** Draft with invited players → notify them that the event was deleted.

---

# H · Trust and operations

### H1 · Director promotion

**Actor** System · **Trigger** Event archived · **Pre** tier < 3

1. The system checks: completed events, 8+ players, upheld disputes, identity.
2. On promotion, the director gets one notification and a progress update:
   "You're now a Community director. Listed events are unlocked."
3. The tier chip updates on the profile, the create sheet and the director
   record.
4. Demotion follows an upheld rated dispute: one tier down, results voided,
   rating reverted.

**Ends** Tier changed.

**Edges** A host runs 10 tiny 4-player events → still not rated; the progress
line says "8+ players" explicitly.

---

### H2 · Public director record

**Actor** Everyone · **Trigger** Taps a director name · **Pre** none

1. Shows: events run, completion rate, average fill, corrections, upheld
   disputes, tier, clubs.
2. Links to past events and their reports.
3. No private data, no email, no sanctions detail beyond "restricted".
4. The record is the trust surface that replaces an approval queue.

**Ends** Follow, view event, or leave.

**Edges** New director with no events → "New host · 0 events" not a blank page.

---

### H3 · Club creation (deferred)

Deferred (nothing like clubs yet). House rules and crew live per host / per
event until clubs ship.

---

### H4 · Steward access

**Actor** Host · **Trigger** **Crew → Add steward** · **Pre** event exists

1. Invite by handle or link with the Steward role.
2. The steward sees the run sheet and the room, with every edit control hidden.
3. They can nudge, message, flag a table and look on.
4. A steward who taps a hidden control gets a one-line explanation: "Stewards
   can see and flag, not change results."

**Ends** Steward active.

**Edges** Steward also plays → allowed; they cannot steward a table they are
playing.

---

### H5 · Audit and transparency

**Actor** System · **Trigger** Any state change · **Pre** none

1. Every event writes an audit row: actor, role, action, target, before, after,
   reason, time.
2. The player-facing feed shows the subset that affects play: pairings, results,
   amendments, pauses, withdrawals.
3. The director audit shows everything, filterable by table or actor.
4. No audit entry is ever deleted; corrections supersede.

**Ends** Trace available.

**Edges** A public summary redacts personal reasons: "Pairing adjusted to avoid
a clubmate", not the private note.

---

### H6 · Safety and reports

**Actor** Player · **Trigger** **Report** on a message or player · **Pre** none

1. Report sheet: harassment, cheating, other, with optional context.
2. The report goes to moderators, not the event director, for conduct.
3. Result integrity reports go to the director first, then officials.
4. The reporter sees "Received" and nothing else; no retaliation surface.

**Ends** Report filed.

**Edges** A director is the subject → the report routes to officials, never back
to the director.

---

### H7 · Table cam (later, optional)

**Actor** Director and players · **Trigger** Event setting · **Pre** both players
consent

1. Off by default. Turning it on requires both players to consent per table.
2. A visible indicator on the table card; no recording, no storage.
3. Refusal is free; the game proceeds without it.
4. Never called "monitoring".

**Ends** Cam on or off.

**Edges** One player refuses → no cam, no penalty. A director cannot force it.

---

### H8 · Support and help

**Actor** Player or Director · **Trigger** **Ask a director** / **Get help** ·
**Pre** none

1. Waiting room: **Ask a director** flags the table.
2. Run sheet: **Get help** opens contextual guidance for the current step, not a
   manual.
3. The help content is one screen per problem: pairing failure, late joiner,
   result conflict, disconnect.
4. If no crew is online, the Host is paged; if no Host, Koala support.

**Ends** Flag resolved or guidance read.

**Edges** Repeat flags → one consolidated alert, not a notification storm.

---

### H9 · Provisional rated results

**Actor** System · **Trigger** Rated event reaches `final` · **Pre** rated

1. Results are marked provisional for 24 hours.
2. The report and ceremony show the window end time.
3. A dispute or official review can void or correct a result before archive.
4. Ratings are applied per completed game, then finalized at archive.

**Ends** Final or corrected.

**Edges** A player's rating changes during the window → the profile shows the
provisional delta.

---

### H10 · Official correction

**Actor** Koala official · **Trigger** Post-archive error or integrity finding ·
**Pre** archived

1. Official opens the event, selects the result, and records the correction and
   reason.
2. Ratings recompute for affected games; trophies are reassigned if needed.
3. The public report shows a correction note with the date.
4. The director record reflects the correction; the director is notified.

**Ends** Corrected archive.

**Edges** Correction affects a completed season → the season table is recomputed
and the change is announced.

---

# I · System and edge

### I1 · Offline queue

**Actor** Player or Director · **Trigger** Network loss during an action · **Pre**
any

1. Actions that can be queued: take your seat, post a result, nudge.
2. The UI shows "Pending · will send when you're back" and keeps the local
   state.
3. On reconnect, queued actions replay in order; the server rejects stale ones.
4. A conflicting result surfaces the conflict flow, never a silent overwrite.

**Ends** Synced or conflict.

**Edges** The same result posted twice → idempotent by table and round.

---

### I2 · Timezone and DST

**Actor** System · **Trigger** Event scheduling or display · **Pre** none

1. Events store an absolute start time and the host's timezone.
2. Cards show the player's local time with a quiet timezone label when it
   differs from the host's.
3. Doors and first round are separate times; both are absolute.
4. A DST transition during an event is shown once in the run sheet.

**Ends** Correct local time.

**Edges** Ambiguous local time at the transition → the UI shows both offsets and
asks the host to choose.

---

### I3 · Accessibility

**Actor** Everyone · **Trigger** Any flow · **Pre** none

1. Every state is text, not only colour or tile position.
2. The countdown is announced politely; **Not yet** is keyboard reachable.
3. Result entry works with Tab and Enter; the numeric keypad is optional.
4. 44px targets, 16px body, no horizontal scroll at 375px.
5. Reduced motion replaces the tile deal with a plain "Starting…".

**Ends** Flow completes with assistive tech.

**Edges** Screen reader on the waiting room → "Table 3. You are seated. Waiting
for Mara. Button: nudge Mara."

---

### I4 · Empty states

**Actor** Everyone · **Trigger** No data · **Pre** none

1. Noticeboard empty → "No tournaments tonight. Start one in 30 seconds."
2. Room with no players → the share card with copy link and QR.
3. Standings before round 1 → "Standings appear after round 1" with the draw.
4. Report with no games → "No games played" and the cancellation reason.
5. Waiting room with no opponent → presence and nudge, never a blank screen.

**Ends** Next action is obvious.

---

### I5 · Capacity and overflow

**Actor** System or Host · **Trigger** Entries exceed capacity · **Pre**
registration

1. Capacity is per event and per division.
2. Full → waitlist; the card says "Full · join waitlist".
3. A host can raise capacity before start; existing entries keep their place.
4. A division over capacity → suggest a new division with a rating split.

**Ends** Waitlisted or accepted.

**Edges** Two players claim the last seat at once → the server serializes; the
loser sees "That seat just went. Join the waitlist?".

---

### I6 · Guest and duplicate identity

**Actor** Player · **Trigger** Guest entry or a second account · **Pre** none

1. Guest entries are claimable for 7 days from the Next-up strip or profile.
2. Claiming merges the guest results into the account.
3. Duplicate accounts in a rated event → flagged for official review, not
   auto-banned.
4. A handle change keeps the history and the director record.

**Ends** Identity resolved.

**Edges** Two people share one account in an IRL event → the director can create
separate guest entries for the event.

---

### I7 · Sandbagging and collusion

**Actor** System or official · **Trigger** Rated event signals · **Pre** rated

1. Signals: unusual score patterns, repeated opponent pairs, result corrections,
   self-table adjustment attempts.
2. Directors and crew may play in events they run, with online games
   auto-scored and a **self-table lock** blocking manual edits on their own
   table.
3. Flags go to officials, not to the director under review.
4. Outcomes: warning, result void, rating revert.

**Ends** Cleared or sanctioned.

**Edges** Repeated flags on a host → official review of past events.

---

### I8 · Data export and deletion

**Actor** Player · **Trigger** Settings → privacy · **Pre** signed in

1. Export includes entries, results, trophies and director record.
2. Account deletion anonymizes results (the games stay for standings integrity)
   and removes personal data.
3. Event reports keep handles for archived events unless the player requests
   anonymization; the request is honored within the retention policy.

**Ends** Exported or anonymized.

**Edges** Deletion during a live event → the entry is withdrawn first; the event
continues.

---

## 8. The screens

### 8.1 Noticeboard

```
Tournaments                              [ Start an event ]
On now · Tonight · This week · Later
[ Online ] [ In person ] [ Rated ]

Your events
  Club Night · Thursday        Round 2 · Table 3       [ Take your seat ]

On now
  ┌──────────────────────────────────────────────────┐
  │ Friday Arena · Canopy                            │
  │ Koala Club · 8:00 pm · 60 min · similar records  │
  │ 14 playing · 2 looking on                        │
  │ [ Look on ]                                      │
  └──────────────────────────────────────────────────┘
```

Rules: one metadata line per card, one action, state as a word, no coloured
banner. Cards are grouped by time, not by status enum.

### 8.2 Create sheet

One scroll. Rows in this order: Name, When, Where, Players, Format, Rules,
Rated, Divisions, Preview. Primary **Create draft**; secondary **Start from last
week**. No stepper, no review step, no slug field.

### 8.3 The room — player

```
Club Night · Thursday
Round 2 of 6 · 6 of 9 tables finished          [ Post a result ]

Your table
  ┌ Table 3 · vs @mara ────────────── Waiting ─┐
  │ [ your tile ]        [ empty seat ]        │
  │ You're seated. Waiting for Mara.           │
  │ [ Nudge Mara ]                             │
  └────────────────────────────────────────────┘

Other tables
  Table 1 · @ana 412–388 @ben        Final
  Table 2 · @cy 301–355 @dee         Final
  Table 4 · @gus vs @hal             Playing · Look on

The room
  Round 2 paired · 7:31 pm
  Table 1 result · 7:42 pm
  @director: "Round 3 in 10 minutes."
```

The player's table is pinned; the rest is a list of table cards. The feed is
below, not a side rail.

### 8.4 The room — director

Same page, with the clipboard:

```
Run sheet
  6:30  Check-in        11 of 16 here       [ Open ]
  7:00  Round 1         Complete            [ View ]
  7:45  Round 2         6 of 9 tables        [ Post result ]
  8:30  Round 3         Not paired           [ Pair ]
  9:30  Finish          —                    [ ]

Tables
  Table 4 · @gus vs @hal · waiting 3m       [ Resolve ]
  Table 7 · @ivy vs @jon · playing          [ Look on ]
  ...
More: Event settings · Crew · Print table cards · Send results · Reopen · Return to draft
```

### 8.5 Waiting room

The most important screen after the result sheet. Two seats, presence, nudge,
hold, lookers. The table card is the control surface. On both seated, the deal
countdown replaces the buttons.

### 8.6 Result sheet

Two scores, first, post. "Something else" opens bye/forfeit/void. Edit mode adds
a reason. No enums in the normal path.

### 8.7 Standings

Rows: rank, player, W–L, spread. Tap for the player card. Ties as `2 (tied)`.
Provisional count in the state line. The player's row pinned.

### 8.8 Ceremony

Champion card, personal card, share, report. Provisional line for rated events.
No confetti; one quiet trophy.

### 8.9 Report

Final standings, game list, audit summary, director record, send results,
printable.

### 8.10 Director record

Events, completion, fill, corrections, disputes, tier, clubs. The trust surface.

### 8.11 Preflight settings

Name, where, when, rules, divisions, rated, visibility, arrival, crew, danger.
Reached from the run sheet, never from the night surface.

---

## 9. Cross-flow rules

### 9.1 Permissions

| Action | Host | Director | Steward | Scorekeeper | Official |
|---|---|---|---|---|---|
| Create/delete event | ✓ | | | | |
| Publish/cancel | ✓ | ✓ | | | |
| Pair/re-pair | ✓ | ✓ | | | |
| Seat/substitute | ✓ | ✓ | | | |
| Post result | ✓ | ✓ | | ✓ | |
| Amend result | ✓ | ✓ | | ✓ | |
| Void result | ✓ | ✓ | | | ✓ |
| Finish/reopen | ✓ | ✓ | | | ✓ |
| Crew | ✓ | invite only | | | |
| Rated correction | | | | | ✓ |
| Trophy | ✓ (club) | | | | ✓ (official) |

### 9.2 Notifications

| Event | In-app | Push/email | Who |
|---|---|---|---|
| Registration opens | ✓ | opt-in | Followers |
| Event starts in 1h | ✓ | opt-in | Entries |
| Round paired | ✓ | opt-in | Active players |
| Table set | ✓ | opt-in | The two players |
| Nudge | ✓ | opt-in | The opponent |
| Result recorded | ✓ | no | The two players |
| Amendment | ✓ | opt-in | The two players |
| Event paused | ✓ | ✓ | Everyone |
| Promotion | ✓ | ✓ | The director |

One notification per event per state. No digest for a single event; a daily
digest for followed clubs.

### 9.3 Locks

- Name/time: until start.
- Where/format/rules: until the first pairing.
- Rated: until start, re-check eligibility.
- Divisions: until the first game in that division.
- Visibility: until start.
- Capacity: until start; can rise, not below entries.

A locked row says what and why. A play-affecting change after pairing requires
cancel and recreate.

### 9.4 Audit

Every state change writes `actor, role, action, target, before, after, reason,
time`. The feed is the player-facing projection. The audit is the director/
official projection. Nothing is deleted.

### 9.5 Copy

Second person, present tense, verbs first. Numbers with context. Relative time
except in the header. One sentence of explanation, then the action. No engine
words on the player surface.

### 9.6 Motion and sound

Tile drop 120ms; deal 900ms; score slip 180ms; no bounce. Sound: one soft click
on seat, one deal sound, one slip sound; all mutable; reduced motion respected.
No sound in the ceremony by default.

### 9.7 Accessibility

Text for every state; 44px targets; 16px body; keyboard result entry; polite
countdown announcement; no horizontal scroll; contrast in both themes; focus
order follows the visual order.

### 9.8 Offline

Seat, result and nudge queue locally. The UI says "Pending". Replay is
idempotent. Conflicts surface; never overwrite.

### 9.9 Privacy

Handles by default. Real names only for exports the director explicitly sends.
Spectators see handles, not emails. Guest entries claimable for 7 days. Account
deletion anonymizes results.

### 9.10 Safety

Conduct reports go to moderators. Integrity reports go to officials. A director
under review never receives the report. Sanctions are recorded, appealable, and
never silent.

---

## 10. Metrics

### Player

- **Time from draw to seat**: target < 30s.
- **Time from second seat to game**: target < 5s (the deal).
- **Taps from "round paired" to "in game"**: 1.
- **Waiting abandonment**: < 2% of seated players leave before the deal.
- **Nudge effectiveness**: > 60% of nudges produce a seat within 2 minutes.
- **Result comprehension**: > 95% of players can state their result and next
  action in a 5-second test.

### Director

- **Time to create a weekly event**: < 60s.
- **Time to publish**: < 90s from opening the sheet.
- **Time to pair a round**: < 15s including the preview decision.
- **Taps to post a result**: 4.
- **Mobile task success at 375px**: 100% for create, pair, post, finish.
- **Night-of settings opens**: target 0.
- **Support questions per event**: < 0.2.

### Product

- **Event completion rate**: > 90%.
- **Host return rate (4 weeks)**: the primary growth metric.
- **Player return rate after first event**: > 40%.
- **Dispute rate**: < 1% of tables.
- **Correction rate**: < 2% of results.
- **SUS**: > 80.

---

## 11. Build sequence

### Slice A — the room

Noticeboard, room, Next-up strip, waiting room, table cards, score slip,
standings, ceremony. Arena/Canopy runs on it; `/canopy` redirects. This proves
the loop with zero director complexity.

### Slice B — the sheet

Create sheet, house rules, publish gate, run sheet, pairing chooser, result
sheet, director mode. This is the first slice a club can run a night on.

### Slice C — the depth

Divisions and flights, crew roles, director record, reports and send results,
recurring events, door list.

### Slice D — the edges

Advanced pairing controls, corrections and reopen, table cam (optional),
accessibility sweep, offline queue, public API, clubs (when ready).

---

## 12. Locked decisions

1. **Player-entered results** — **never**. Results record automatically from
   the game engine (`E3`). Crew only for IRL boards or forfeits/voids/edits.
2. **Rated finish window** — **fixed 24 hours** for v1 (`G1`, `G7`).
3. **Co-champions** — **break by tiebreak** (`wins / spread / seed`) and show
   the tiebreak line on both standings and ceremony.
4. **Guest entries** — **7-day claim window** (casual events only; rated
   events require an account).
5. **Clubs** — **deferred** (nothing like clubs yet). Anyone signed in can
   create tournaments; house rules are host-level defaults.
6. **Rated toggle** — **kept on the create sheet** (on by default, open to
   anyone signed in without a tier lock).
7. **Trophy visibility before archive** — **shown with a provisional mark**
   until the 24h correction window closes (`G2`).
8. **Director playing** — **allowed in both rated and casual**, backed by
   automatic engine scoring and a **self-table lock** on manual adjustments.
9. **Division naming** — **"Division 1 · Open"**, not "General".

---

## Appendix · Originality guardrails

The full audit is in `koala-tournament-originality-audit.md`. The short version:

- The unit is the **table**, not the pairing row.
- The handshake is **take your seat → table set → deal**, not **ready**.
- Spectating is **look on**, a chair at the table, not a watch link.
- The result is a **score slip**, not a row update.
- The director surface is a **run sheet**, not a toolbox.
- Creation is a **sheet**, not a wizard.
- The event page is a **room**, not tabs.
- Ties are **2 (tied)**, not `2=`.
- Exports are **send results**, not a format dropdown.
- No `Amendment` toggle, no `Monitoring`, no irreversible IRL mode.

If a future screen adds one of those, it needs a written exception here first.

