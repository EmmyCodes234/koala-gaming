# Koala Tournaments: The Clubroom Competition Blueprint

**Status:** Product direction, approved for build planning  
**Version:** 1.0 · **Date:** 5 December 2026

## Assumptions

- First audience: the existing clubroom — Nigeria, UK, Europe (UTC+0/+1), English, mobile-first.
- Team: roughly two engineers and one designer. MVP ships in 6–8 weeks.
- Next.js remains the only writer of game state. Convex remains the system of record and realtime feed.
- There is no async multiplayer engine and no club entity today. A lightweight club ships in the MVP; async waits.
- Cash prizes, entry fees, paid entries, and wallets are out of scope for MVP and v1.
- Organizers are volunteers. Trust must scale through permissions and audit, not manual approvals.

---

## 1. Product Thesis

Chess.com and Lichess built for chess at scale. Their assumptions do not transfer:

- Chess has draws, colors, and engine-verifiable legality. Scrabble has **spread**, **dictionary adjudication**, and a real first-player edge.
- Chess tournaments can be large and anonymous. Koala should feel like a club night: familiar handles, club crests, a host in chat.
- Chess platforms can afford 15 formats. Koala cannot. Format sprawl before liquidity is how small platforms die.

Koala should build **the competition layer for Scrabble clubs**: a small set of recurring rituals that fill, run themselves, and produce a trustworthy record of who won and why.

Three pillars:

1. **Liquidity through ritual.** One well-attended nightly Arena beats five empty formats.
2. **Trust through transparency.** Every tiebreak is inspectable; every organizer action is audited; every result-changing rule is shown before the first tile.
3. **Identity through clubs and trophies.** Players return for their club, their streak, and the shield on their profile.

**The promise:** *Koala tournaments turn a clubroom chat into a real competition: a 60-minute Arena you can join from your phone, a Swiss that runs itself, and standings that show exactly why you placed where you did.*

What makes it different in practice:

- **Spread is visible everywhere** — not buried in a tiebreak PDF.
- **Adjudication is part of the format** — dictionary and challenge rule appear on every pairing card.
- **Organizers get real tools** — Chess.com's community controls are thin; Lichess hides community events. Koala gives organizers a console with audit logs and makes their events discoverable.
- **No cash** — status, trophies, club pride, and a clean record are the reward.

---

## 2. Format Portfolio

| Phase | Format | Job | Visibility |
|---|---|---|---|
| **MVP** | **Clubroom Arena** | Liquidity engine: short, recurring, join-from-phone | Official nightly + community |
| **MVP** | **Private Arena** | Club night without waiting for Swiss tooling | Link or club only |
| **v1** | **Club Swiss** | Credibility: fixed rounds, real standings | Public |
| **v1** | **Club Battle** | Club identity: 4v4, top 3 count | Public |
| **v2** | **Koala League** | Seasonal retention: weekly fixtures | Public |
| **v3** | **The Knockout** | Occasional spectacle: 8/16 single elim | Official |
| **v3** | **Wordathon** | Async group event; needs an async engine | Public |

Do not launch Swiss, Battle, League, and Knockout together. Arena fills the calendar; Swiss is added when organizers ask; Battle when clubs exist; League when eight clubs can commit.

**Naming:** the existing bot-vs-bot show becomes **Bot Arena** in the UI. The human format is **Clubroom Arena**. Bot mode stays `arena`; tournament games use `mode: "tournament"`.

### 2.1 Clubroom Arena

Fixed-duration, continuously paired. Players join, play as many games as they can, standings update after every result.

**Default official event:** nightly at **19:00 UTC** (19:00 London, 20:00 Lagos/CET), 60 minutes, 5+0, CSW24, five-point challenge, rated. Add a 23:00 UTC slot only after the first averages 12+ players for two weeks.

| Rule | Decision |
|---|---|
| **Entry limits** | 2–64. Official runs with 2+; with 1 it becomes no-standings practice. Community minimum 4 or auto-cancel. |
| **Rated** | Official rated. Community unrated by default; rated only for certified organizers after two clean events. |
| **Challenge** | **Five-point.** A wrong challenge gives the opponent +5 and the challenger still plays. Fast, mild. |
| **Dictionary** | CSW24 official; NWL23 for North American clubs. Locked at creation. |
| **Clock** | 5 min/side, 0 increment, no overtime. Presets: Blitz 5+0, Rapid 8+0, Club 10+0. |
| **Scoring** | Win 2, draw 1, loss 0. **Rush:** after two straight wins, each further win is worth 3 (2+1). Bonus capped at +1/game; loss/draw resets. |
| **Pairing** | Score-first, then rating proximity, then fewest games, then longest wait. No rematches while an unplayed opponent is free. Avoid same-club in the first two rounds when possible. |
| **Tiebreak** | 1 points, 2 spread, 3 head-to-head if all tied players met, 4 wins, 5 high game, 6 high word, 7 record as second, 8 deterministic lot. |
| **Byes** | None. Odd player waits and gets priority after 3 minutes. |
| **Late join** | Opens 60 min before; closes with **20 minutes left**. After that, spectator only. |
| **Withdrawal** | Finish the current game or record a loss at current scores; no future pairings; completed results stand. |
| **No-show** | 3-minute claim window; 0 points and a flag; two flags = auto-withdraw. |
| **Disconnect** | Clock runs. Reconnect before flag; no auto-forfeit for disconnect alone. |
| **Time expiry** | Loss on time; scores stand. No adjudication, no overtime. |
| **Event expiry** | No new pairings at T-0. A game started before T-0 counts if done by **T+10**; otherwise void. Standings final at T+10. |

**Pairing detail.** Every 20 seconds, pair the two free players closest in score, then rating, then wait time. Record first player as the entry with fewer starts; tie broken by a reproducible hash of tournament, round, and pairing index. Score-first is easier to explain than Lichess's continuous rank pairing.

**Pause.** Up to 15 minutes, technical only. Stops new pairings and freezes the event clock; in-progress games continue; streak survives; auto-resumes. Audited.

**End.** No adjudication. Unfinished games are void after the 10-minute grace window. Harsh but transparent, and it prevents an organizer from inventing a result.

### 2.2 Club Swiss

**Default:** Sunday **16:00 UTC**, 5 rounds for 9–16 players, 8+0, CSW24, double challenge, rated.

| Rule | Decision |
|---|---|
| **Entry limits** | 4–64. Official minimum 4, recommended 6; community minimum 4; recommended cap 32. |
| **Rated** | Official rated. Club rated only if certified and all players eligible. Community open unrated by default. |
| **Challenge** | **Double.** A wrong challenge loses the turn; standard tournament convention. |
| **Dictionary** | CSW24 or NWL23, locked. |
| **Clock** | 8 min/side, 0 increment. Round window 25 min, 5-min break. Presets 5/8/10. |
| **Scoring** | Win 1, draw 0.5, loss 0. No momentum. |
| **Rounds** | 4 for 4–8 entries, 5 for 9–16, 6 for 17–32, 7 for 33–64. Min 3, max 7. |
| **Pairing** | Score groups, top half vs bottom half. No repeats. Avoid same club if it does not break the group. Balance first/second. Float the lowest when odd. |
| **Tiebreak** | 1 game points, 2 spread, 3 head-to-head if all met, 4 Buchholz (drop lowest only at 7+ rounds), 5 wins, 6 high game, 7 high word, 8 record as second, 9 lot. |
| **Byes** | Full point to the lowest-score player without a bye; if all have one, lowest rating. Spread 0, marked **B**, counts as a win but excluded from performance/high game. |
| **Late entry** | Until **round 2 pairings publish**, capped at 25% of the field (min 1). Half-point bye for round 1, spread 0, marked **L**. |
| **Withdrawal** | Before round 1: remove. After: results stand, no future pairings, marked withdrawn. No retroactive annulment except TD with audit. |
| **No-show** | 5-min grace; opponent claims win. Two no-shows = auto-withdraw. Both absent = double forfeit, 0 each. |
| **Disconnect** | Clock runs; loss on time. |
| **Time expiry** | Loss on time; scores stand. |
| **Round expiry** | Wait up to 10 min; then void the game and proceed. One organizer delay allowed, audited. |

Pairings generate automatically into an organizer **preview** two minutes before publication. The organizer may swap two players, assign a bye, or mark a no-show before publishing, with a reason. After publication, changes are allowed only before the round's first game starts. The engine is deterministic: same inputs, same pairings.

**Why not full Dutch/bbpPairings?** A 12-person club does not need FIDE floating complexity. Score-group top/bottom is understandable and upgradeable.

### 2.3 Club Battle

A team Arena. Two clubs field four starters; everyone plays; **top three individual scores count**. The worst score drops, so a beginner contributes without costing the club.

**Default:** Friday/Saturday 19:00 UTC, 60 minutes, 5+0, CSW24, five-point challenge. Individual games rated if the event is rated; team result never rated.

| Rule | Decision |
|---|---|
| **Team size** | 4 starters + 2 alternates per club. Exactly 4 play; top 3 count. |
| **Entry limits** | 2–8 clubs (8–32 players). Recommended 2–4 clubs early. |
| **Challenge / dictionary** | Five-point; CSW24 or NWL23, locked. |
| **Clock** | 5+0, 60-minute Arena. |
| **Scoring** | Individual Arena points. Team = sum of top 3. Missing board = 0 team points, 0 spread; opponent gets a forfeit win (2 points, 0 spread). |
| **Team tiebreak** | 1 team points, 2 sum of top-3 spreads, 3 head-to-head team game points, 4 total wins, 5 lot. |
| **Pairing** | Arena pairing with a hard rule: **never pair teammates**. If no cross-club pair exists, the player waits. |
| **Lineup** | Captain submits 4 + 2 alternates 30 min before. Alternates replace only before the first game. No subs after start. |
| **Eligibility** | 7-day club membership and 5 rated games. No ringers; one flagged guest per club per season at organizer discretion. |
| **Late join** | None. Short a player? Use an alternate before round 1; after that, forfeit the board. |
| **Withdrawal / no-show / disconnect / expiry** | As Arena. Fewer than 3 active players = forfeit remaining boards. |

### 2.4 Koala League (v2)

**The retention layer. Deliberately later:** it needs clubs, captains, scheduling, and operational discipline.

- **Structure:** 8 clubs per division — Premier, Challenger, Club. 7-week single round-robin + 1 finals week. Top 2 promote, bottom 2 relegate.
- **Match:** 4 boards. Lineup of 6 (4 + 2 alternates) submitted 24h before. Each player max one board per fixture. 10+0, double challenge, dictionary locked per division.
- **Scoring:** match win 3, draw 1, loss 0. Individual game win 1, draw 0.5. Tiebreak: game points, spread, head-to-head, lot.
- **Scheduling:** fixture window Monday 00:00 UTC to Sunday 23:59 UTC. Default match night **Sunday 18:00 UTC**. Captains agree in fixture chat; no agreement by Saturday 12:00 UTC means the default. No-show = 4–0 forfeit.
- **Rated:** individual games rated; team result unrated. Roster lock; captain approval.

### 2.5 Later formats

**The Knockout (v3):** 8/16 players, single elimination, one game per round, no late entry, seeded by rating or a preceding Arena, 10+0, double challenge, rated if official. A drawn game gets a 5-minute replay; if that draws, the higher seed advances.

**Wordathon (v3):** monthly async group event, 6 per group, 5 games over 7 days, one at a time, unrated, 24h/move. Requires an async engine and notification-heavy UX. Do not build before live is healthy.

---

## 3. Official vs Community Model

Three trust tiers, not two. The middle tier — **certified community competition** — is Koala's advantage.

| Tier | Badge | Who runs it | Rated? | Discovery | Prizes |
|---|---|---|---|---|---|
| **Koala Official** | Gold shield + "Official" | Staff/appointed officials | Yes | Top of calendar, featured | Trophies, Shield, titles; no cash |
| **Club Event** | Club crest + "Club" | Club organizer/admin | Unrated by default; rated if certified | Club page + public if chosen | Club trophy, badges |
| **Community Open** | Sky check + "Community" | Certified organizer | Unrated by default; rated after review | Community calendar, search, link | Badges only |

**Koala runs:** nightly Arena 19:00 UTC (never cancelled for low turnout; runs with 2+); Sunday Swiss 16:00 UTC once v1 ships (cancelled under 4 at check-in close); monthly **Koala Shield** first Saturday; seasonal League once clubs exist; special invitationals and streamer nights (no fees, no cash).

**Clubs run:** weekly Arena/Swiss, club-vs-club Battles, internal ladders, beginner rooms, themed dictionary nights, club championships. Visibility: public, club-only, or link-only. Club-only never appears publicly; link-only is joinable by URL and labeled "Private link."

**Certified organizers run:** public Community Open Arena/Swiss up to 32, unrated by default. After two completed events with no upheld disputes, they can request rated status for a specific event; a Koala official reviews eligibility and fair-play history.

### Creator tiers

| Tier | Requirements | Can create |
|---|---|---|
| **Player** | Account in good standing | Join only |
| **Member** | 5 rated games, 7-day account | Private link Arena for friends, max 8 |
| **Certified Organizer** | 30 rated games, 30-day account, clean 90 days, organizer quiz, one co-hosted event | Public unrated Arena/Swiss up to 32; request rated |
| **Club Organizer** | Appointed by club admin | Club Arena/Swiss/Battle; rated if club certified |
| **Club Admin** | Club creator/appointed | Club organizer powers + membership/settings |
| **Koala Official** | Staff appointment | Official events, rated approval, trophies, proctoring, sanctions |

The quiz covers seeding, no-shows, disputes, and result integrity.

### Discovery and trust

Order: **Official** → **Your clubs** → **Starting soon** → **Community** → **Link-only (unlisted)**.

Every card shows format, local start, countdown, entries/max, rated, dictionary, division, host badge. Every organizer has a public **organizer record**: events hosted, completion rate, on-time start rate, average attendance, upheld disputes in 90 days. This is the best trust signal Koala can offer; neither competitor surfaces it.

Rules: official badge cannot be self-assigned; rated community events need a named certified organizer and a Koala co-sign for the first edition; three upheld conduct disputes in 90 days removes public listing pending review; link-only still requires certification.

---

## 4. Roles and Permissions

Roles are scoped. A moderator is not automatically a TD. A club organizer cannot adjudicate cheating. This prevents the common abuse where a popular organizer controls results and discipline.

| Role | Scope | Purpose |
|---|---|---|
| **Player** | Global | Join, play, chat, report |
| **Club member** | Club | Belong, represent, see club events |
| **Club organizer** | Club | Run club events |
| **Club admin** | Club | Own club, appoint organizers, membership |
| **Tournament director** | One event | Operate that event |
| **Koala official** | Global | Official events, rated approval, trophies, sanctions |
| **Moderator** | Global | Conduct, chat, fair-play investigation |

| Action | Player | Member | Cert. org | Club org | Club admin | TD | Official | Moderator |
|---|---|---|---|---|---|---|---|---|
| Join / withdraw / chat / report | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Create private Arena | | ✓ | ✓ | ✓ | ✓ | | ✓ | |
| Create public community event | | | ✓ | | | | ✓ | |
| Create club event | | | ✓ | ✓ | ✓ | | ✓ | |
| Create official event | | | | | | | ✓ | |
| Invite / share link | | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | |
| Seed / pair / publish | | | ✓ | ✓ | ✓ | ✓ | ✓ | |
| Manual swap / bye | | | ✓ | ✓ | ✓ | ✓ | ✓ | |
| Start / pause / resume | | | ✓ | ✓ | ✓ | ✓ | ✓ | |
| Remove between rounds / forfeit no-show | | | ✓ | ✓ | ✓ | ✓ | ✓ | |
| Adjust unrated result | | | | | | ✓ | ✓ | |
| Adjust rated result | | | | | | | ✓ | |
| Disqualify for conduct | | | ✓ | ✓ | ✓ | ✓ | ✓ | |
| Void event / award Koala trophy / approve rated | | | | | | | ✓ | |
| Award club trophy | | | | | ✓ | | ✓ | |
| Timeout / suspend / ban | | | | | | | ✓ | ✓ |
| Fair-play investigation | | | | | | | ✓ | ✓ |
| View audit log | | | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (read) |

Certified Organizer is a global tier, not an event role: on events they create they are the default TD, so the column shows only the extra public-event power.

**Hard rules:** no result edits after finalization; a TD cannot award a Koala trophy, approve rated status, or investigate cheating; a moderator cannot change a result; a club admin cannot remove another admin without support; all powers are per-event or per-club; there is no global super-organizer. If a person holds two roles, the audit records which hat they wore.

Club roles are assigned on the club page; the creator is first admin. TD is assigned at creation (creator default) or by an official; multiple TDs are allowed and attributed individually. Global roles live in `userRoles`, never inferred from reputation or payment.

---

## 5. Creation and Management

### Create wizard

Five steps, under 90 seconds on a phone, with defaults pre-selected:

1. **What?** Arena, Swiss, or Battle. One-line description + estimated time. Swiss/Battle disabled with "Coming soon" until v1.
2. **Who?** Open, my club, or invite link. Division: Open / U1600 / U1200 / Beginner. Optional min rated games and account age.
3. **When?** Date, start in organizer timezone, duration or rounds. "Repeat weekly" for certified organizers.
4. **Rules.** Dictionary, clock preset, challenge rule. Rated toggle disabled with a plain-English reason if ineligible.
5. **Review.** Name, description, max players, visibility, check-in/waitlist. Publish or save draft.

Advanced (collapsed): late join, no-show grace, chat, spectators, manual pairings, same-club avoidance, auto-cancel minimum, correction window.

### Settings and locks

| Setting | Default | After publish | After start |
|---|---|---|---|
| Name / description | Required | Yes | No |
| Format | Arena | No (recreate) | No |
| Date / time | Required | Yes, until 1h before | No |
| Duration / rounds | 60 min / auto | Yes, until start | No |
| Visibility / club | Public / none | Yes, until start | No |
| Dictionary / clock / challenge | CSW24 / 5+0 / five | No | No |
| Rated | Off unless eligible | Until start, with approval | No |
| Max entries | 32 | Yes, not below entries | No |
| Division / rating limits | Open | Until start | No |
| Late join / check-in / waitlist | On / off / on | Until start (check-in 1h before) | No |
| Pairing method / manual pairings | Auto / off | Until first pairing | No |
| Chat / spectators | On | Yes | Off only |
| No-show grace | 3 min Arena, 5 min Swiss | Until start | No |
| Correction window | 24h | No | No |
| Auto-cancel minimum | 4 | Until start | No |

**Lock rule:** changing a play-affecting rule after the first pairing requires cancel + recreate. The UI shows a lock and "Locked at start." Stricter than Lichess, and it prevents "the organizer changed the clock because they were losing."

### Lifecycle

```
draft -> published -> check_in -> live -> completed -> finalized
  |          |            |        |  ^
  |          |            |        v  |
  |          |            |      paused
  |          +------------+------> cancelled (before start)
  |                               voided (after start, official only)
```

- **draft:** creator only, freely editable.
- **published:** listed by visibility; entries open.
- **check_in:** Swiss only, 30-minute window; no-shows lose seats to the waitlist.
- **live:** pairings/games created; standings update.
- **paused:** no new pairings; event clock frozen; live games continue.
- **completed:** all play done; results provisional.
- **finalized:** correction window closed; trophies and TP applied; immutable. Ratings were applied per completed game.
- **cancelled / voided:** before start / after start for technical or integrity failure.

### Organizer console

Desktop two-pane; mobile tabs **Players / Pairings / Standings / Ops**.

- **Players:** seed, rating, club, check-in, games, no-shows. Invite, add late entry, remove between rounds, mark no-show, forfeit, message.
- **Pairings:** round selector, table, first/second, game status, clock, result. Generate preview, swap, assign bye, publish/unpublish, open game, claim no-show.
- **Standings:** points, spread, tiebreak values, movement, "why this rank," export, freeze display for streams, snapshot.
- **Ops:** status, timeline, announcements, disputes, audit, danger zone (pause/cancel/void). Destructive actions require a reason.

### Manual overrides

Overrides exist for real club problems: power cuts, clubmates paired, misreported results. Rule: **override with a reason, never silently.**

Allowed: swap before a round, assign bye, add late entrant, remove between rounds, forfeit no-show, adjust an unrated result before finalization, pause/resume, cancel before start. Disqualification removes future pairings; completed results stand unless central moderation voids them.

Not allowed without a new audit and support review: changing a finalized score, deleting audit events, editing another organizer's entry. Rated result corrections need a Koala official.

### Audit log

Append-only: `id, tournamentId, actorUserId, actorRole, action, targetType, targetId, before, after, reason, createdAt`. Visible to organizers and officials; a redacted summary appears publicly ("Pairing changed: avoid clubmate"). Entries are never deleted, only superseded.

### Disputes

1. **File** from the game/event: result, conduct, dictionary/challenge, disconnect, collusion. Evidence auto-attached.
2. **Triage:** TD handles conduct/results; cheating/collusion goes central. Organizers never see fair-play signals.
3. **Resolve:** uphold, deny, adjust, or escalate, with a written reason.
4. **Appeal:** one appeal to an official for rated/official events, 48 hours.
5. **Close:** both players notified; anonymized summary added to the event.

SLA: acknowledge 24h, resolve 72h for live events. A dispute does not block the next round unless it affects a pairing.

### Cancellation and refunds

No entry fee, so no refund. Before start: cancel with reason, release entries, notify, no trophies/TP. After start before 50% of rounds: only an official can void for technical failure; completed games and their ratings stand unless central moderation reverses fraud; trophies withheld. After 50%: finish, or results stand provisional with no trophy. Official nightly Arena is never cancelled for low turnout; with one player it becomes practice and awards no TP.

---

## 6. Signup and Player Experience

### Discovery

Tournaments is a first-class tab, not a Watch subpage:

1. **Tonight** — large official Arena card with countdown and "Save my seat."
2. **Starting soon** — next 2 hours, including community.
3. **Your clubs.**
4. **This week** — calendar list by local day.
5. **Community** — certified organizers, organizer record visible.
6. **Past results** — recent events + trophy case link.

Filters: format, rated, dictionary, time control, division, club, duration. Sort: start time, filling fast, recommended.

> **Empty:** "No tournaments yet this week. The Clubroom Arena runs every night. Save your seat and we'll remind you."

### Eligibility

| Event | Requirements |
|---|---|
| Official Arena | Signed in, email verified, 1 rated game (or unrated division) |
| Official Swiss | Signed in, email verified, 5 rated games for rated section |
| Rated community | 10 rated games in 90 days, 7-day account, no active sanction |
| Club event | Club membership + club requirements |
| Prize/championship (later) | 30 rated games, 30-day account, ID verification, proctoring consent |

Checked at join and start. Rating is locked to the division at join; a later hot streak does not move you up mid-event.

### Join, check-in, waitlist

- **Arena:** one tap, no check-in, opens 60 min before. "You're in. We'll remind you 10 minutes before start."
- **Swiss (v1):** join, then check in from 30 min before until 5 min before. "Check in to keep your seat. Doors close 5 minutes before start." Unchecked seats go to the waitlist.
- **Waitlist (v1):** join order. A released seat gets a **5-minute claim window** with push/email; miss it and the next player is offered. "You're #3."
- **Late join:** Arena until 20 min left; Swiss until round 2 pairings; Battle/League never.
- **Withdraw:** one tap; confirmation if a game is live. Before start the seat releases immediately; after start the player is marked withdrawn and gets no future pairings.

### Reminders and notifications

24h ("Tomorrow: Clubroom Arena"), 1h, 10m, pairing ready, game ready, result, round start, event complete, trophy, dispute update. In-app first, email opt-in, push later. Max one reminder per event per channel.

### In-tournament mobile flow

Persistent header: event, time left, your rank/points/spread. Bottom tabs: **My games / Pairings / Standings / Chat / Info**. A live game deep-links to the board with a "Back to tournament" pill; leaving the board does not pause the clock.

### Spectator, chat, time zones, accessibility

- **Spectator:** "Watch leader," top-4 board grid, live racks hidden until the game ends (existing watch rule), crowd chat separate from player chat, organizer can disable.
- **Chat:** tournament lobby (all entrants, moderated), announcements (organizer-only, pinned), game chat (existing), club chat (separate). No DMs during rated games.
- **Time zones:** store UTC; display device-local with "8:00 PM your time"; creation shows organizer timezone; DST via browser; ICS with 15-min alarm; UTC toggle for organizers.
- **Accessibility:** 44px targets, 16px body, focus rings, keyboard console, color never sole signal, clock announcements at 5m/1m/30s, reduced motion, standings tables become cards, screen-reader labels for spread/rank/result.

### Copy examples

> **Join:** "You're in. First game starts at 8:00 PM your time."  
> **Waitlist:** "You're #3 on the waitlist. If a seat opens, you'll have 5 minutes to claim it."  
> **Check-in:** "Check in to keep your seat. Doors close 5 minutes before start."  
> **Pairing:** "Round 2: you're playing @ada as second player. Table 3."  
> **No-show:** "Your opponent hasn't arrived. You can claim the win in 4:32."  
> **Cancelled:** "Not enough players tonight. This Arena is cancelled and your seat is released. The next one starts tomorrow evening."  
> **Error:** "That seat was just taken. Join the waitlist and we'll save your place."  
> **Rated warning:** "This event is rated. Your CSW Rapid rating can change."  
> **Organizer preview:** "Pairings are ready. Review them, then publish."

---

## 7. Scoring and Standings

**Principle: wins decide the tournament; spread decides the tie; rating is a separate currency.** Koala never awards rating for placement and never uses tournament points to seed a rated game.

| Currency | Earned from | Used for | Affects matchmaking? |
|---|---|---|---|
| **Rating (Elo)** | Completed rated games | Skill estimate, division eligibility, ranks | Yes |
| **Tournament Points (TP)** | Participation, wins, placement, trophies | Season leaderboard, badges, invitations | No |
| **Club Points (CP)** | Battle and League results | Club ranking, club trophies | No |

Ratings apply per completed game through the existing `finalizeRatings` path. Forfeits without a game, byes, and void games do not change rating. Placement never changes rating.

| Format | Primary | TB1 | TB2 | TB3 | TB4 | TB5 | TB6 |
|---|---|---|---|---|---|---|---|
| **Arena** | Points (2/1/0 + Rush) | Spread | H2H* | Wins | High game | High word | Record as second |
| **Swiss** | Game points (1/0.5/0) | Spread | H2H* | Buchholz | Wins | High game | High word |
| **Battle** | Team top-3 points | Top-3 spread | Team H2H | Total wins | Lot | — | — |
| **League** | Match points (3/1/0) | Game points | Spread | H2H | Lot | — | — |

\* H2H only if **all** tied players played each other. In a 12-person Arena that is often false, so it is skipped rather than applied arbitrarily.

**Why spread is second, not first.** Spread measures dominance, but making it primary rewards running up scores against weak opponents and makes a 1-point win feel worse than a 200-point win. Wins first, spread second is the club-standard compromise. Koala shows a large signed spread on every row.

**"Why this rank?"** Every row has a link:

> **You are 3rd.** Points: 9 (level with 2nd and 4th). Spread: +184. Ada +210, Kwame +160. Ada 2nd, you 3rd, Kwame 4th. H2H skipped because you did not all play each other.

Cheap to build, and it removes most standings disputes.

| Event | Points | Spread | Counts as win? | Notes |
|---|---|---|---|---|
| Forfeit win | 2 Arena / 1 Swiss | 0 | Yes | **F**; no high-game record |
| Forfeit loss | 0 | 0 | No | **F**; two = withdrawal |
| Full bye | — / 1 | 0 | Yes | **B**; excluded from performance |
| Half late bye | — / 0.5 | 0 | No | **L**; excluded from high game |
| Timeout | Normal loss | Actual scores | No | Clock authoritative |
| Void | 0 | 0 | No | **V**; excluded |
| Draw | 1 / 0.5 | 0 | No | Only bag-empty + level scores |

Fixed zero forfeit spread is deliberate: any positive number creates forfeit farming.

**Draws and concessions:** no draw offers; a draw only when the bag is empty and scores are level. No resign button in rated tournaments; play out, flag, or withdraw (a mid-game withdrawal records a loss at current scores). No adjudication of unfinished games. Timeout records actual scores.

**Performance rating (display only):** `avg opponent rating + 400 × (wins − losses) / games`, clamped 800–2800, draws half, byes/forfeits excluded. Labeled "unofficial."

**Anti-manipulation:** no agreed draws; games under 5 minutes or 12 moves flagged; repeated same-opponent extreme spreads flagged; soft play (high passes, low scoring) flagged; division locked at registration; one account per person; rated corrections need an official; organizer favoritism caught by audit. Flags go to central moderation, not the organizer.

---

## 8. Prizes, Trophies, Progression, Growth

**No cash. No entry fees. No wallet.** Cash brings payments, KYC, tax, legal, and cheating incentives a club platform should not take on. If Koala ever adds prizes, it is through a licensed partner with published rules, ID verification, and proctoring.

| Trophy | Scope | Awarded for | Cadence |
|---|---|---|---|
| **Koala Shield** | Official | Monthly Arena champion, held until next | Monthly, first Saturday |
| **Season Laurel** | Official | Top 3 season TP by division | Seasonal |
| **Club Cup** | Club | Club Battle winner | Per Battle |
| **League Title** | Club | League division winner | Seasonal |
| **Top 10** | Official | Top 10 monthly Arena | Monthly |
| **Giant Slayer** | Official | Beat a player 200+ higher in a rated tournament | Once/season |
| **First Timer / Regular / Host** | Any | 1 event / 10 events / 10 hosted | Once |

Trophies have tier, scope, date, event link, and permanent storage. The profile case pins three and grids the rest; each opens a share card. Tournament record shows events, wins, podiums, TP, best finish. Public by default; individual hides allowed.

**Tournament Points (TP)** — season currency, not spendable, not rating:

| Result | Arena | Swiss |
|---|---|---|
| Participation (1+ game) | 10 | 15 |
| Win | 5 | 8 |
| Draw | 2 | 3 |
| 1st / 2nd / 3rd | 100 / 70 / 50 | 150 / 100 / 70 |
| 4th–8th | 25 | 40 |
| 9th–16th | 10 | 15 |
| Shield win | +300 | — |

Small fields (<8) award half placement points. TP caps at 200/day. Resets each season; trophies persist.

**Rituals:** nightly Arena 19:00 UTC (habit), Sunday Swiss 16:00 UTC (anchor), Koala Shield first Saturday (prestige), Friday Club Battle (social), League twice a year (long arc), quarterly Wordathon (casual on-ramp, later). Players should know what Tuesday feels like.

**Growth loops:** result screen always shows the next event; club page has roster/fixtures/trophies/invite; season TP bar shows "40 TP to top 10"; the Shield is held, not copied; organizer record attracts players; Koala TV features the top board (5-min delay for rated, none for casual).

**Calendar:** month grid + list, filters, ICS subscription per player/club, Google/Apple links, weekly digest, timezone-aware.

**Streams:** MVP is "Watch leader" + top-4 grid. v1 adds a featured home card, streamer badge, chat integration. Later: commentator mode, delay, overlays, clips. Broadcasts are growth, not core; do not build a production suite before the Arena fills.

---

## 9. Fair Play and Integrity

Scrabble cheating has no engine bar: anagram engines, word lists, and a social game that makes collusion easy.

| Threat | Signal | Defense |
|---|---|---|
| **Anagram engine** | Instant bingos, obscure finds, perfect plays | Move-time analysis, bingo-rate anomaly, challenge accuracy |
| **Word list/helper** | Unusually high valid-word rate, pauses before obscure plays | Honor rules, random checks, post-game review |
| **Collusion** | Same pair repeatedly, soft play, spread farming | Pairing avoidance, anomaly flags, central review |
| **Sandbagging** | Intentional losses to drop division | Division lock, rating floor, loss-streak review |
| **Multi-accounting** | New account, high skill, same device/IP | Device/IP/email signals, prize verification |
| **Ghosting/coaching** | Account sharing, login/time shifts | Anomaly review, proctoring for prizes |
| **Challenge abuse** | Frivolous challenges to stall/bait | Five-point rule, clock, review |
| **Organizer abuse** | Favoring clubmates, editing results | Audit, separation of powers, appeals |

**Gates:** rated community — 10 rated games/90 days, 7-day account, email verified, no sanction. Official rated — 1 rated game (Arena), 5 (Swiss). Prize/championship — 30 rated games, 30-day account, ID, proctoring. Battle — 7-day club membership, 5 rated games. League — roster lock. Re-checked at start; ineligible players are removed and their seat released.

**Signals:** bingo rate by rack quality, median time on hard finds, challenge accuracy over 50+ challenges, repeated same-opponent extreme spreads, pass rate/average score anomalies, new account + high performance + prize event, device/IP overlap (privacy-reviewed). A flag opens a case, not a ban. A human reviews replay, chat, and history. Sanctions: warning, tournament ban, rating freeze, suspension, permanent ban; appeal to a second official.

**Report flow:** in-game Report → category → note. Evidence auto-attached. "A moderator will review this. We won't tell the other player who reported them." Status updates, no evidence disclosure. False reports rate-limited.

**Separation:** organizers see attendance, no-shows, chat, results; can disqualify for conduct with a reason and audit; can forfeit no-shows; can escalate cheating. They cannot see engine evidence, issue cheating bans, reverse ratings, or judge their own club's dispute without a second reviewer. Central moderation investigates, freezes, suspends, bans, reverses results, and audits organizers.

**Prize proctoring (later):** published rules, named arbiter, screen share/camera for top boards, 5-min stream delay, random word checks, ID verification, protest window, no cash handled by organizers. Until then, do not pretend a casual Arena is proctored.

---

## 10. Data Model and APIs

### Principles

- Convex owns tournament structure and standings snapshots.
- Next owns game state, clocks, dictionaries, bot search.
- Browser clients read sanitized Convex queries and subscribe to revision fingerprints; never write directly.
- Next is the only trusted writer via the existing `serverKey`.
- Tournament games use `createGameRecord` with `mode: "tournament"` and metadata.

### Convex tables (abridged)

```ts
tournaments: defineTable({
  slug: v.string(),
  name: v.string(),
  format: v.union(v.literal("arena"), v.literal("swiss"), v.literal("battle"),
                  v.literal("league"), v.literal("knockout"), v.literal("wordathon")),
  status: v.union(v.literal("draft"), v.literal("published"), v.literal("check_in"),
                  v.literal("live"), v.literal("paused"), v.literal("completed"),
                  v.literal("finalized"), v.literal("cancelled"), v.literal("voided")),
  visibility: v.union(v.literal("public"), v.literal("club"), v.literal("link")),
  official: v.boolean(),
  clubId: v.optional(v.id("clubs")),
  hostUserId: v.string(),
  directorUserIds: v.array(v.string()),
  startsAt: v.number(), endsAt: v.number(), timezone: v.string(),
  rated: v.boolean(),
  dictionary: v.union(v.literal("CSW24"), v.literal("NWL23")),
  minutesPerSide: v.number(), incrementSec: v.number(), challengeRule: v.string(),
  maxEntries: v.number(), minEntries: v.number(), entryCount: v.number(),
  lateJoinUntil: v.optional(v.number()),
  checkInRequired: v.boolean(),
  settings: v.any(), rulesVersion: v.number(),
  createdAt: v.number(), updatedAt: v.number(), finalizedAt: v.optional(v.number()),
})
  .index("by_status_startsAt", ["status", "startsAt"])
  .index("by_startsAt", ["startsAt"])
  .index("by_clubId_startsAt", ["clubId", "startsAt"])
  .index("by_format_status_startsAt", ["format", "status", "startsAt"])
  .index("by_slug", ["slug"]),

tournamentEntries: defineTable({
  tournamentId: v.id("tournaments"),
  userId: v.string(),
  clubId: v.optional(v.id("clubs")),
  teamId: v.optional(v.id("tournamentTeams")),
  status: v.string(), // invited|registered|waitlisted|checked_in|active|withdrawn|removed|disqualified
  seed: v.optional(v.number()), division: v.optional(v.string()),
  ratingAtEntry: v.number(), joinedAt: v.number(),
  checkedInAt: v.optional(v.number()), withdrawnAt: v.optional(v.number()),
  lateJoin: v.boolean(), byes: v.number(), noShows: v.number(), startsAsFirst: v.number(),
})
  .index("by_tournamentId_status", ["tournamentId", "status"])
  .index("by_tournamentId_userId", ["tournamentId", "userId"])
  .index("by_userId_joinedAt", ["userId", "joinedAt"]),

tournamentRounds: defineTable({
  tournamentId: v.id("tournaments"), number: v.number(), status: v.string(),
  startsAt: v.number(), endsAt: v.number(), pairingMethod: v.string(),
  publishedAt: v.optional(v.number()), notes: v.optional(v.string()),
}).index("by_tournamentId_number", ["tournamentId", "number"]),

tournamentPairings: defineTable({
  tournamentId: v.id("tournaments"),
  roundId: v.id("tournamentRounds"), roundNumber: v.number(), tableNumber: v.number(),
  playerOneEntryId: v.id("tournamentEntries"),
  playerTwoEntryId: v.optional(v.id("tournamentEntries")), // null = bye
  gameId: v.optional(v.string()),
  status: v.string(), // scheduled|live|done|forfeit|bye|void
  result: v.optional(v.string()), p1Score: v.optional(v.number()), p2Score: v.optional(v.number()),
  p1Spread: v.optional(v.number()), p2Spread: v.optional(v.number()),
  firstPlayerEntryId: v.optional(v.id("tournamentEntries")),
  adjusted: v.boolean(), adjustmentReason: v.optional(v.string()),
  createdAt: v.number(), completedAt: v.optional(v.number()),
})
  .index("by_tournamentId_roundNumber", ["tournamentId", "roundNumber"])
  .index("by_gameId", ["gameId"])
  .index("by_tournamentId_status", ["tournamentId", "status"]),

tournamentStandings: defineTable({
  tournamentId: v.id("tournaments"), entryId: v.id("tournamentEntries"),
  userId: v.string(), rank: v.number(), gamePoints: v.number(),
  wins: v.number(), draws: v.number(), losses: v.number(), spread: v.number(),
  gamesPlayed: v.number(), byes: v.number(), highGame: v.number(),
  highWord: v.number(), bingos: v.number(), startsAsFirst: v.number(),
  tiebreak: v.any(), updatedAt: v.number(),
})
  .index("by_tournamentId_rank", ["tournamentId", "rank"])
  .index("by_tournamentId_entryId", ["tournamentId", "entryId"]),

auditEvents: defineTable({
  tournamentId: v.id("tournaments"), actorUserId: v.string(), actorRole: v.string(),
  action: v.string(), targetType: v.string(), targetId: v.string(),
  before: v.optional(v.any()), after: v.optional(v.any()), reason: v.optional(v.string()),
  createdAt: v.number(),
}).index("by_tournamentId_createdAt", ["tournamentId", "createdAt"]),
```

Also: `clubs`, `clubMembers`, `tournamentTeams`, `trophies`, `userTrophies`, `disputes`, `userRoles`, `tournamentChat`, `tournamentInvites`.

**Existing changes:** `games` gains `mode: "tournament"`, `tournamentId`, `tournamentRoundId`, `tournamentPairingId`, `tournamentTable`, plus `by_tournamentId_status` and `by_tournamentId_roundId`. `lobbyChat` is not reused; tournament chat has different permissions/retention. `seeks` never lists tournament games. `users` gets no TP field; TP is computed from standings by season. Add `tournamentCount`/`trophyCount` counters only if profile reads get expensive.

### State machines

```
Tournament: draft -> published -> check_in -> live -> completed -> finalized
              |          |            |        |  ^
              |          |            |        v  |
              |          |            |      paused
              |          +------------+------> cancelled
              |                               voided (official only)
Pairing:    scheduled -> live -> done | forfeit | void | bye
Game:       waiting -> live -> done
```

### Next.js API routes

**Public:** `GET /api/tournaments` (filters), `GET /api/tournaments/[slug]`, `/standings`, `/pairings?round=`, `/games`; `POST /join`, `/leave`, `/check-in`, `/waitlist/claim`, `/report`.

**Organizer/TD:** `POST /api/tournaments` (draft), `PATCH /[id]`, `POST /[id]/publish`, `/cancel`, `/seed`, `/rounds`, `/rounds/[n]/publish`, `PATCH /[id]/pairings/[pairingId]`, `POST /[id]/entries/[entryId]/remove`, `/forfeit`, `POST /[id]/games/[gameId]/result`, `/pause`, `/resume`, `/finalize`; `GET /[id]/audit`, `/export`.

**Admin:** `POST /api/admin/tournaments/[id]/badge`, `/ratings`, `/void`, `/trophies`; `POST /api/admin/users/[id]/roles`.

**Convex:** `tournaments.listPublic/getBySlug/listForClub/getConsole/standings/pairings/revision`; mutations for draft, join, check-in, seed, publish round, swap, result, forfeit, remove, pause, resume, finalize, cancel, void, audit. `tournaments.tick` runs every minute, finds due events by `by_status_startsAt`, and calls the Next worker with the server key. `tournaments.reconcileGame` is called when a game finishes. `tournaments.revision` mirrors the existing fingerprint pattern.

**Why a Next worker?** Pairing needs ratings, history, and dictionary metadata; the game engine lives in Next. Convex stores output; the cron is a trigger.

### Integration

Auth reuses `getCurrentUser`, same-origin checks, rate limits; guests watch but do not join rated. Games reuse clocks, challenge rules, dictionaries, spectating. `finalizeRatings` skips `arena` (bots) and rates `tournament` only when the event is rated; add a double-rate guard. Seeks are excluded. Game chat is reused; lobby/announcements are new. `/ranks` gets a `tournaments` scope for TP/trophies, separate from rating ranks. Profile adds tournament history and the trophy case. Notifications reuse the email/in-app path and respect preferences. Watch labels tournament games with an event link.

**Wait:** separate tournament games table, materialized season aggregates, generic rules engine, TRF export, webhooks/public API.

---

## 11. UX Flows and Copy

| Screen | Key elements | Empty / error |
|---|---|---|
| **Discovery `/tournaments`** | Tonight card, starting-soon rail, your clubs, week list, community | "The clubroom is quiet tonight. The next Arena starts tomorrow evening." / "We couldn't load tournaments. Check your connection and try again." |
| **Event page** | Badge, host, countdown, join, rules strip (format, clock, dictionary, challenge, rated, division), tabs Overview/Players/Standings/Chat/Rules | "Standings appear after the first game." |
| **Create wizard** | 5 steps: what, who, when, rules, review; recommended defaults; advanced collapsed | "Give your tournament a name." / "Start time must be at least 30 minutes away." / "You need 10 rated games; you have 6. Run it unrated for now." |
| **Join/check-in** | Summary sheet, waitlist position, claim window, late-join notice | "That seat was just taken. Join the waitlist and we'll save your place." |
| **Live Arena** | Header rank/points/spread, "Your next game," waiting state, result sheet | "Looking for an opponent… 0:42. You're first in line." |
| **Swiss pairings** | Round x of y, table, opponent, first/second, open game, bye/no-show cards | "You have a bye this round. 1 point added." |
| **Standings** | Rank, player, club, pts, spread, W-D-L, games; mobile cards; "Why?" | "Standings appear after the first game." |
| **Organizer console** | Players/Pairings/Standings/Ops; preview/publish; danger zone; audit | "No pairings yet. Generate a preview when entries close." |
| **Trophy case** | 3 pinned, grid, detail/share, tournament record | "No trophies yet. The Clubroom Arena runs tonight." |
| **Recap** | Winner, top 3, your result, best game/word, upset, next event, share | "Your first tournament recap will appear here." |

**Organizer preview copy:** "Pairings are ready. Review them, then publish."  
**Result copy:** "You won 412–389. Spread +23. You're 4th." [Next game] [View standings]  
**Recap copy:** "You finished 4th of 16 with 9 points and +184 spread. Your best game was 468–301. Next Arena: tomorrow evening."

---

## 12. MVP vs v1 vs Later

### MVP — 6–8 weeks, 2 engineers + 1 designer

**Goal:** a recurring Arena that fills and feels trustworthy.

- Lightweight clubs: create, invite, members, organizer/admin.
- Clubroom Arena: create, publish, join, late join, auto-pairing, live standings, completion, trophies.
- Private Arena for certified organizers (link-only).
- Official nightly Arena at 19:00 UTC, staff-run.
- Entries: join, withdraw, max/min, auto-cancel.
- Console: players, pairings, standings, start/pause/remove/cancel.
- Audit log, basic dispute intake, 24h window.
- Trophy case on profile + public profile.
- Discovery (official, club, link), in-app + email reminders, rated rating integration.
- Mobile-first discovery, event, join, live, standings, console.

**Not in MVP:** Swiss, Battle, League, waitlist, check-in, manual swaps, result editing, ICS, streams, proctoring, cash, async.

| Workstream | Effort |
|---|---|
| Schema, migrations, clubs, roles | 1.5 w |
| Arena engine (pairing, scoring, lifecycle) | 2 w |
| Player UI | 2 w |
| Console + audit | 1.5 w |
| Trophies + profile | 1 w |
| Notifications | 0.5 w |
| QA, load, copy, accessibility | 1.5 w |

**Exit criteria:** 3 official Arenas/week for 4 weeks; median 8+ players and 60% fill; 10 certified organizers and 5 clubs; <5% disputed events; no P0 integrity bug; a player can join and play entirely on a phone.

### v1 — 5–6 weeks

Club Swiss (rounds, check-in, waitlist, byes, late entry, Buchholz); Club Battle (teams, top-3, lineups, no-teammate pairing); manual swaps and result correction with audit; club page with roster/events/trophies/organizer record; ICS; tournament chat/announcements; TP leaderboard; fair-play flag queue. **Depends on:** MVP audit, clubs, game metadata, rating guard.

### v1.5 — 4 weeks

Koala League (8 clubs, fixtures, captains, promotion/relegation); club trophies and league page; featured stream card; organizer certification review. **Depends on:** Battle run once, 8 active clubs.

### Later (unscheduled)

Knockout; Wordathon (async engine); proctoring and prize events; public API/webhooks; division automation and performance history; native app; cash via a licensed partner (not a roadmap promise).

**Do not build:** 15 formats; a general manual pairing console; FIDE Dutch/SB for 12-person clubs; 24h marathons or 200-team battles; entry fees/wallets; automatic fair-play bans; a streaming production suite; a separate tournament game engine; a public write API.

---

## 13. Risks and Open Questions

| Risk | Why it matters | Mitigation |
|---|---|---|
| **Liquidity** | Empty Arenas teach players not to return. | One anchor, never cancel official, measure fill, add formats only after 60% fill for 4 weeks. |
| **Empty community events** | Organizers get discouraged. | Auto-cancel under minimum with 30-min notice; suggest official Arena; organizer record shows completion. |
| **Time zones** | 19:00 UTC is awkward for the Americas. | Start with the current audience; local display; add 23:00 UTC only on demand; rotate anchors with notice. |
| **Cheating** | Engines and collusion are easy and invisible. | Gates, timing/rate flags, central review, no cash, audit. Do not over-promise detection. |
| **Organizer abuse** | Popular organizers can favor clubmates. | Separation of powers, immutable audit, appeals, public record, rated approval. |
| **Spread manipulation** | Forfeits/draws/soft play distort tiebreaks. | No draw offers, no resign button, fixed forfeit spread, flags, pairing avoidance. |
| **Convex cost** | Tournament traffic can outgrow game traffic. | Snapshot standings on completion, index by status/start, no per-move writes, cache lists, retention limits. |
| **Mobile parity** | Organizers are often on phones. | Mobile console tabs in MVP, 44px targets, test create + run on a phone. |
| **Start spike** | Everyone joins/pairs at once. | Pre-create games at publication, stagger ready windows, queue worker, load test 64. |
| **Result integrity** | One wrong result destroys trust. | Server-authoritative games, audit, correction window, "why this rank," disputes. |
| **Prize/legal** | Cash brings KYC, tax, minors, gambling optics. | No cash in MVP/v1; licensed partner later; published rules; age gate. |
| **Scope creep** | A small team can't ship five formats. | Ruthless phases; one format until liquidity. |

**Open questions:** 19:00 vs 20:00 UTC anchor; 5+0 vs 6+0; rated community threshold (10 games / 7 days); Battle club-membership age (7 days may be strict for new clubs); TP daily cap (200 may punish enthusiasts); whether Shield winners keep a permanent badge (yes, while the shield is held); organizer compensation (badges/cosmetics, never cash); dispute coverage at 22:00 UTC (volunteer rota); exact rating-rollback policy for voided/fraudulent events; retention (audit forever, tournament chat 12 months, standings forever).

---

## 14. The Koala Difference

1. **Spread is a first-class column.** Every standings row shows points, spread, movement; every result says "Spread +23." Players learn the metric by seeing it.
2. **"Why this rank?" is one tap.** Koala explains the exact tiebreak chain, including when H2H is skipped. No competitor does this.
3. **First/second is tracked and balanced.** Fewest starts gets first, with a deterministic audit seed; "record as second" is a late tiebreak. Chess colors replaced by something Scrabble players feel.
4. **Dictionary and challenge live on the pairing card.** CSW24, five-point, 5+0 before every game. No hidden house rules, no mid-event surprises.
5. **Organizer tools have an audit log and a reason field.** Real power, accountable; Chess.com's controls are thin and Lichess hides its levers.
6. **Discovery is built for small communities.** Official first, then your clubs, then starting soon, then community. Public organizer records. Lichess's community discovery gap is the warning.
7. **Mobile-first creation in 90 seconds.** Five steps, recommended defaults, no desktop requirement. Most organizers will run their first event from a phone.
8. **Tournament points are separate from Elo.** Try a wild Arena without risking rating. The season ladder rewards showing up, not just being strong.
9. **Club Battle drops the worst score.** Four play, top three count. Beginners contribute without costing the club; depth still matters.
10. **No cash, no fees, no wallet.** The reward is the shield, trophy case, club crest, and record. Lower cheating incentives, small legal surface.

**The line to hold:** *Fill the Arena. Make standings trustworthy. Give organizers tools they trust. Then add the next ritual.*
