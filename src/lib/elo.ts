export const DEFAULT_RATING = 1500;
export const DEFAULT_FORGE_RATING = 1200;
export const RATING_K_FACTOR = 24;
export const FORGE_K_FACTOR = 28;
export const FORGE_RATING_MIN = 800;
export const FORGE_RATING_MAX = 2400;

/** Standard Elo expectation for `rating` against `opponent`. */
export function expectedScore(rating: number, opponent: number): number {
  return 1 / (1 + Math.pow(10, (opponent - rating) / 400));
}

export function eloDelta(
  rating: number,
  opponent: number,
  score: 0 | 0.5 | 1,
  kFactor: number,
): number {
  return Math.round(kFactor * (score - expectedScore(rating, opponent)));
}

/**
 * Replacement Elo deltas when crew corrects a finished rated game. The
 * corrected outcome's deltas (zero for void/forfeit, and for games with no
 * tile plays) are computed from the pre-game ratings, then netted against
 * the deltas currently recorded so repeated corrections stay correct.
 */
export function correctedGameEloDeltas(input: {
  p1Before: number;
  p2Before: number;
  currentDelta1: number;
  currentDelta2: number;
  hasPlays: boolean;
  outcome: { kind: "void" | "forfeit" } | { kind: "amend"; winnerSeat: 0 | 1 | "draw" };
}): { targetDelta1: number; targetDelta2: number; net1: number; net2: number } {
  const clampedDelta = (before: number, raw: number) =>
    Math.max(800, Math.min(2800, Math.round(before + raw))) - before;

  let targetDelta1 = 0;
  let targetDelta2 = 0;
  if (input.outcome.kind === "amend" && input.hasPlays) {
    const score1: 0 | 0.5 | 1 =
      input.outcome.winnerSeat === 0 ? 1 : input.outcome.winnerSeat === 1 ? 0 : 0.5;
    const score2: 0 | 0.5 | 1 =
      input.outcome.winnerSeat === 1 ? 1 : input.outcome.winnerSeat === 0 ? 0 : 0.5;
    targetDelta1 = clampedDelta(
      input.p1Before,
      eloDelta(input.p1Before, input.p2Before, score1, RATING_K_FACTOR),
    );
    targetDelta2 = clampedDelta(
      input.p2Before,
      eloDelta(input.p2Before, input.p1Before, score2, RATING_K_FACTOR),
    );
  }

  return {
    targetDelta1,
    targetDelta2,
    net1: targetDelta1 - input.currentDelta1,
    net2: targetDelta2 - input.currentDelta2,
  };
}

export function forgePuzzleRating(stars: number): number {
  return 1050 + Math.max(1, Math.min(5, Math.floor(stars))) * 190;
}

export function clampForgeRating(rating: number): number {
  return Math.max(FORGE_RATING_MIN, Math.min(FORGE_RATING_MAX, Math.round(rating)));
}

export function forgeRatingAfter(currentRating: number, stars: number, won: boolean): number {
  return clampForgeRating(
    currentRating + eloDelta(currentRating, forgePuzzleRating(stars), won ? 1 : 0, FORGE_K_FACTOR),
  );
}
