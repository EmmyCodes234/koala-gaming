# Woogles pairing engine and tournament reports — code audit

Source: `github.com/domino14/liwords` (Woogles), `master`, read at commit
`48e05ec223455ba32e62f0ff39c1f2197273d4d5`. Files were read directly from the
repository; paths below are repository paths, not local copies.

Purpose: understand how Woogles actually pairs rounds and how it produces
tournament reports, so Koala can decide what to reuse, what to reimplement, and
what to avoid.

---

## 1. Where the code lives

| Concern | Path | Size |
|---|---|---|
| Pairing dispatcher + simple methods | `pkg/pair/pair.go` | 52 KB |
| Australian Draw | `pkg/pair/australian.go` | 22 KB |
| Win Groups | `pkg/pair/win_groups.go` | 14 KB |
| COP (the main modern engine) | `pkg/pair/cop/cop.go` | 97 KB |
| COP precomputation | `pkg/pair/cop/copdata/copdata.go` | 39 KB |
| Standings + simulations | `pkg/pair/standings/standings.go` | 53 KB |
| Score-difference tables | `pkg/pair/standings/score_differences.go` | 30 KB |
| General graph matching | `pkg/matching/matching.go` | 39 KB |
| Request validation | `pkg/pair/verifyreq/verifyreq.go` | 9 KB |
| Lambda wrapper | `pkg/pair/service.go` | 2 KB |
| Tournament engine / state | `pkg/tournament/classic_division.go` | 115 KB |
| Pairing planner / preview | `pkg/tournament/preview.go` | 24 KB |
| COP orchestration | `pkg/tournament/cop_pairer.go`, `cop_job.go` | 2 KB + 11 KB |
| Report export | `pkg/tournament/export.go` | 15 KB |
| Wire types | `api/proto/ipc/pair.proto`, `api/proto/ipc/tournament.proto` | — |
| Director UI | `liwords-ui/src/tournament/director_tools/**` | — |

Two pairing engines coexist:

1. **In-process `pkg/pair`** — called by `ClassicDivision.pairRound` for every
   method except COP (`classic_division.go:1214`).
2. **COP engine** — `pkg/pair/cop`, run either in-process (`LocalCOPPairer`) or
   as an AWS Lambda (`LambdaCOPPairer`, `PairService.HandlePairRequest`). It
   also implements Swiss, "auto", and the simple methods, and is where new work
   is going.

That split is real and worth noting: the same `PairingMethod` can be served by
two different code paths depending on entry point, so behaviour can drift.

---

## 2. The pairing contract

Pairing is a **pure function over a complete snapshot**. The server does not
keep a pairing engine in memory: each round it builds a `PairRequest`, sends it
out, and applies the returned opponent array.

`PairRequest` (`pair.proto`):

```
pair_method, player_names[], player_classes[], class_prizes[]
division_pairings[]   // one RoundPairings per already-paired round
division_results[]    // one RoundResults per completed round
all_players, valid_players, removed_players[]
rounds, seed
gibson_spread
control_loss_threshold, hopefulness_threshold,
division_sims, control_loss_sims, control_loss_activation_round,
place_prizes
allow_repeat_byes, top_down_byes
factor, initial_nonperf_rounds
```

`PairResponse`:

```
error_code, error_message, log
pairings[]              // opponent index per player; -1 = bye/unpaired
gibsonized_players[]
multiround_pairings[]
```

Conventions:

- A round is an `int32[]` of length `all_players` where
  `pairings[p] = opponent index`. `p == opponent` means a bye. `-1` means
  "not paired" and is only legal in the last, partially paired round.
- Results are parallel arrays of per-player point values.
- `valid_players = all_players - len(removed_players)`.
- Everything is deterministic from `(request, seed)`. COP derives a seed from
  the player names if none is supplied.

`verifyreq.Verify` enforces the invariants before any algorithm runs:
2–50,000 players, ≥1 round, name/class counts, matrix reciprocity, byes not
mixed with pairings, "all rounds paired" rejection, results-count checks, COP
parameter ranges, removed-player consistency, and the `PAIR_AUTO` rule that no
pairings or results may already exist. Error codes: 35 named values from
`PLAYER_COUNT_INSUFFICIENT` to `INVALID_AUTO_PAIRING_METHOD_USAGE`.

**This contract is the best thing in the codebase.** Store
`(request, seed, response)` and any round can be reproduced exactly, which is
what a dispute or audit needs.

---

## 3. The pairing methods

`tournament.proto` defines 16 `PairingMethod` values. `pair.proto` exposes 10
of them to the COP-facing service. The director UI shows 13 (one retired and
disabled, Swiss greyed out).

| Engine method | UI label | Algorithm | Notes |
|---|---|---|---|
| `RANDOM` | Random | Seed-shuffled list, pair consecutive | Round number folded into the PCG seed so rounds differ |
| `ROUND_ROBIN` | Round Robin | Circle method over a seed-shuffled seating | `games_per_round`; optional `seed_order` keeps seeds fixed and ends each cycle 1v2, 3v4 |
| `KING_OF_THE_HILL` | King of the Hill | Standings order, pair 0v1, 2v3, … | `ELIMINATION` is an alias |
| `FACTOR` | Factor | Top `2×factor` players meet in a fixed permutation (i vs i+factor); the rest run Swiss matching | Factor 0 is rejected as "just Swiss" |
| `INITIAL_FONTES` | Initial Fontes | Seed-built N-tile groups, round robin inside each group for the first `initial_fontes` rounds | Requires odd round count; remainder group handled with a shirts-vs-skins fallback |
| `TEAM_ROUND_ROBIN` | Top vs Bottom RR (retired) | Team pairing | Kept only so old divisions render |
| `INTERLEAVED_ROUND_ROBIN` | Shirts and Skins RR | Two teams, rotate one against the other | `play_within_team` switches to intra-team |
| `SNAKED_ROUND_ROBIN` | Snaked (Boustrophedonic) RR | Team pairing with snake order | `play_within_team` |
| `ASSIGNED_TEAM_ROUND_ROBIN` | Team Round Robin | Teams come from `TournamentPerson.team` | Exactly two teams; only format allowed when teams exist |
| `AUSTRALIAN_DRAW` | Australian Draw | Backtracking: top remaining player vs highest-standing legal opponent | `reset_round` forgives old repeats; relaxed upward when no draw exists |
| `WIN_GROUPS` | Win Groups | Group by record (2W+D), top half vs bottom half inside each group, enlarge group on failure | Same `reset_round` semantics as Australian |
| `SWISS` | Swiss (not recommended) | Min-weight perfect matching; win difference dominant, spread a tiebreak, repeats penalised | See weights below |
| `QUICKPAIR` (internal) | — | Min-weight matching on rating difference, with miss and rating-range bonuses | Used by the seek/quickpair path, not the tournament menu |
| `COP` | COP (Castellano–O'Connor Pairings) | Simulation-driven constraint solver | The flagship; see §5 |
| `PAIR_AUTO` (internal) | — | Meta-method: fit whole round-robin cycles if rounds allow, else Initial Fontes for 3 rounds then COP | A genuinely good default idea |

`MANUAL` never reaches an algorithm; it is a director-entered matrix.

### Simple methods in detail

- **Random** — `rand.NewPCG(seed, round)` then Fisher–Yates; pairs the shuffled
  order two at a time. The round is part of the seed because the request may be
  reused.
- **Round robin** — `GetRoundRobinPairings(n, round, seed)`; a bye is added for
  odd fields and rotated. First-player assignment is derived from the same
  circle (`RoundRobinGoesFirst`), so firsts balance across the cycle.
- **King of the Hill** — literally pairs adjacent positions in standings order;
  no repeat avoidance and no spread consideration.
- **Factor** — the top `2×factor` play a fixed slate (1 vs factor+1, …), the
  remainder is solved as Swiss. This is the "top players must meet" format.
- **Initial Fontes** — players are dealt into `initial_fontes + 1` groups, one
  from each band of the seed order, then each group plays a round robin. The
  grouping is seeded once and identical every Fontes round. Odd-sized remainder
  groups either use a shirts-vs-skins cross pattern or fall back to round robin.

### Australian Draw and Win Groups

Both are deliberately hand-reproducible, which is their selling point.

- **Australian Draw**: rank by wins, then spread, then seed. The top remaining
  player is paired with the highest-standing opponent that still leaves the
  field pairable, backtracking on dead ends. Repeats at or after `reset_round`
  are blocked; if no draw exists, the reset point is raised one round at a time.
  Odd fields are padded with a phantom bye at the bottom, so the bye falls to
  the lowest-ranked player who has had fewest byes.
- **Win Groups**: group = the top unpaired player plus everyone on the same
  wins, plus the next player down if that makes the group odd. The group's top
  half plays its bottom half; blocked pairs are repaired by sliding to the next
  legal opponent. If the group cannot be paired, the next two players join it.
  Round 1 is therefore always top half vs bottom half of the whole field.

Both share a `canPairAll` feasibility check and a per-depth scratch buffer so the
backtracking search does not allocate per node.

### Swiss / Quickpair weights

Matching is built as a complete graph of legal pairs and solved by
`matching.MinWeightMatching`, which inverts weights and runs an
Edmonds/blossom-style maximum-weight matching (`inblossoms`, `blossomBase`,
`dualVar`). Constants:

```
ProhibitiveWeight   = 1 << 52
WinWeightScaling    = 1 << 22
MaxRelativeWeight   = 100
DifferencePenalty   = 1
DifferencePenaltyMargin = 2
```

Swiss edge weight:

```
winDiff      = |2*(w1-w2) + (d1-d2)|
winDiff     += (winDiff / 4) * 2            // nonlinear marginal penalty
winWeight    = winDiff * (2^22 / 2) * win_difference_relative_weight
spreadWeight = -|spread1 - spread2|          // prefer similar records, wide spreads
repeatWeight = 0, ProhibitiveWeight, or repeatsOverMax * 2^22 * repeat_relative_weight
weight       = winWeight + spreadWeight + repeatWeight
```

So wins dominate absolutely, spread is a soft tiebreak, and repeats are either
forbidden or priced. Director-supplied `blocking` lists remove edges entirely.

Quickpair:

```
|rating1 - rating2| - missBonus - rangeBonus
missBonus  = min(misses*12, 400) per player
rangeBonus = 200 when each player's preferred rating range contains the other
```

`ProhibitiveWeight` is the "no legal pairing" sentinel: if the optimal matching
costs at least that, the engine errors instead of returning a bad draw.

---

## 4. Shared machinery

### Standings

Standings are packed into one `uint64` per player:

```
wins (16 bits) | spread (32 bits) | player index (16 bits)
```

Sorting the integers descending sorts by wins, then spread, then the division's
player order (seed). Encoding the index also guarantees uniqueness, which the
simulation code depends on. A `PlayerStanding` is decoded back out for the API.

Initial records are offset (`initialWinsValue = 1<<15`,
`initialSpreadValue = 1<<31`) so decrements during re-simulation cannot
underflow.

### Repeats

`Repeats` is a map keyed by `"a::b"` with names sorted, plus a per-round history
for the reset logic. Policy is per method:

- Australian / Win Groups: hard block, with `reset_round` forgiveness.
- Swiss / Factor: `max_repeats` plus weights; hard `ProhibitiveWeight` unless
  `allow_over_max_repeats`.
- Random / round robin: ignored (the schedule controls repeats).

### Byes

`ByeScore = 50`, `ForfeitScore = -50` (`pkg/entity/tournament.go`).

Byes are assigned by the tournament engine, not the pairing engine:

- Only when the field is odd.
- Chosen from the **bottom** of the standings upward, bounded by
  `maximum_bye_placement` (so the leader is never given a bye by accident).
- The player with the fewest prior byes wins the tie.
- Written as a self-pairing with outcome `BYE`.
- `allow_repeat_byes`, `top_down_byes` and COP's own bye policy modify this.

Forfeits and voids are also self-pairings internally, but the export writers
treat them as unpaired (see §6).

### Firsts

`FirstMethod` is `MANUAL`, `RANDOM` or `AUTOMATIC`. Automatic firsts are
method-specific: round-robin circle parity, Initial Fontes per-group, team RR
per-matchup. The engine also exposes "count firsts" so a director can audit the
balance.

### Gibsonization

`DivisionControls` carries `gibsonize`, `gibson_spread`,
`minimum_placement`, `maximum_bye_placement`, `spread_cap`,
`suspended_result`, `suspended_spread`, `auto_start`.

A player is Gibsonized when they are far enough ahead that no one below can
catch them given `gibson_spread` per remaining round. The catchability check
uses the standings' simulated maximum spreads. Gibsonized players are excluded
from pairing against each other (they play down). COP has a second,
simulation-derived Gibsonization stored per round (`COPGibsonization`) which
overrides the classic one.

### Pairing lag

`pairing_lag` is 0 or 1:

- 0: round R is paired from results through R-1 (normal).
- 1: round R is paired from results through R-2, so R can be paired and opened
  while R-1 is still being played.

`PairLaggedRoundAfter` and `GetNumPendingRounds` support this. Standings flag
themselves as partial while a result is outstanding, which drives the
"standings are provisional" banner in the UI.

### Simulations

`division_sims` (default 100,000) and `control_loss_sims` (default 10,000) drive
Gibsonization and COP's control-loss analysis. Tests pin `NumSimWorkersOverride`
so results are deterministic across machines.

---

## 5. COP, briefly

COP is not a matching variant; it is a constraint solver with a scoring policy,
built for the "top players must meet, everyone must have something to play for"
problem.

Shape of the code:

1. `verifyreq.Verify` — same invariants as the rest of the engine.
2. `copdata.GetPrecompData` — builds the simulation inputs once (records,
   possible results, score-difference distribution, Gibson groups).
3. Policy evaluation — penalties, not hard constraints:
   - `majorPenalty = 1e9`, `minorPenalty = 1e6`.
   - `hopefulCasherByeWeight = 3e9` (never bye a player who can still cash).
   - Leader/contender protection, "destiny child" selection so the top game
     decides the title, control-loss checks from
     `control_loss_activation_round`, factor-3 forcing when it materially
     improves 4th–6th's title odds (`f3MinWinChanceGain = 0.02`).
4. Min-weight matching over the surviving edges, repeatedly, with forced pairs.
5. Output includes `gibsonized_players` and a verbose `log` (the full request
   before and after, timings) that the UI can show.

How it is invoked:

- `LocalCOPPairer` runs it in a goroutine and respects context cancellation
  (the computation itself does not take a context).
- `LambdaCOPPairer` / `PairService` marshal the request and invoke
  `COPPairLambdaFunctionName`.
- COP is also the engine behind `PAIR_AUTO` and, inside the COP service,
  `PAIR_SWISS` ("Swiss is just COP: COP's weight policies subsume Swiss").

Default COP controls set by the UI (`round_control_fields.tsx`):

```
gibsonSpreads            [250, 200]   (last round first)
hopefulnessThresholds    [0.02]
placePrizes              4
divisionSims             100000
controlLossSims          10000
controlLossThreshold     0.4
controlLossActivationRound 0
```

The UI requires the director to fill these in per round range; none of it is
inferred from the division. That is a large amount of expert configuration
exposed as form fields.

---

## 6. The pairing planner (the best UX idea in the repo)

`pkg/tournament/preview.go` implements `PreviewPairings`, which answers "what
would this format actually do to this field?" without touching the division.

It pairs a throwaway copy of the players, in seed order, with the division's own
seed, so the preview is exactly what the division will get. It can include
placeholder players (`A`, `B`, …) when the director expects more sign-ups.

For each candidate scheme it returns:

- the full schedule for the requested horizon,
- `CycleLength` (how many rounds until opponents repeat),
- per-player stats: own-group vs other-group games, distinct opponents,
- `MissedOpponents`, `Repeats`, `MaxByes`, `TopSeedGames`,
  average-opponent-seed range,
- notes written for a human, e.g.:
  - "Fits exactly: 7 rounds is one complete cycle."
  - "Runs the full 7-round cycle 2 times, so players meet again."
  - "Only 3 of the 7 rounds a full cycle takes, so some players face a tougher
    schedule than others."
  - "Seeds 1–4 never meet."
  - "Some players sit out: up to 2 byes each."
- an `UnavailableReason` phrased as an action:
  - "Some players have teams, so only the Team Round Robin keeps teammates
    apart."
  - "No players have teams yet. Give each player a team to use this."
  - "This needs exactly two teams; there are 3."
  - "Initial Fontes needs an odd number of rounds."
  - "3 rounds of Initial Fontes needs at least 8 players."

Schemes are ranked by a declared intent (fairness, top seeds meet, etc.), and
the planner suggests alternative round counts that fit the chosen format.

This is the pattern Koala should copy: **choose an intent, see the schedule,
see the trade-offs in plain language, then apply.**

---

## 7. Tournament reports

Three formats, one RPC (`ExportTournament`), returned as a string and downloaded
by the browser:

| Format key | UI label | Extension |
|---|---|---|
| `tsh` | NASPA tournament submit format | `.tsh` |
| `tou` | TOU format | `.TOU` |
| `standingsonly` | Standings only | `.csv` |

The UI adds a `useRealNames` checkbox that is only sent for `tou`. `aupair` is
present but commented out. There is **no WESPA report** and **no direct
submission** to any rating body: the director downloads a file and emails or
uploads it themselves.

### TSH (`exportToTSH`)

A NASPA archive. Structure:

```
# tsh archive file
# automatically generated by Woogles
division CSW CSW.t
division NWL NWL.t
# tsh archive file
# config naspa_tournament_id = 1
# config naspa_director_id = "AA000000"
config rating_system = "nsa2008"
config archive_source_type = 'tsh'
# config event_name = "Woogles, MI"
# config event_date = "April 30, 2022"
#begin_file name=CSW.t
jellomochas 1111111 4 3 2 4; 473 561 478 460
...
#end_file name=CSW.t
```

Details:

- Divisions are sorted alphabetically; spaces are stripped from division names
  for the filename.
- One line per player:
  `<real name> <rating> <opponent per round>…; <score per round>…`
- Real name comes from the user record by UUID, with "Last, First" reordering;
  unregistered/IRL players fall back to the name in the player ID.
- Scores are the player's own game score per round.
- Byes are written as opponent `0` with score `50`.
- Forfeit win/loss and void are written as opponent `0` with score `+50` / `-50`
  / `0`, so the rating body will not rate them.
- Only rounds through `CurrentRound` are written.

**Problems:** `naspa_tournament_id`, `naspa_director_id`, event name and event
date are hardcoded or commented placeholders (`1`, `AA000000`, example text);
`rating_system` is hardcoded to `nsa2008`; names are not ASCII-folded, so an
accented real name can produce a file the archive rejects; the writer assumes
two players per game; there is no per-game move data, first-player flag, or
table number.

### TOU (`exportToTOU`)

A fixed-width text format used by some tournament software. Structure:

```
*M30.11.2025 testTournament
*CSW
                                      0
jellomochas          2473   4 2561  +3 2478  +2 2460   4
...
*** END OF FILE ***
```

Details:

- One header triple per division: `*M` + `DD.MM.YYYY` + tournament name, then
  `*` + division name, then the "high word" line: 38 spaces and `0`.
  **High word is a TODO placeholder**; it is always zero.
- Player name is ASCII-folded with a hand-written mapping (accented Latin,
  smart quotes, dashes) and truncated/padded to 20 characters.
- Each round is an 8-character block:
  `<outcome><score:3> <space><start><opponent>`
  - outcome `2` = win (also bye and forfeit win), `1` = draw, space = loss
  - score is `score % 1000`
  - `+` before the opponent means the player went first
  - opponent is 1-based; a bye is the player's own ID
  - bye shows as a 50-point loss; forfeit win 150; forfeit loss 100; void 0
- 9-character blocks (3-digit opponent IDs) when the division has more than 99
  players.
- CRLF line endings, `*** END OF FILE ***` terminator.
- `useRealNames` resolves WESPA integration first, then NASPA, then profile real
  name, then username — and the result is ASCII-folded.

**Problems:** high word not implemented; scores are mod 1000 (a 1000+ score is
misreported); byes are encoded as a loss; forfeits use synthetic values that are
not part of the standard; names are truncated; no date/time metadata beyond the
one header; no table numbers or end reasons.

### Standings CSV

```
division,rank,username,wins,losses,draws,winpts,spread
```

`winpts = wins + 0.5 × draws`; only the current round is exported; divisions are
sorted alphabetically; ranks are positional (ties are not collapsed here, even
though the UI shows `2=` style ranks).

### Adjacent report paths (not the same thing)

- `pkg/broadcasts/tsh_parser.go` parses the **`tsh tourney.js` JSON feed**
  (`tsh_newt_json`) for broadcast overlays. Despite the name, it is not the
  archive format above and does not share code with the writer.
- `services/tourneypdf` is a separate Python service that renders tournament
  PDFs from exported data.
- `GetTournamentScorecards` returns printable scorecard data (used with QR
  codes in the UI); it is not a file export.
- `GetEnteredTournaments` lists a player's played/registered events; also not a
  report.

---

## 8. What the audit says about Woogles

**Strengths**

1. Pairing is a pure, deterministic, versionable function with a single wire
   contract. Excellent for audits, replays and testing.
2. The planner/preview and its plain-language notes are better than most
   commercial tournament software.
3. Australian Draw and Win Groups are genuinely hand-checkable, which matters
   when a director has to defend a draw to a room.
4. A real test suite: COP alone has ~350 KB of tests, plus golden files for
   every export format.
5. `verifyreq` is a clear, exhaustive catalogue of what can go wrong.

**Weaknesses**

1. Two engines (legacy `pkg/pair` and COP) can serve the same method.
2. The expert surface is enormous: 23 fields on `RoundControl`, 11 on
   `DivisionControls`, 14 pairing methods, 7 result outcomes, 9 end reasons.
   Most clubs will never understand it, and the defaults are buried in the UI.
3. Reports are lossy one-way exports with hardcoded placeholders; they are not
   a canonical record and cannot be re-imported faithfully.
4. Tournament rating is not modelled by the tournament engine at all: `rated`
   lives on the `GameRequest` attached to division controls, so a tournament is
   rated only if the director ticked the right box on a different form.
5. Byes, forfeits and voids are three different concepts encoded as
   self-pairings, then unpacked differently by each exporter. That is where most
   of the format bugs come from.

---

## 9. What Koala should take

**Take**

1. **The pure contract.** `pairRound(snapshot, controls, seed) -> opponents`.
   Store the input and output. Make it a Convex action, not a mutation, and keep
   it pure so it can be replayed and tested.
2. **The planner.** Intent → preview schedule → plain-language trade-offs →
   apply. This is the single highest-leverage piece of Woogles to copy.
3. **`PAIR_AUTO`.** A meta-method that fits whole round-robin cycles when the
   round count allows, then falls back to a fair pairing, is a better default
   than asking a club organizer to choose among 14 algorithms.
4. **`reset_round`** for multi-day events: forgive yesterday's repeats, keep
   today's fresh.
5. **The `verifyreq` invariants as tests**, including reciprocity and
   bye/pairing exclusivity.
6. **`unavailableReason` copy style.** Explain constraints as actions, never as
   enums or stack traces.

**Reject or redesign**

1. **Do not expose 14 methods.** Four presets: everyone plays everyone, similar
   records meet, top seeds meet late, manual. The other ten become advanced
   options that only appear when a director asks.
2. **Do not copy the `RoundControl` form.** A 23-field modal per round range is
   the reason directors misconfigure events. Give each preset sane defaults and
   one "advanced" disclosure.
3. **Do not treat exports as the record.** Store the canonical result: per game,
   both scores, who went first, table, outcome, end reason, and the pairing
   snapshot. Generate TSH, TOU and CSV as views. Fix the known gaps if Koala
   ships them: real event metadata in TSH, high word in TOU, no `% 1000`,
   ASCII-fold names in both, explicit forfeit/bye encoding.
4. **Do not let `rated` be a checkbox on a different form.** It is a property of
   the tournament, set at creation, visible on the event page, and enforced by
   the result path.
5. **Do not let the director be a player in a rated event** (or require a second
   signature). Woogles' Amendment toggle is a symptom of not having that rule.

**Open questions for Koala's schema**

- Do we store the opponent matrix (compact, engine-shaped) or one row per
  pairing (queryable, UI-shaped)? Recommendation: store pairings as rows for
  queries, plus the original request/response snapshot for audit. The matrix is
  derivable.
- Does Koala's rating system consume tournament results directly? If yes, the
  canonical result is enough and TSH/TOU become courtesy exports, which is a
  real advantage over Woogles.
- Do we need COP-class simulation pairing in v1? Probably not: Swiss-style
  weighted matching plus Australian/Win Groups covers club and regional events.
  COP is a differentiator for national-series events, and can come later behind
  the same contract.
