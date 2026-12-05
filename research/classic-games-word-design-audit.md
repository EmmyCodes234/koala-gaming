# Classic Games Word — design audit and Koala calm pass

Date: 2026-12-05
Reference: signed-in Classic Games by Chess.com, Word product
Scope: Word hub, play sheet, opponent picker, live game, in-game settings, game menu, chat, game over, game review, game history, daily puzzle. Inspected at 742×574 (the narrowest available desktop viewport) plus DOM/CSS measurements.

## Why this reference matters

Classic Word is the closest direct competitor to Koala. It is not just a Scrabble board with a Chess.com skin. It is a deliberately quiet product: one green action per screen, few borders, one job per sheet, and a type scale that separates titles from metadata without shouting.

The lesson for Koala is not "copy the green." It is "remove competing signals, give the eye one path, and let the board and the words carry the color."

## Design tokens measured from the live UI

### Color

| Token | Value | Usage |
| --- | --- | --- |
| App background | `#312E2B` (`rgb(49,46,43)`) | Warm dark body |
| Card / sheet surface | `#262421` (`rgb(38,36,33)`) | Hero, cards, history, sheets |
| Recessed surface | `rgba(0,0,0,0.18)` | Section header bands |
| Primary text | `#FFFFFF` | Titles, scores, active nav |
| Secondary text | `rgba(255,255,255,0.72)` | Row labels, player names |
| Tertiary text | `rgba(255,255,255,0.55)` | Supporting lines |
| Muted text | `#989795` (`rgb(152,151,149)`) | Subtitles, inactive nav |
| Primary CTA | `linear-gradient(#81B64C, #5D9948)` | Play, Add Friends, Start Review |
| CTA inset | `rgba(178,224,104,0.4)` top, `#45753C` bottom | Soft 3D, not a 4px shelf |
| 3W square | `rgba(202,89,78,0.6)` | Muted crimson over dark |
| 2W square | `rgba(202,163,78,0.6)` | Muted gold |
| 3L square | `rgba(85,152,58,0.6)` | Muted green |
| 2L square | `rgba(58,129,152,0.6)` | Muted steel blue |
| Tile face | `#E3C29C` | Warm cream |
| Tile letter | `#6B4D3A` | Dark brown |
| Played tile | `#E5C7A4` | Slightly brighter cream |

Premium squares are translucent over a dark board. That is why they read as calm: the board never becomes a color chart.

### Type

Classic uses two families: **ChessSans** (Bold / ExtraBold) for headings, labels, numbers, and buttons; **Inter** for body copy. Font-weight is expressed through the family, so the CSS weight is usually 400.

| Role | Size / line / tracking | Family |
| --- | --- | --- |
| Hero | 34 / 38 / -1px | ChessSans ExtraBold |
| Game title | 28 / 34 | ChessSans ExtraBold |
| Card title | 17 / 20 | ChessSans Bold |
| Section title in sheet | 17 / 28 | ChessSans Bold |
| Button | 16–18 / 20 | ChessSans Bold |
| Play bar | 22 / 26 | ChessSans Bold |
| Score | 24 / 28 | ChessSans Bold |
| Row label | 14 / 16 | Inter SemiBold, 72% white |
| Subtitle / bot tagline | 12 / 16 | Inter Regular, `#989795` |
| Micro stat label | 12 / 16 / 0.6px, uppercase | ChessSans Bold |
| Nav label | 12 / normal, 600 | System / Inter |

The hierarchy is only three steps: **34 title → 17 card title → 14 row**, with 12px reserved for metadata. Koala currently uses many 9–11px uppercase labels, which flattens the hierarchy and adds noise.

### Spacing, radii, shadows

- Page gutter: 12px. Card padding: 16–24px. Card gap: 12px.
- Hero radius 16px. Card radius 16px. Buttons and sheets 10px. Chips 6px. Tiles 3px.
- Cards rely on surface contrast, not borders. Dividers are `rgba(255,255,255,0.06)`.
- Shadows are soft and short (`0 1px 2px`, `0 2px 4px`), with an inset top highlight. No long dramatic drop shadows.
- Game history: 42px header row, 66px data row, no vertical borders.
- Move-quality table: 42px rows, label + center icon + two counts, no dividers.

### Layout

- At 742px the Word hub is a single column: hero, All Classic Games, daily card, recommended match, bot carousel, history, profile, streak, friends, stats.
- The live board is 264×264 with 17.6px cells. The rack tiles are 52px faces with 34px letters. The board does **not** scale to fill a tablet; the HUD, board, rack, and action bar stay in one visual unit.
- The bottom action bar is one row: menu, shuffle, wide Play, swap, chat. The bottom nav is a separate five-item row.
- Sheets slide up from the bottom with a centered 4px grabber, a 17px centered title, and large full-width rows.

## Screen patterns worth keeping

1. **One primary CTA per screen.** The hub has a single green Play bar. Sheets have a single green confirm button. Secondary actions are flat dark surfaces.
2. **One job per sheet.** "Who to Play?", "Choose Your Opponent", "Game settings", "Game menu", and chat are separate sheets. None of them competes with the board.
3. **Settings rows explain themselves.** Each toggle has a title and a one-line consequence ("The wooden surround. Off gives the board the full width."). The toggle is a green iOS-style switch.
4. **Game menu rows are large and plain.** Pass turn, Swap tiles, Words played, Dictionary, Resign. Resign is the only red row.
5. **Game over is a story, not a stats dump.** "You won!", two score cards, "Your best play", a coach line, then Game Review / Rematch / New Bot.
6. **Game Review teaches.** It shows a swing graph, score, accuracy, a nine-row move-quality table (Brilliant → Blunder), then a move-by-move highlight with a plain-English coach bubble: "YIP is a mistake. Cost you ~22 points. WAVED for +26 was waiting."
7. **The board is the hero.** The surrounding chrome is deliberately quiet: no coordinates, no boxed scores, no decorative gradients.

## Where Classic is not a model

These are real defects seen in the live product; do not copy them:

- Player name `manue...` is truncated in the live HUD.
- Bot tagline "Small words, big s..." and "Learning..." are truncated.
- The coach bubble "Nice win. Let's see w" is clipped on the review screen.
- The "1 Day Streak" toast overlaps the "You won!" heading.
- Internal copy leaked: "Turn bar: 13C wash — Off is 12A flat. Internal A/B, going away."
- Game and bot carousels clip the next card at narrow widths.
- The hub's Play bar covers the daily-puzzle card at short viewport heights.

Koala should borrow the calm, not the clipping.

## Koala gaps identified

1. **Board color is louder than Classic.** The default premium squares were `#BD4B4B / #DC9993 / #326F9E / #86B6D4` on a light ivory board. The contrast and saturation made the board the busiest object on the screen.
2. **The Forge board grew to the full column width.** At 742px it was ~700px wide, pushing the rack, puzzle brief, log, and rating far below the fold.
3. **Score pills used solid emerald/sky blocks.** In Watch and the live room these were the heaviest elements in the HUD.
4. **Uppercase label noise.** "YOUR RACK", "THEIR RACK — OPEN", "YOUR FORGE RATING", "GAME LOG" were all 9–10.5px uppercase, competing with the actual content.
5. **Truncation remained in several places.** Match report names, post-game ratings, lobby names, crowd names, analyzer leaves, and solution log words.
6. **Card titles were undersized.** Analyzer and Match Report used 12px titles against 11–14px content.
7. **The auth placeholder was a blank 82px pill.** It read as a broken control while auth loaded.
8. **The Forge placement hint appeared twice on mobile.** Once in the flow, once in the fixed action bar.

## Changes shipped in this pass

- **Muted the default board premiums** to `#AE5C57 / #D4A29B / #4E7A98 / #A6C2D4`, keeping the hue family but lowering glare. 3W and 3L were darkened slightly to retain label contrast.
- **Softened the board frame** from a 14px radius with a 42px shadow to a 12px radius, 6% border, and 28px shadow.
- **Capped and centered the Forge game column at 520px**, so score strip, board, and racks align at tablet widths.
- **Replaced the Forge score pills with a quiet “You 357 vs 379 Ackee” strip** with 18px score numbers.
- **Tinted the Watch and live-room score chips** (`/15` backgrounds with matching text) instead of solid blocks.
- **Converted key Forge labels to sentence case** and raised card titles to 12.5–13px white.
- **Removed truncation** from Match Report, post-game ratings, lobby cards, crowd names, analyzer leaves, Forge log, and solution log.
- **Shrank the auth loading placeholder** to a 36px square and **muted inactive dock icons** to 75% opacity.
- **Hid the duplicate mobile placement hint**; the fixed action bar keeps the instruction.

## Next opportunities, ranked

1. **Offer a dark board theme.** Classic's calm comes largely from a dark board with translucent premiums. Koala's ivory board is bright; a “Clubroom” dark theme would reduce glare and make cream tiles pop. Keep ivory as the default if desired.
2. **Add a move-quality table and a coach line to Match Report.** Ackee already produces the candidates and equity losses. A nine-row classification table plus one plain-English sentence would make the report feel human, not just numeric.
3. **Give Forge a compact record strip.** Rating, streak, best, and games played in one calm row, instead of a large card below the game.
4. **Create an end-of-game summary sheet.** Two score cards, best play, one sentence of context, then Review / Rematch / New Bot. Koala currently ends in the board/status card.
5. **Reduce primary button shelf depth.** Koala's 3–4px offsets are characterful but heavy. A 1–2px inset with a gradient would feel closer to Classic while keeping the tactile identity.
6. **Use one accent per screen.** Gold is currently tab, badge, trophy, stat, and CTA. Reserve gold for the active mode and the single primary action.
7. **Settings as an in-context sheet.** Title + one-line description + switch, like Classic. The full Settings page can remain for advanced options.
8. **Audit the remaining uppercase labels** on Bots, Seeks, Ranks, and the lobby. Convert card titles to sentence case; keep uppercase only for micro stats.
