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
