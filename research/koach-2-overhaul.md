# Koach 2.0 — The Other Game

Status: product overhaul blueprint. Supersedes the "Match Report" card as the
centre of Koach. The existing telemetry, leak store and Forge drills are the
foundation, not the product.

---

## 1. The diagnosis

Koach today is a **report**. It is accurate, readable and useful, and it is
still the wrong shape.

- It **summarises** a game instead of teaching a decision.
- It shows **three tips**, so the player remembers none.
- It names the best move but not **the game that would have followed**.
- It gives four skill scores with no **training loop** attached.
- It **does not remember** the player between games.
- The LLM is asked to write a verdict, so it writes a verdict. It is not asked
  to reveal a moment, so it never does.

The result is a good post-game report that a player reads once and forgets.
That is not a coach. A coach watches the game, stops at one moment, asks a
question, shows you what you missed, makes you play it, and remembers what you
are working on next time.

Koach should do exactly that.

---

## 2. The thesis

> **Koach shows you the game you almost played, then gives you one thing to
> change.**

Three consequences:

1. **One moment, not ten.** The debrief is built around the single decision that
   swung the game.
2. **One pattern, not a scorecard.** The miss is diagnosed as a perceptual
   habit (hook vision, endgame tracking, leave discipline), not a number.
3. **One focus, remembered.** Koach carries that habit into the next game,
   collects evidence, and graduates it.

The flagship mechanic is the **Other Game**: a parallel line from the pivotal
turn, played out by the engine, that shows what the same board, racks and bag
would have become. Not a "best move" arrow. A second game.

That is only possible because Koala owns the engine, the board, the racks, the
bag and the history. It is not a wrapper around a chatbot, and it cannot be
copied by one.

---

## 3. The five pillars

| Pillar | What it is | Why it is different |
|---|---|---|
| **The Other Game** | A best-play parallel line from the pivotal turn, with a score divergence and a take-over mode | Shows consequences, not evaluations |
| **The One Thing** | A single pattern diagnosis, a 60-second drill, and a target for the next game | One focus beats ten tips |
| **The Notebook** | A persistent coaching memory: focus, evidence, graduation, highlights | Koach knows you across games |
| **The Other Side** | Replay the game from the opponent's rack and predict their moves | Trains defence and empathy with real hidden information |
| **The Night After** | A tournament debrief that turns a night into a story and a practice plan | Only possible because Koala owns tournaments |

The first two are the product. The other three are the retention and prestige
layers.

---

## 4. The Other Game — the experience

### 4.1 Entry

After a game ends, the result screen offers one action:

> **Debrief with Koach** →  
> *“There was a second game on that board. Want to see it?”*

No report. No tab. One door.

The same door exists on the finished game's watch room, on the profile's game
history, and at `/koach`.

### 4.2 The first sentence

The debrief opens with a single sentence and a score line:

> **You lost by 34. The game turned on turn 14.**
>
> 312–298 · turn 14 · your rack `AEINRST`

The sentence is generated from the largest score swing, not from a generic
summary. It is the thesis of the session.

### 4.3 The board

The board at that turn is the hero. The player's move is on the board. A ghost
overlay shows the engine's move. The rest of the UI is quiet.

Three controls:

- **Your move** — the actual board.
- **The other game** — the parallel line.
- **Play it out** — take over and play the next turns yourself.

### 4.4 The question

Before the reveal, Koach asks one question. Not a quiz for its own sake: a
decision frame.

> **Before I show you — what was the board offering?**
>
> ○ The open S hook  
> ○ A safe 20  
> ○ A block on the right

The player answers. Then the board reveals:

> **The hook.** `RETINAS` through the S for 86, leaving `AE`.  
> You played `STAINER` for 68, leaving `AEIN`.  
> The 18 points were not the point. The leave was.

The options are generated from the engine's candidate features: hooks, lanes,
leaves, blocks, score risk. The correct answer is not "the highest score"; it is
the feature that made the best move best.

### 4.5 The Other Game

The reveal expands into the parallel line:

> **The other game**
>
> Turn 14: `RETINAS` +86 → 398–298  
> Turn 15: Mara blocks the lane → 398–312  
> Turn 16: you find `AE` …  
> **Final: 448–401. You win.**

The board and score line split at the pivotal turn. The player can scrub the
timeline and watch the divergence grow. They can toggle the two boards. They can
press **Take over** at any turn and play the rest themselves; the engine
answers.

Honesty rule: this is labelled **“the game if both players played the engine's
top move from here.”** It is a best-play line, not a prediction. Koach never
pretends to know the future.

### 4.6 The pattern

Under the line, one diagnosis:

> **This was not a vocabulary miss. It was a hook-vision miss.**
>
> You know `RETINAS`. You did not scan the S. That is a habit, and habits are
> trainable.

The pattern is classified from the engine features, not invented by the LLM:

- the best move uses a board hook and the played move does not → `hook_vision`;
- the best move is a bingo from a common stem and the played move is not →
  `bingo_stem`;
- the best leave is materially better than the played leave →
  `leave_discipline`;
- the best move opens or blocks a lane the played move ignores →
  `board_geometry`;
- the bag is at nine or fewer and the best line is an endgame line →
  `endgame_tracking`;
- the score situation makes the best move a risk decision →
  `score_management`;
- the opponent's next move punishes an unblocked threat →
  `opponent_model`;
- the clock is low and accuracy drops → `time_pressure`.

### 4.7 The drill

The pattern becomes a 60-second drill, inline:

> **Hook vision · 3 positions · 60 seconds**
>
> Find the hook. Not the word. The hook.
>
> [Start drill]

Each position uses a real board and rack from the player's leaks or a position
generated from the same pattern. The player places tiles or taps the hook. The
engine scores the decision, not the word. The drill is the same board language
as the game, not a word list.

### 4.8 The one thing

The session ends with one sentence:

> **Next game: scan every S before you score.**
>
> Target: 2 hook finds. Koach will check.

That sentence is saved to the notebook. It is the only takeaway. Not three tips.
One.

---

## 5. The Notebook — the relationship

The notebook is what turns a debrief into a coach.

### 5.1 One focus at a time

```
This week
  Hook vision
  Evidence: 4 hook finds · 1 miss
  Target: 2 per game
  Status: 4 of 5 clean games
```

No twelve-skill dashboard. One focus, one target, one progress line.

### 5.2 Evidence, not vibes

After every game, Koach checks whether the focus pattern appeared:

- a hook was available and the player found it → a win;
- a hook was available and the player missed it → a miss;
- no hook was available → not counted.

The notebook shows the actual turns. The player can tap a win to see the board.

### 5.3 Graduation

After five clean games, the focus graduates:

> **Hook vision: graduated.**  
> You found 9 of 10 hooks in your last five games.  
> Next focus: **leave discipline**.

If the pattern persists, Koach does not move on:

> **Still hook vision.** Two misses in the last three games. One more week.

### 5.4 The highlight reel

The notebook also keeps the **brilliant** turns, not only the leaks:

> **The find of the week:** `QUARTZY` through the Q hook, 104 points, turn 9  
> vs @mara · 8 Dec

Positive evidence matters. A coach who only shows mistakes is a judge.

### 5.5 The coach's note

After each game, one short note in Koach's voice:

> You played the board, not the score. That is why the endgame felt easy. The
> one thing to keep: scan the hooks before you commit. The one thing to drop:
> the safe 20 when the lane is open.

Not a report. A note.

---

## 6. The Other Side — the opponent's eyes

Most players never learn to play defence because they never see the opponent's
rack. Koach can show it after the game.

### 6.1 The replay

Replay the game from the opponent's seat. Their rack is visible. At each turn,
before the move is revealed, the player predicts:

> **Mara's rack: `AEINRST`. What is she playing?**
>
> [Place her move] or [Pick from three]

Then the actual move is revealed. The player's prediction accuracy becomes a
**read** score.

### 6.2 The rival dossier

Across games, Koach builds a dossier:

> **@mara**
> - Blocks hooks 71% of the time.
> - Overvalues defence when behind.
> - Opens the board when ahead.
> - Her bingos come from `-ING` and `-TION` stems.

The dossier is built from real games, not self-report. It is visible only to the
player, with handles anonymised in shared views.

### 6.3 Why it matters

Defence is the least-trained part of Scrabble. The Other Side makes it a game:
**can you read the room?** It is also the most human part of the game: seeing
the board from someone else's eyes.

---

## 7. The Night After — the tournament debrief

A tournament is a story, not a standings table. Koach can tell it.

### 7.1 The story

After the event:

> **Your night**
>
> You finished 4th of 16. Your path broke in round 3.
>
> Round 1: a clean win. You found both hooks.
> Round 2: a grind. You won the endgame by 9.
> Round 3: the turn. +38 with two minutes left. You opened the board. Mara
> bingoed. You lost by 11.
> Round 4: a recovery win.
>
> **The pattern:** you open the board when you are ahead and the clock is low.
> **The focus for next week:** close the board when ahead.

### 7.2 The path

A visual bracket/path of the night, with the pivotal game highlighted and the
score swings on each board. Not a table. A route.

### 7.3 The practice plan

Three things for the next event, generated from the night's patterns:

1. Five endgame closeouts with a 30-second clock.
2. Three “ahead by 30, two minutes left” decisions.
3. One hook-vision drill before the next event.

### 7.4 The share

A single image: “4th of 16 · my night in four boards.” The story is shareable
without exposing opponents' racks.

---

## 8. The intelligence

### 8.1 Division of labour

| Layer | Does | Never does |
|---|---|---|
| **Ackee / Dropbear** | Generates moves, evaluations, best lines, endgame lines, drills | Write prose |
| **Telemetry** | Per-turn best/played, equity loss, leave, bag, score, clock, board features | Guess |
| **Pattern classifier** | Maps features to a named habit | Invent a pattern the features do not support |
| **Counterfactual simulator** | Plays the best-play line from the pivotal turn | Claim to predict the opponent |
| **LLM** | Narrates the structured facts in Koach's voice | Generate words, moves, scores, or certainty |

The LLM is a writer, not the coach. The coach is the engine plus the pattern
classifier plus the notebook.

### 8.2 The turn record

Every analysed turn already carries most of what we need:

```
rack, bagCountBefore, scores, playedWord, playedScore, playedIsBingo,
bestWord, bestScore, bestIsBingo, bestLeave, equityLoss,
boardTilesBefore, playedTilesPlaced, bestTilesPlaced
```

Add:

- `features`: `{ hook, lane, block, leaveGain, bagLow, scoreState, clockLow }`
- `patternKey`: the classified habit.
- `question`: the Socratic prompt + options + correct option.
- `counterfactualId`: the cached parallel line, if generated.

### 8.3 The counterfactual

Given the pivotal turn:

1. Clone the board, racks, bag, scores and clocks.
2. Apply the best move.
3. For each subsequent turn, ask Ackee for the top move on the current board
   and rack; apply it; repeat until the game ends or a horizon (e.g., 12 turns).
4. Record every board, move, score and clock state.
5. Cache the line by `(gameId, seat, ply, engineVersion)`.

The result is a deterministic, replayable **best-play line**. It is not a
prediction, and it is labelled as such. The “take over” mode branches from any
turn and runs the same loop with the player's move.

Cost: one analysis per pivotal turn, cached. No per-view LLM calls.

### 8.4 The drill generator

Given a pattern:

- **Hook vision**: select positions where a hook is available; hide the best
  word; ask for the hook. Generate from the player's leaks first, then from the
  pattern library.
- **Bingo stem**: racks with common stems and a board lane; ask for the bingo.
- **Leave discipline**: two moves with similar scores but different leaves; ask
  which leave is better.
- **Endgame tracking**: positions with ≤ 9 tiles; ask for the winning line;
  verify with Dropbear.
- **Score management**: positions where the score situation changes the right
  risk; ask for the plan.
- **Opponent model**: positions with a visible threat; ask what the opponent is
  threatening.

Each drill returns `correct`, `timeMs`, and `equityLoss`. Mastery is based on
decision quality, not points.

### 8.5 The narrative

The LLM gets a compact structured brief:

```
moment: turn 14, played STAINER 68, best RETINAS 86, hook S, leave AE,
score 312–298, pattern hook_vision
```

It writes at most 90 words: the first sentence, the question framing, the
reveal, the pattern, the one thing. It does not choose the moment, the move, the
pattern, or the drill. Those are facts.

### 8.6 Grounding and safety

- No analysis until the game is `done`.
- No live coaching, no cheating, no hidden information.
- No LLM-generated words or scores.
- Best-play lines are labelled as simulations.
- Opponent data is anonymised in shared views.
- A player can delete their Koach history.

---

## 9. The data model

Existing:

- `koachReports` on the game: the cached narrative per seat.
- `PersonalLeak`: the board/rack/best move for drills.

Add:

```ts
koachFocus: defineTable({
  userId: v.string(),
  patternKey: v.string(),
  label: v.string(),
  target: v.string(),
  startedAt: v.number(),
  status: v.union(v.literal("active"), v.literal("graduated"), v.literal("paused")),
  evidence: v.array(v.object({
    gameId: v.string(),
    ply: v.number(),
    result: v.union(v.literal("found"), v.literal("missed"), v.literal("neutral")),
    createdAt: v.number(),
  })),
  updatedAt: v.number(),
}).index("by_userId_status", ["userId", "status"]),

koachDrillAttempts: defineTable({
  userId: v.string(),
  patternKey: v.string(),
  positionId: v.string(),
  correct: v.boolean(),
  timeMs: v.number(),
  createdAt: v.number(),
}).index("by_userId_patternKey", ["userId", "patternKey"]),

koachSessions: defineTable({
  userId: v.string(),
  gameId: v.string(),
  seat: v.number(),
  momentPly: v.number(),
  answer: v.optional(v.string()),
  revealedAt: v.optional(v.number()),
  createdAt: v.number(),
}).index("by_userId_createdAt", ["userId", "createdAt"]),

koachCounterfactuals: defineTable({
  gameId: v.string(),
  seat: v.number(),
  momentPly: v.number(),
  engineVersion: v.string(),
  line: v.any(),
  finalScore: v.object({ mine: v.number(), theirs: v.number() }),
  result: v.union(v.literal("win"), v.literal("loss"), v.literal("draw")),
  createdAt: v.number(),
}).index("by_gameId_seat_momentPly", ["gameId", "seat", "momentPly"]),

koachRivalNotes: defineTable({
  userId: v.string(),
  opponentUserId: v.string(),
  notes: v.any(),
  games: v.number(),
  updatedAt: v.number(),
}).index("by_userId_opponentUserId", ["userId", "opponentUserId"]),
```

Extend `PersonalLeak` with `patternKey`, `patternLabel`, `drillState`.

---

## 10. The surfaces

| Route | What it is |
|---|---|
| `/game/[id]/debrief` | The full-screen debrief: board, question, other game, pattern, drill, one thing |
| `/koach` | The coach's room: current focus, latest debrief, drill queue, notebook |
| `/koach/notebook` | Focus history, evidence, highlights |
| `/koach/drills` | The pattern deck and mastery |
| `/koach/rivals` | Opponent dossiers |
| `/tournaments/[slug]/debrief` | The Night After |

Entry points:

- Post-game result screen: **Debrief with Koach**.
- Finished watch room: **Open debrief**.
- Profile game history: **Debrief** on a finished game.
- `/koach`: the latest unfinished debrief and the current focus.

No Koach card in a sidebar. The debrief is a place, not a widget.

---

## 11. The copy

Koach's voice: calm, precise, warm, never a cheerleader.

| Instead of | Write |
|---|---|
| “Great game! You played well.” | “You lost by 34. The game turned on turn 14.” |
| “You should have played RETINAS.” | “The S was the hook. RETINAS was there.” |
| “Your bingo vision is 72.” | “You know the word. You didn't scan the hook.” |
| “Here are 5 tips to improve.” | “Next game: scan every S before you score.” |
| “AI analysis complete.” | “There was a second game on that board.” |
| “Mistake at turn 14.” | “The turn.” |
| “Your accuracy was 68%.” | “You found 6 of 9 good moves. The three misses were all hooks.” |

---

## 12. What we will never do

- No generic AI chatbot with the board bolted on.
- No word-list dump disguised as coaching.
- No twelve-skill dashboard with no training loop.
- No fake certainty about the opponent's rack.
- No shaming. The frame is “the game you almost played.”
- No paywall on the first debrief. The “why is this even free?” feeling is the
  acquisition strategy.
- No LLM-generated moves, words or scores. Ever.
- No analysis during a live game.

---

## 13. Metrics

- **Debrief open rate** after a game: target > 60% of human games.
- **Time to first insight**: < 15 seconds from opening the debrief.
- **Drill start rate**: > 40% of debriefs.
- **Drill completion**: > 70% of started drills.
- **Focus graduation**: > 50% of focuses graduate within 10 games.
- **Next-game improvement**: the focus pattern improves by > 20% relative.
- **Return rate after a loss**: the debrief should make losses bring players
  back, not drive them away. Target: losses return at the same rate as wins.
- **“Why is this free?”**: qualitative interviews; the sentence we want to hear.

---

## 14. Build sequence

### Slice 1 — The Debrief (the first thing to build)

- Full-screen `/game/[id]/debrief`.
- Pivotal moment, Socratic question, played/best board compare, pattern, one
  thing, drill CTA.
- Uses existing telemetry and `KoachAnalysis`; no counterfactual yet.
- Entry from the result screen, watch room and profile.
- Acceptance: a player can go from “game over” to “I know the one thing I'd do
  differently” in under 60 seconds, without reading a report.

### Slice 2 — The Other Game

- Counterfactual best-play line from the pivotal turn.
- Board/score divergence, scrub, toggle, take-over.
- Cache the line.

### Slice 3 — The Notebook

- Focus persistence, evidence, graduation, highlights.
- `/koach` coach's room.
- Inline drills from the leak store.

### Slice 4 — The Other Side

- Opponent-perspective replay and prediction game.
- Rival dossiers.

### Slice 5 — The Night After

- Tournament debrief, path, recurring pattern, practice plan, share card.

---

## 15. Slice 1 in detail

### Route

`/game/[id]/debrief?seat=0&ply=14`

Server component:

1. Load the game.
2. If `koachReports[seat]` exists, use it; otherwise run
   `runKoachForGame` (cached after first run).
3. Pick the pivotal moment: the first `turning_point`, else the largest
   `missed_bingo`, else the first key moment.
4. Render the debrief shell; the board and interactive pieces are client
   components.

### Screen

```
┌──────────────────────────────────────────────────────────────┐
│  ← Back to game                         Debrief · Koach      │
│                                                              │
│  You lost by 34.                                             │
│  The game turned on turn 14.                                 │
│                                                              │
│  ┌──────────────────────────────┐  ┌──────────────────────┐  │
│  │                              │  │ Before I show you:   │  │
│  │          the board           │  │ what was the board   │  │
│  │    played move + ghost       │  │ offering?            │  │
│  │                              │  │ ○ the open S hook    │  │
│  │                              │  │ ○ a safe 20          │  │
│  │                              │  │ ○ a block            │  │
│  └──────────────────────────────┘  └──────────────────────┘  │
│                                                              │
│  ── after answering ───────────────────────────────────────  │
│                                                              │
│  The S was the hook. RETINAS for 86, leaving AE.             │
│  You played STAINER for 68. The leave was the point.         │
│                                                              │
│  This was a hook-vision miss, not a vocabulary miss.         │
│                                                              │
│  [ Drill this pattern · 60s ]   [ Show the other game ]      │
│                                                              │
│  Next game: scan every S before you score.                   │
│  [ Make this my one thing ]                                  │
└──────────────────────────────────────────────────────────────┘
```

### Components

- `DebriefShell` — sentence, score line, chapters.
- `DebriefBoard` — the board at the pivotal turn, with played/ghost overlay.
  Reuse the existing board compare components.
- `DebriefQuestion` — options and reveal; state is local, no server round-trip.
- `PatternCard` — label, diagnosis, why.
- `OneThingCard` — focus, target, save.
- `DrillCTA` — link to Forge leaks for now; inline drills in Slice 3.
- `MomentStepper` — 1 of 3, next/previous.

### Question generation for Slice 1

Without the counterfactual, derive the question from the key moment:

- `missed_bingo` → “What was the board offering?” options: a bingo lane / a
  safe score / a block. Correct: the bingo lane.
- `endgame` → “What was the endgame asking for?” options: tile tracking / a
  safe score / a block. Correct: tile tracking.
- `turning_point` / `better_line` → “What was the stronger plan?” options: the
  bigger lane / the safer score / the better leave. Correct: whichever the best
  move represents (bingo/lane if best score is much higher; leave if the
  explanation mentions the leave).
- `brilliant` → “What did you see?” options: the hook / the lane / the leave.
  Correct: the best move's feature.

This is a bridge. Slice 2 replaces it with options generated from the board
features, and a tile-placement question.

### Acceptance

- The page loads in < 2 seconds on a cached report.
- The first sentence names the turn.
- The question has three meaningful options.
- The reveal shows played vs best on the board.
- The one thing is one sentence.
- The drill CTA works.
- A user can finish the debrief in under 60 seconds.

---

## 16. Open decisions

1. **Best-play line vs style line.** Do we simulate both sides with the engine's
   top move, or the opponent with a model of their style? Recommend best-play
   first, label it honestly, add style later.
2. **Take-over depth.** How many turns can the player branch? Recommend until
   the game ends, with a 12-turn horizon for the first cache.
3. **Voice.** Text first. A spoken coach is a later experiment, not the product.
4. **Free forever?** The first debrief and the first focus are free forever.
   The notebook, tournament debrief and rival dossiers can be part of a paid
   club tier later, but the “why is this free?” moment must stay free.
5. **Guests.** A guest can see the debrief for their game; saving the focus
   requires an account. The debrief itself is the sign-up moment.
6. **Privacy.** Opponent racks are visible only to the player in their own
   debrief; shared cards anonymise the opponent.

---

## 17. The one-sentence test

If a player finishes a game, opens the debrief, answers one question, sees the
other game, plays one drill, and leaves knowing exactly one thing to do next
time — Koach is no longer a report. It is a coach.
