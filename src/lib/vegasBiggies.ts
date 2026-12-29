/**
 * Koala Vegas Biggies engine — pure derivation from a finished game record.
 *
 * A Biggie is awarded exactly once, to the player who plays that physical
 * tile (J/K/Q/X/Z, either blank) or still holds it on their rack when the
 * game ends. Drawing and exchanging a tile earns nothing by itself; the
 * final attribution (played-or-held) makes temporary possession irrelevant.
 * Bingo Biggies are chronological milestones: first and second validated
 * 7-tile plays. On a forfeit (resign/director forfeit — never a timeout),
 * every unresolved category is credited to the opponent.
 *
 * Derivation is board-driven (tiles actually on the board, grouped by the
 * turn they were played) so invalid/challenged plays can never manufacture
 * an award. The function is pure and deterministic: re-running it on the
 * same final game state always yields the same awards, which is what makes
 * reconciliation and idempotent bout sync possible.
 */

export type BiggieCategory =
  | "J"
  | "K"
  | "Q"
  | "X"
  | "Z"
  | "FIRST_BLANK"
  | "SECOND_BLANK"
  | "FIRST_BINGO"
  | "SECOND_BINGO";

export type BiggieResolution = "PLAYED" | "REMAINING_ON_RACK" | "FORFEIT_RESOLUTION";

export interface BiggieAward {
  category: BiggieCategory;
  /** Game-seat index (0 = playerOne seat, 1 = playerTwo seat). */
  playerIndex: 0 | 1;
  resolutionType: BiggieResolution;
  /** Turn the tile was played on, for PLAYED awards. */
  turn?: number;
}

export interface BiggiesGameLike {
  status: string;
  winnerIndex?: 0 | 1 | "draw";
  endReason?: string;
  board: Record<string, { letter: string; isBlank?: boolean; turnPlayed?: number }>;
  moves: {
    turn: number;
    playerIndex: 0 | 1;
    kind: string;
    tilesPlaced?: { letter: string; isBlank: boolean }[];
  }[];
  playerOne: { rack: { letter: string }[] };
  playerTwo: { rack: { letter: string }[] };
}

export const BIGGIE_CATEGORIES: BiggieCategory[] = [
  "J",
  "K",
  "Q",
  "X",
  "Z",
  "FIRST_BLANK",
  "SECOND_BLANK",
  "FIRST_BINGO",
  "SECOND_BINGO",
];

const LETTER_BIGGIES = ["J", "K", "Q", "X", "Z"] as const;

/** Resignations and director forfeits only — timeouts and voids are not forfeits. */
export function isForfeitEndReason(reason: string | undefined | null): boolean {
  if (!reason) return false;
  const r = reason.toLowerCase();
  if (r.includes("void")) return false;
  return r.includes("resigned") || r.includes("forfeit");
}

export function resolveBiggies(
  game: BiggiesGameLike,
  opts?: { liveOnly?: boolean },
): { awards: BiggieAward[]; unresolved: BiggieCategory[] } {
  const awarded = new Map<BiggieCategory, BiggieAward>();
  const racks = [game.playerOne.rack ?? [], game.playerTwo.rack ?? []] as const;
  const movesByTurn = new Map<number, BiggiesGameLike["moves"][number]>();
  for (const m of game.moves) {
    if (!movesByTurn.has(m.turn)) movesByTurn.set(m.turn, m);
  }

  // Tiles actually on the board, grouped by the turn they were played.
  const tilesByTurn = new Map<number, { letter: string; isBlank: boolean }[]>();
  for (const tile of Object.values(game.board ?? {})) {
    const turn = tile.turnPlayed ?? 0;
    const list = tilesByTurn.get(turn) ?? [];
    list.push({ letter: tile.letter, isBlank: tile.isBlank === true });
    tilesByTurn.set(turn, list);
  }
  const turnsAsc = [...tilesByTurn.keys()].sort((a, b) => a - b);

  const forfeitWinner: 0 | 1 | null =
    isForfeitEndReason(game.endReason) && (game.winnerIndex === 0 || game.winnerIndex === 1)
      ? game.winnerIndex
      : null;

  // Letter Biggies: unique physical tiles — played (non-blank) or held at end.
  // On a forfeit, tiles held by the forfeiter are unresolved and sweep to the
  // opponent below; only the winner's held tiles resolve normally.
  for (const letter of LETTER_BIGGIES) {
    let played: { playerIndex: 0 | 1; turn: number } | null = null;
    for (const turn of turnsAsc) {
      const tiles = tilesByTurn.get(turn) ?? [];
      if (tiles.some((t) => !t.isBlank && t.letter === letter)) {
        const mover = movesByTurn.get(turn);
        if (mover) played = { playerIndex: mover.playerIndex, turn };
        break;
      }
    }
    if (played) {
      awarded.set(letter, {
        category: letter,
        playerIndex: played.playerIndex,
        resolutionType: "PLAYED",
        turn: played.turn,
      });
      continue;
    }
    if (!opts?.liveOnly) {
      const holder: 0 | 1 | null = (racks[0] ?? []).some((t) => t.letter === letter)
        ? 0
        : (racks[1] ?? []).some((t) => t.letter === letter)
          ? 1
          : null;
      if (holder !== null && (forfeitWinner === null || holder === forfeitWinner)) {
        awarded.set(letter, { category: letter, playerIndex: holder, resolutionType: "REMAINING_ON_RACK" });
      }
    }
  }

  // Blank Biggies: chronological resolution — blanks played during the game
  // in turn order, then blanks still held at the end (seat-0 rack first, a
  // deterministic labelling order; per-player totals are identical either way).
  const blankResolutions: { playerIndex: 0 | 1; resolutionType: "PLAYED" | "REMAINING_ON_RACK"; turn?: number }[] = [];
  for (const turn of turnsAsc) {
    const tiles = tilesByTurn.get(turn) ?? [];
    const mover = movesByTurn.get(turn);
    if (!mover) continue;
    for (const t of tiles) {
      if (t.isBlank) blankResolutions.push({ playerIndex: mover.playerIndex, resolutionType: "PLAYED", turn });
    }
  }
  if (!opts?.liveOnly) {
    for (const seat of [0, 1] as const) {
      if (forfeitWinner !== null && seat !== forfeitWinner) continue;
      for (const t of racks[seat] ?? []) {
        if (t.letter === "?") blankResolutions.push({ playerIndex: seat, resolutionType: "REMAINING_ON_RACK" });
      }
    }
  }
  const blankCats: BiggieCategory[] = ["FIRST_BLANK", "SECOND_BLANK"];
  blankResolutions.slice(0, 2).forEach((res, i) => {
    const category = blankCats[i];
    if (category) {
      awarded.set(category, { category, playerIndex: res.playerIndex, resolutionType: res.resolutionType, turn: res.turn });
    }
  });

  // Bingo Biggies: first two turns on which 7 tiles actually landed.
  const bingoCats: BiggieCategory[] = ["FIRST_BINGO", "SECOND_BINGO"];
  let bingoCount = 0;
  for (const turn of turnsAsc) {
    if (bingoCount >= 2) break;
    const tiles = tilesByTurn.get(turn) ?? [];
    if (tiles.length !== 7) continue;
    const mover = movesByTurn.get(turn);
    if (!mover || mover.kind !== "play") continue;
    const category = bingoCats[bingoCount];
    if (category) {
      awarded.set(category, { category, playerIndex: mover.playerIndex, resolutionType: "PLAYED", turn });
    }
    bingoCount += 1;
  }

  // Forfeit: every unresolved category is credited to the opponent.
  if (!opts?.liveOnly && isForfeitEndReason(game.endReason) && (game.winnerIndex === 0 || game.winnerIndex === 1)) {
    const winner = game.winnerIndex;
    for (const category of BIGGIE_CATEGORIES) {
      if (!awarded.has(category)) {
        awarded.set(category, { category, playerIndex: winner, resolutionType: "FORFEIT_RESOLUTION" });
      }
    }
  }

  return {
    awards: [...awarded.values()],
    unresolved: BIGGIE_CATEGORIES.filter((c) => !awarded.has(c)),
  };
}

/** Mid-game preview: only Biggies already secured by a play — never rack-held, never forfeit-swept. */
export function resolveLiveBiggies(game: BiggiesGameLike): { awards: BiggieAward[]; unresolved: BiggieCategory[] } {
  return resolveBiggies(game, { liveOnly: true });
}

/** Per-seat totals (always [seat0, seat1]) for a set of awards. */
export function summarizeBiggies(awards: readonly { playerIndex: 0 | 1 }[]): [number, number] {
  const totals: [number, number] = [0, 0];
  for (const a of awards) totals[a.playerIndex] += 1;
  return totals;
}
