# The Canopy — Koala's arena and prestige system

Research and product blueprint for a recurring, non-cash competitive layer designed for retention.

## Pilot update (implemented)

The pilot deliberately simplified the proposal:

- **Rated** 5-minute games, every two hours, with a one-hour lobby before each event.
- Standings show only **Rank, Player, Wins, Losses, Spread**. A tie is **0.5 of a win**.
- Rank by wins (including half-wins), then spread.
- No Leaves, tiers, or streak scoring in the pilot. The terms are gone from the product.
- Permanent **badges and trophies** use custom SVG medals, not emoji.
- Public profiles get a trophy case; the highest earned badge appears in game HUDs.
- Automatic pairing uses the existing seek/game layer, so no new Convex table is needed for the pilot.

## 1. What we studied

### Chess.com Arenas
- No rounds. Players are paired continuously until the timer ends.
- Pairing is by **current arena score**, then rating, to keep games fast and competitive.
- Scoring: win 2, draw 1, loss 0.
- Streak scoring: the 2nd consecutive win is worth 3, the 3rd and later wins are worth 4.
- Winner is the player with the most points. Ties are broken by longest win streak, then most wins, then fewest losses.
- Arenas are short, recurring, and always available somewhere. Players can join at any time.
- Arena performance feeds the weekly Players League: 50-player divisions, points for wins/draws, extra points for arena games, top finishers promote, and there are **no demotions**.
- Prestige is carried by trophies, badges, titles, league tiers, and profile showcases.

### Scrabble GO Arenas and Leagues
- Time-limited Arena tournaments with a leaderboard.
- High placement awards League Trophies.
- Weekly leagues compare Trophy totals, reset weekly, and promote the top players.
- Arena entry is free for some modes, with a soft currency entry for others.
- The loop is: short event → leaderboard → trophies → weekly league → promotion.

### Why non-cash rewards work
Research on badges and achievements identifies eight drivers:
1. They anchor expectations higher.
2. They increase self-efficacy ("people like me can do this").
3. Completing goals feels satisfying.
4. Starting progress creates commitment.
5. They guide players and provide feedback.
6. They support flow through clear feedback.
7. They trigger social proof.
8. They trigger social comparison.

For a no-cash game, the reward stack must therefore be **status, mastery, scarcity, belonging, and memory** — not money.

## 2. The Koala concept: The Canopy

Koalas live in the canopy. The canopy is the top of the tree, the place you climb to. That gives us a native metaphor for a competitive ladder:

- The arena is **The Canopy**.
- Arena points are **Leaves**.
- The champion takes the **Crown**.
- The seasonal ladder is **Sapling → Branch → Canopy → Crown**.
- The permanent record is the **Canopy Shelf**.

Tagline: **"Climb the Canopy. Leave with a Crown."**

This is deliberately not "Koala Arena." It gives the feature its own identity and a vocabulary players can own.

## 3. Event format

### Canopy Open (Phase 1 test)
- **60 minutes**, once per day at a fixed evening time.
- **5-minute games** (no increment), unrated.
- Join anytime during the window.
- Play as many games as possible.
- Minimum **3 completed games** to qualify for trophies.
- Pair by current Leaves, then rating.
- Avoid the same opponent twice in a row where possible.
- No guests. Signed-in accounts only.

### Crown Canopy (Phase 2)
- **2 hours**, once per weekend.
- **3-minute games** for players who want a faster, higher-variance event.
- Crowns from a Crown Canopy count toward the all-time Crown Board.
- Optional **Rush**: halve your clock before the game for +1 Leaf on a win. This is the Koala version of Berserk and should only ship after the base event is stable.

### Scoring
- Win: **2 Leaves**
- Draw: **1 Leaf**
- Loss: **0 Leaves**
- 2nd consecutive win: **3 Leaves**
- 3rd and later consecutive wins: **4 Leaves**
- A draw or loss resets the win streak.
- Tiebreak: longest streak → most wins → fewest losses → head-to-head → earlier join time.

This mirrors the proven Chess.com model while staying simple enough to explain in one line.

## 4. The prestige ladder

### Seasonal tiers
A season lasts **8 weeks**. Leaves accumulate across events.

| Tier | Season Leaves | Permanent reward |
| --- | --- | --- |
| Sapling | 0–49 | Sapling badge |
| Branch | 50–149 | Branch badge |
| Canopy | 150–349 | Canopy badge |
| Crown | 350+ | Crown badge + season frame |

At season end, the tier badge is permanent and Leaves reset. **No demotions.** Players keep the highest tier they reached.

### Event trophies
- **1st:** Canopy Crown trophy + **Crown Bearer** title.
- **2nd:** Gold Leaf trophy.
- **3rd:** Silver Leaf trophy.
- **Top 10:** Canopy Finalist badge.
- **3+ games:** Canopy Participant badge.
- **Longest streak:** Leafkeeper badge.
- **First Canopy game:** First Leaf badge.

### Season awards
- **Canopy Champion** — #1 on the season leaderboard.
- **Canopy Legend** — collect 5 Canopy Crowns.
- **Canopy Regular** — play 8 Canopy events in one season.
- **Crown Collector** — 3 crowns in one season.
- **Leafkeeper** — longest win streak of the season.

### The Canopy Shelf
Every profile gets a permanent shelf:
- Crown count (all-time)
- Gold/Silver Leaf count
- Current and highest tier
- Season badges
- Best win streak
- "Climbed since Season 1"

This is the "something to be proud about." It is visible on the profile and in the player card.

## 5. Why this drives retention

- **Appointment mechanic:** a fixed daily window gives players a reason to return at a specific time.
- **Loss aversion without punishment:** seasonal tiers never demote; streaks and crowns create pride without punishing a missed week.
- **Mastery:** tiers and Leaves make progress visible.
- **Social comparison:** live standings, "players near you," and the Crown Board.
- **Scarcity:** each event has one crown; each season has one champion.
- **Collection:** crowns, leaf trophies, season badges, and frames accumulate permanently.
- **Belonging:** Canopy chat and, later, crews/clubs.
- **Guidance:** the post-game card tells the player exactly what they earned and what is next.

## 6. UX surfaces

### Play hub
A compact **Canopy card**:
- Live: "Canopy Open · 34 playing · 22:14 left · Join"
- Upcoming: "Canopy Open starts in 2h 14m · Set reminder"
- Idle: "You are #7 in this season's Canopy · 182 Leaves · Branch"

One card, one action. No extra clutter.

### `/canopy`
- Event header with countdown, players, and join/leave.
- Live leaderboard: rank, player, Leaves, streak, games.
- "Players near you" strip.
- Rewards panel: what is at stake today and this season.
- Shelf preview: your crowns, tier, badges.
- "How it works" in one short block.

### In-game
- A small **Canopy** badge next to the clock.
- Leaves and streak in the HUD, not in the chat.
- No extra panels.

### Post-game
- "+4 Leaves · Streak 3 · #7 of 23"
- "Back to Canopy" primary action.
- If a trophy was earned, a single celebration card with the trophy and the reason.

### Profile
- Canopy shelf under the ratings.
- Crown/tier badge next to the handle.
- Season history.

### Ranks
A **Canopy** scope alongside Clubhouse and Forge:
- Current event standings
- Season standings
- All-time Crown Board

### Watch
A **Canopy** filter for live Canopy games.

## 7. Fair play and anti-abuse

- Signed-in accounts only; no guests.
- Minimum 3 completed games to qualify for trophies.
- Unrated games; no club rating changes.
- Pairing avoids the same opponent more than twice in a short window.
- Detect repeated pairings, instant losses, and win trading.
- Reports go to a moderation queue; suspicious crowns can be withheld.
- No cash, no paid entry, no paid advantage.
- A clear Fair Play note on the Canopy page.

## 8. Technical plan

### Data
- `canopyEvents`: id, name, startsAt, endsAt, format, status.
- `canopyEntries`: eventId, userId, joinedAt, leaves, wins, losses, draws, bestStreak, gameIds.
- `canopyAwards`: season, userId, type, eventId, awardedAt.
- `canopySeasons`: id, startsAt, endsAt, name.
- Games gain optional `canopyEventId`. Keep game mode `"seek"` or add `"canopy"`; Phase 1 can keep `"seek"` and use the event id to classify.

### Phase 1 (test)
Use the existing open-seek flow instead of building a real-time matcher:
1. Join the event → create/update an entry.
2. "Find a match" creates an open seek tagged with the event id.
3. Other Canopy players see those seeks on the Canopy page and accept.
4. Completed games carry the event id.
5. Standings are computed from those games; entries are updated once per game.
6. Trophies/badges are awarded when the event closes.

This tests the loop, the scoring, the prestige, and the appetite without a full matchmaking service.

### Phase 2
- Automatic score-based pairing queue.
- Live match assignment.
- Rush.
- Crown Board and season final.

### Phase 3
- Weekly divisions/leagues with promotion.
- Crews/clubs and team standings.
- Reminder emails and weekly recaps.

### Cost control
- No writes per move.
- One entry update per completed game.
- Leaderboard cache for 15–30 seconds.
- Poll only while the Canopy page is open.
- Convex realtime only for live games, not for standings.
- No new polling on every page; the Play hub card fetches the event summary at most once a minute.

## 9. What Phase 1 would ship

- `/canopy` page with schedule, join, live standings, rewards, and shelf.
- Play hub Canopy card.
- Canopy-tagged open seeks and games.
- Scoring and tiebreaks.
- Participant, top-10, and top-3 awards.
- Profile shelf with crowns, leaves, tier, and badges.
- Canopy filter on Watch.
- A "Canopy" scope on Ranks later in the phase if time allows.

## 10. Decisions to confirm

1. Name: **The Canopy** (recommended) vs Gumleaf Gauntlet vs The High Branch.
2. First event time: daily 19:00 UTC (recommended) vs 20:00 UTC.
3. Phase 1 pairing: manual Canopy seeks (recommended for testing) vs automatic queue.
4. Whether Canopy games should be unrated (recommended) or feed club ratings.

## Sources
- Chess.com Arena Tournament terms: https://www.chess.com/terms/arena-chess
- Chess.com Arena support: https://support.chess.com/en/articles/8562889-what-are-arena-tournaments
- Chess.com 2026 event rulebook: https://www.chess.com/article/view/chesscom-event-rulebook
- Chess.com Players League: https://support.chess.com/en/articles/8557800-what-is-the-players-league
- Chess.com badges/cheers: https://support.chess.com/en/articles/8614005-what-are-badges-and-cheers-how-do-i-give-them
- Lichess Arena FAQ: https://lichess.org/tournament/help
- Scrabble GO Arena basics: https://scopely.helpshift.com/hc/en/28-scrabble-go/faq/3590-arena-basics/
- Scrabble GO trophies: https://scopely.helpshift.com/hc/en/28-scrabble-go/faq/3586-earning-trophies-1697368727/
- Psychology of Games, achievements and badges: https://www.psychologyofgames.com/2016/07/why-do-achievements-trophies-and-badges-work/
