# Koala calm UI — multi-sprint program

Goal: make every Koala surface feel as calm, spacious, and quiet as Classic Games Word, on desktop and mobile. The promise is "play Scrabble without the clutter", so the product must earn it.

## Calm rules

These apply to every page and component.

1. **One primary action per page.** Secondary actions become text links or flat, quiet buttons. Never three filled CTAs in a header.
2. **One idea per row.** A row may show at most three pieces of metadata. Five colored chips in a row become one muted line.
3. **Two type sizes per card.** A 14–16px title and 12–13px body/metadata. 11px is reserved for tertiary text. No 9–10px labels as primary content.
4. **No uppercase card titles.** Sentence case for headings. Uppercase only for a single micro-stat label.
5. **Space to breathe.** Page padding 20px mobile / 32px desktop. Card padding 16px mobile / 20px desktop. Section gap 16–24px. Card gap 16–24px.
6. **Surface over borders.** Prefer `#262421` on `#2B2926` with `border-white/[0.05]`. Avoid double borders and nested boxes.
7. **Descriptions are one or two lines.** Max width 520–560px, 13px, muted. Shorten every page description.
8. **Mobile: content first, settings second.** Settings collapse into a one-line summary with an Edit control. The primary action is visible without scrolling past a settings wall.
9. **No truncation.** Names, words, and handles wrap. If a row cannot wrap, rethink the row.
10. **Fewer, larger controls.** Minimum 38px touch targets. Prefer one 44–48px primary button over three 30px chips.
11. **Quiet motion.** No bounce, no long shadows, no decorative animation in content areas.
12. **The board is the hero.** Surround it with less chrome, not more.

## Sprint plan

### Sprint 1 — Foundations
- Page container rhythm and max widths.
- `PageHeader`, `Panel`, `ErrorBanner`, `LexiconBadge`, `SetupPills`.
- AppShell rail, mobile bar, dock spacing and typography.
- One primary button treatment per page.

### Sprint 2 — Lobby cluster
- `/play`: one clear Play card, calmer live/open-table lists, fewer chips, chat lower.
- `/bots`: settings collapse to a summary, calmer bot cards, one CTA per card.
- `/seeks`: one metadata line per seek, calmer actions, fewer status chips.

### Sprint 3 — Watch cluster
- `/watch`: one header CTA, calmer filters and cards.
- `/watch/[id]`: reduce HUD chrome, calmer side panels, mobile tabs.
- `/analyze`: collapse advanced controls, calm the workspace.

### Sprint 4 — Forge cluster
- `/daily`, `/train`: finish the calm pass, reduce guide/brief density, one primary action.

### Sprint 5 — Identity cluster
- `/profile`, `/u/[handle]`, `/settings`: group cards, space out rows, simplify labels.

### Sprint 6 — Competition cluster
- `/ranks`, `/streams`: calmer tables, one line per row, remove pill walls.

### Sprint 7 — Live game and endgame
- `/game/[id]`, post-game, auth modal: reduce HUD chrome, calm the end screen.

### Sprint 8 — Global sweep
- All pages at 390/742/1000/1440. Overflow, truncation, contrast, touch targets.
- `tsc`, tests, commit per sprint.

## Progress

- [x] Audit Classic Games Word and extract tokens (2026-12-05).
- [x] First calm pass: board premiums, Forge column, score HUDs, truncation (commit `aff2f90`).
- [x] Sprint 1 — Foundations (shared header rhythm, panels, shell spacing, page gutters).
- [x] Sprint 2 — Lobby cluster (Play, Bots, Seeks; calmer cards, collapsed mobile settings, single metadata lines).
- [x] Sprint 3 — Watch cluster (lobby, match cards, watch room, analyzer workspace).
- [x] Sprint 4 — Forge cluster.
- [x] Sprint 5 — Identity cluster (profile, public profile, settings).
- [x] Sprint 6 — Competition cluster (ranks, streams).
- [x] Sprint 7 — Live game and endgame (HUD, post-game, auth, reset password).
- [x] Sprint 8 — Shared modal and picker sweep (seek setup, bot picker, time controls, move log, game info).

## Light mode

- Added an `appearance` preference (`dark`, `light`, `system`) to `KoalaPreferences`, with sanitization and the existing account sync.
- Added semantic theme tokens (`bg-app`, `bg-surface`, `text-ink`, `text-muted`, `border-line`, `shadow-card`, accent tokens) and a warm-paper `[data-theme="light"]` palette.
- Migrated app surfaces, text, borders, washes, accents, clocks, HUDs, cards, modals and skeletons to the tokens.
- Added an Appearance tab with Dark / Light / System previews.
- Added a pre-paint inline script plus a `koala-appearance` cookie so the saved theme is applied before the first frame and survives a fresh device after the account syncs.
- Dark mode keeps the original clubroom palette; light mode is warm paper, white cards, dark ink, muted gold/emerald/sky/crimson accents and soft warm shadows.
- Public landing and legal pages remain their existing light designs.
- Verified light mode on Play, Bots, Forge, Ranks, Analyze and Settings at 742px. Commit `8086334`.

## Scope note

The public marketing page (`/`) and legal pages (`/privacy`, `/terms`) are intentionally untouched, per the standing constraint that those static light routes remain unchanged. Every authenticated app route has been through the pass.
