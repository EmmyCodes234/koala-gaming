# Koala tournaments — originality audit

Status: guardrail for the flow book. Read with
`koala-tournament-flow-book.md` and `woogles-pairing-and-reports-audit.md`.

Method: every Woogles tournament surface captured in
`woogles-screenshots-reference`, plus the code paths audited in
`woogles-pairing-and-reports-audit.md`, checked against the Koala design.
Each aspect gets a verdict:

- **D — Distinct.** Different interaction grammar, not just different styling.
- **C — Convergent.** The same domain concept, unavoidable in any tournament
  product. Safe if expressed in Koala's language.
- **E — Echo.** A recognizable Woogles pattern. Must change before build.
- **X — Copy.** Must not ship in this shape.

The standard is not "is it legal". It is "would a Woogles user say this is the
same screen with a different coat of paint?"

---

## 1. Verdict table

### Discovery and the event page

| # | Aspect | Woogles | Koala | Verdict | Action |
|---|---|---|---|---|---|
| 1 | Tournament listing | Table/rows of events with status | Board of event cards grouped by time | C | Keep cards; one metadata line, one action |
| 2 | Event page structure | GAMES / STANDINGS / TOOLS tabs | One room that switches modes from state | D | No tab row, ever |
| 3 | Round navigation | Horizontal round strip, "can start early" | State line + vertical round ledger in the run sheet | E | Remove the strip; no numbered round pills |
| 4 | Pairing display | Dense table rows | Table cards with two seats | D | Keep |
| 5 | Ready handshake | "I'm ready" button on the row | Take your seat → table set → deal | D | Keep; see flow book D7–D8 |
| 6 | Waiting state | Disabled button, indefinite | Waiting room with presence, nudge, hold, escalation | D | Keep; this is the advantage |
| 7 | Spectating | "Watch" link per pairing | "Look on" as a third chair at the table | D | Keep; no separate watch route |
| 8 | Result confirmation | Row updates in realtime | Score slip filed, feed line, standings tick | D | Keep |
| 9 | Side rail | Chat + "1 PLAYER" | Presence row + room feed; table talk is optional and local | C | No persistent side-rail chat |
| 10 | Empty round | "Pairings are not yet available" | "Round 3 isn't paired yet" + the baton | C | Copy differs; no Woogles sentence |

### Creation and setup

| # | Aspect | Woogles | Koala | Verdict | Action |
|---|---|---|---|---|---|
| 11 | Creation flow | 4-step wizard with left stepper | One sheet, live preview, no steps | X | Never ship a stepper |
| 12 | Creation inputs | Name, slug, start/end, description; divisions | Name, when, where, format, rules summary, visibility, rated | C | Different fields, same job |
| 13 | Divisions | Add/rename/remove default `General` | Flights with a suggested split and a "Move to…" control | E | Do not ship a list of text inputs; suggest and preview |
| 14 | Review step | Read-only recap, then Create | Live preview card + readiness checklist | E | Checklist lives in the room; not a wizard step |
| 15 | Copy from existing | Corner button | "Start from last week" card | C | Keep as a first-class path |
| 16 | Description | Markdown editor with template | "What to know" prompts (arrive by, fees, prizes, house rules) | E | No markdown editor |
| 17 | Branding | Logo URL + hex colour per event | Club identity (crest, colour) inherited | C | Per club, not per event |
| 18 | Online vs IRL | Irreversible IRL toggle, monitoring disabled | "Where" row: Online / In person / Hybrid; reversible until pairing | E | No irreversible mode; no hidden constraints |
| 19 | Monitoring | vdo.ninja camera + screen per player | Not in v1; later "Table cam" with consent-first flow | E | Defer; if built, different name and model |
| 20 | Scheduled times | Informational only; director starts manually | Doors / first round / grace window; auto-start if configured | E | Times must mean something |
| 21 | Publish | Create immediately lists the event | Draft → publish gate; no ghost events | E | Keep the gate |

### Director operation

| # | Aspect | Woogles | Koala | Verdict | Action |
|---|---|---|---|---|---|
| 22 | Director console | TOOLS tab with 18 tools in 7 groups | Run sheet: 5 time/state rows, one action each | X | No toolbox tab |
| 23 | Tool overflow | All 18 visible | "More" with 6 items, below the fold | E | Cap the overflow; never a wall |
| 24 | Managing directors | Modal: full director or read-only monitor | Crew sheet: Host, Director, Steward, Scorekeeper | E | Role cards with plain powers; public credit |
| 25 | Event settings | Separate "Edit description and other settings" modal | Preflight sheet, reached from the run sheet | E | Never linked from the night-of surface |
| 26 | Start | "Start tournament" creates round 1 | "Start round 1" after the door is ready | E | Start is a round action, not an event action |
| 27 | Check-in | Open/close check-ins; remove not checked in | Open door (online) or Door list (in person) | E | Two arrival models; no universal check-in modal |
| 28 | Registration | Open/close registration; self-registration | RSVP / entries; club or public | E | Entries are a list with states, not a modal |
| 29 | Late join | Per-division forfeit/void policy | "Join from round N"; byes for missed rounds; director approves | E | No `-50` default; explain the cost |
| 30 | Pairing method | 14-item select + per-round form | Four intent cards with real schedule previews | X | No algorithm names in the main flow |
| 31 | Round controls | 23 fields per round range | Preset + collapsed Advanced | E | Advanced is a disclosure, not a modal range |
| 32 | Pairing planner | Scheme comparison with notes | Inline two-round preview per card | C | Keep the idea; change the presentation |
| 33 | Single pairing | Modal with two selects | Tap-to-pair on the table grid | E | No modal |
| 34 | Pair entire round | A tool button | The baton | C | Same action, different prominence |
| 35 | Unpair round | A tool button | "Re-pair" with a consequence sheet | E | Never a bare destructive button |
| 36 | Result entry | Modal with 7 fields and outcome enums | Score sheet: two scores, first, post | X | No enums in the normal path |
| 37 | Editing a result | "Amendment" toggle | Edit with a reason; feed audit line | X | No secret mode |
| 38 | Unstart | Destructive tool | Return to draft, typed confirm, audit copy | E | Rename and protect |
| 39 | Unfinish | Post-tournament tool | Reopen for corrections with a window | E | Same job, different contract |
| 40 | Count firsts | A tool | Automatic balance shown in player detail | E | No tool |
| 41 | Printable scorecards | A tool with a form | Print table cards from the room | C | Same artifact, different entry point |

### Standings, reports, trust

| # | Aspect | Woogles | Koala | Verdict | Action |
|---|---|---|---|---|---|
| 42 | Standings | Dense table | Rows with tap-to-expand player cards | C | Keep rows; no mobile table |
| 43 | Tie display | `2=` | `2 (tied)` with an on-demand tiebreak line | E | Change the glyph |
| 44 | Partial standings | Banner | Count in the state line | E | No banner |
| 45 | Export | Format dropdown (`tsh`, `tou`, CSV) | "Send results" with destinations | E | Formats are plumbing, not the UI |
| 46 | Director record | Approval queue, no public record | Public director record + earned ladder | D | Keep |
| 47 | Director permission | Full or read-only | Host / Director / Steward / Scorekeeper | C | Different role model |
| 48 | Official vs community | Implicit | Visible tier chip and progress line | D | Keep |
| 49 | Chat | Event side rail | Room feed + optional table talk | E | No side rail |
| 50 | Rated | Checkbox on the game request form | Event-level choice, on by default, explained inline | X | Never a hidden game setting |

---

## 2. Pattern bans

These are hard stops for the build. If a screen contains one, it is not done.

1. No stepper or wizard for creation.
2. No tab bar on the event page.
3. No horizontal round strip.
4. No "I'm ready" button.
5. No "Watch" link on a pairing row.
6. No dense table element for pairings or standings on mobile.
7. No modal per setting.
8. No raw engine enums (`COP`, `VOID`, `FORFEIT_LOSS`, `BYE`, `Amendment`).
9. No `2=` tie glyph.
10. No "Provisional standings" banner.
11. No irreversible IRL mode.
12. No "Monitoring" in v1.
13. No 18-button director toolbox.
14. No markdown description editor.
15. No side-rail chat.
16. No export-format dropdown as the primary action.
17. No hidden rated checkbox on a game-settings form.
18. No destructive action beside the baton.

---

## 3. Vocabulary map

| Engine / Woogles | Koala player | Koala director |
|---|---|---|
| Tournament | Event, night | Event |
| Pairing | Table | Table |
| Round | Round | Round |
| Ready | Take your seat | Seat player |
| Watch | Look on | Look on |
| Check-in | I'm here (door) | Door list |
| Registration | Join / RSVP | Entries |
| Division | Division | Division |
| Bye | Sitting out | Bye |
| Forfeit | No result | Forfeit |
| Void | Cancelled game | Void |
| Swiss / COP | — | Similar records meet / Top seeds meet late |
| Amendment | — | Edit result |
| Unstart | — | Return to draft |
| Unfinish | — | Reopen |
| Export | — | Send results |
| Monitor | — | Table cam (later) |

The words `pairing`, `round`, `division`, `bye` and `standings` stay because
they are the sport's words, not Woogles' words.

---

## 4. The three-screen test

Show these three Koala screens to someone who has run a Woogles tournament. If
they say "this is Woogles with different colours", the design failed.

1. **The room during a round.** Table cards with seats, a state line, a feed.
   No tabs, no round strip, no pairing table.
2. **The waiting room.** One tile down, presence, nudge, hold, lookers. No
   ready button, no disabled button.
3. **The result sheet.** Two score fields and a post button. No outcome enum,
   no amendment toggle.

A fourth check: **the creation sheet**. If it has steps, it failed.

---

## 5. What is safe to share

Functional patterns are not the thing to protect. Any tournament product will
have rounds, pairings, standings, byes and results. The following are safe to
share with Woogles and should not be contorted just to be different:

- round numbers and a round count;
- two players per table and a table number;
- wins, losses, spread and rank;
- divisions;
- byes, forfeits and voids as concepts;
- TSH, TOU and CSV as external formats;
- a public event listing;
- a ready/presence step before a game.

The differentiation lives in **the unit of interaction, the state model, the
language, and the screen composition** — not in inventing a new sport.

---

## 6. Conclusion

The current Koala design is distinct on the surfaces that matter: the room, the
baton, the run sheet, the seat-and-deal handshake, the score slip, the pairing
intents, the door models and the ceremony. The remaining echoes are specific
and fixable: the tie glyph, the round strip, the check-in modal, the division
editor, the export dropdown, the settings modal and the Amendment toggle. The
flow book is written with those fixes baked in.
