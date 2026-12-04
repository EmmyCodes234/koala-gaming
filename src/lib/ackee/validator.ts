import {
  BINGO_BONUS,
  formatCoord,
  LETTER_SCORES,
  MULTIPLIER_GRID,
  SQ_2L,
  SQ_2W,
  SQ_3L,
  SQ_3W,
  SQ_START,
  TilePlacement,
} from "./constants";
import type { Board } from "./board";
import type { KwgLexicon } from "./kwg";
import { buildHookedWord } from "./movegen";

export type WordFormed = { word: string; isMain: boolean; score: number };

export type MoveValidationResult =
  | {
      ok: true;
      coord: string;
      word: string;
      hookedWord: string;
      wordsFormed: WordFormed[];
      invalidWords: string[];
      isPhony: boolean;
      score: number;
      tilesPlaced: TilePlacement[];
    }
  | {
      ok: false;
      reason: string;
    };

export function validateHumanPlacement(
  board: Board,
  kwg: KwgLexicon,
  rawPlacements: TilePlacement[],
  playerRack: string[],
): MoveValidationResult {
  if (!Array.isArray(rawPlacements) || rawPlacements.length === 0) {
    return { ok: false, reason: "Place at least one tile on the board." };
  }
  if (rawPlacements.length > 7) {
    return { ok: false, reason: "Cannot place more than 7 tiles." };
  }

  for (const p of rawPlacements) {
    if (!p || typeof p !== "object") return { ok: false, reason: "Invalid tile placement." };
    if (!Number.isInteger(p.r) || !Number.isInteger(p.c)) {
      return { ok: false, reason: "Tile coordinates must be integers." };
    }
    if (typeof p.letter !== "string" || p.letter.length !== 1) {
      return { ok: false, reason: "Tile letter must be a single character." };
    }
  }

  const tilesPlaced = rawPlacements.map((p) => ({
    r: p.r,
    c: p.c,
    letter: p.letter.toUpperCase(),
    isBlank: !!p.isBlank,
  }));

  // 1. Check rack ownership (each placed tile matches rack letter or '?')
  // A blank must carry a single A-Z letter; it scores zero.
  for (const t of tilesPlaced) {
    if (t.isBlank && !(t.letter >= "A" && t.letter <= "Z")) {
      return { ok: false, reason: "A blank must represent a single letter A-Z." };
    }
    if (!(t.letter >= "A" && t.letter <= "Z") && t.letter !== "?") {
      return { ok: false, reason: `Invalid tile letter "${t.letter}".` };
    }
  }
  const rackCopy = [...playerRack];
  for (const t of tilesPlaced) {
    const target = t.isBlank ? "?" : t.letter;
    const idx = rackCopy.indexOf(target);
    if (idx !== -1) {
      rackCopy.splice(idx, 1);
    } else {
      const bIdx = rackCopy.indexOf("?");
      if (bIdx !== -1) {
        rackCopy.splice(bIdx, 1);
        t.isBlank = true;
      } else {
        return { ok: false, reason: `Tile "${t.letter}" is not on your rack.` };
      }
    }
  }

  // 2. Check bounds, duplicates, and empty squares
  const seenPos = new Set<string>();
  for (const t of tilesPlaced) {
    if (!Number.isInteger(t.r) || !Number.isInteger(t.c) || t.r < 0 || t.r >= 15 || t.c < 0 || t.c >= 15) {
      return { ok: false, reason: "All tiles must be inside the 15×15 board." };
    }
    const pk = `${t.r},${t.c}`;
    if (seenPos.has(pk)) {
      return { ok: false, reason: "Duplicate tile square detected." };
    }
    seenPos.add(pk);
    if (board.hasTile(t.r, t.c)) {
      return { ok: false, reason: "Cannot place a tile on an occupied square." };
    }
  }

  // 3. Check straight line alignment
  const allSameRow = tilesPlaced.every((t) => t.r === tilesPlaced[0].r);
  const allSameCol = tilesPlaced.every((t) => t.c === tilesPlaced[0].c);
  if (!allSameRow && !allSameCol) {
    return { ok: false, reason: "Tiles must lie in a single straight row or column." };
  }

  let isH = allSameRow;
  if (tilesPlaced.length === 1) {
    const { r, c } = tilesPlaced[0];
    const hasH = board.hasTile(r, c - 1) || board.hasTile(r, c + 1);
    const hasV = board.hasTile(r - 1, c) || board.hasTile(r + 1, c);
    isH = hasH || !hasV;
  }

  tilesPlaced.sort((a, b) => (isH ? a.c - b.c : a.r - b.r));

  const fixed = isH ? tilesPlaced[0].r : tilesPlaced[0].c;
  const minVar = isH ? tilesPlaced[0].c : tilesPlaced[0].r;
  const maxVar = isH
    ? tilesPlaced[tilesPlaced.length - 1].c
    : tilesPlaced[tilesPlaced.length - 1].r;

  let startVar = minVar;
  let endVar = maxVar;

  if (isH) {
    while (startVar > 0 && board.hasTile(fixed, startVar - 1)) startVar--;
    while (endVar < 14 && board.hasTile(fixed, endVar + 1)) endVar++;
  } else {
    while (startVar > 0 && board.hasTile(startVar - 1, fixed)) startVar--;
    while (endVar < 14 && board.hasTile(endVar + 1, fixed)) endVar++;
  }

  // Verify zero gaps
  for (let v = startVar; v <= endVar; v++) {
    const r = isH ? fixed : v;
    const c = isH ? v : fixed;
    if (!seenPos.has(`${r},${c}`) && !board.hasTile(r, c)) {
      return { ok: false, reason: "No gaps allowed between placed tiles." };
    }
  }

  // 4. First play / connectivity rule
  if (board.isEmpty) {
    if (!seenPos.has("7,7")) {
      return { ok: false, reason: "First word must cover the center star (H8)." };
    }
    if (endVar - startVar < 1) {
      return { ok: false, reason: "First play must be at least 2 letters long." };
    }
  } else {
    let connected = startVar < minVar || endVar > maxVar;
    if (!connected) {
      for (const t of tilesPlaced) {
        if (
          board.hasTile(t.r - 1, t.c) ||
          board.hasTile(t.r + 1, t.c) ||
          board.hasTile(t.r, t.c - 1) ||
          board.hasTile(t.r, t.c + 1)
        ) {
          connected = true;
          break;
        }
      }
    }
    if (!connected) {
      return { ok: false, reason: "Word must connect to existing tiles on the board." };
    }
  }

  // 5. Score main word and perpendicular cross-words + check lexicon
  const wordsFormed: WordFormed[] = [];
  const invalidWords: string[] = [];
  let totalScore = 0;

  let mainWord = "";
  let mainWordScore = 0;
  let mainWordMult = 1;

  for (let v = startVar; v <= endVar; v++) {
    const r = isH ? fixed : v;
    const c = isH ? v : fixed;
    const newly = tilesPlaced.find((t) => t.r === r && t.c === c);

    if (newly) {
      let ls = newly.isBlank ? 0 : (LETTER_SCORES[newly.letter] ?? 0);
      const mult = MULTIPLIER_GRID[r * 15 + c];
      if (mult === SQ_2L) ls *= 2;
      else if (mult === SQ_3L) ls *= 3;
      else if (mult === SQ_2W || mult === SQ_START) mainWordMult *= 2;
      else if (mult === SQ_3W) mainWordMult *= 3;
      mainWord += newly.letter;
      mainWordScore += ls;
    } else {
      const existing = board.getTile(r, c)!;
      mainWord += existing.letter;
      mainWordScore += existing.isBlank ? 0 : existing.score;
    }
  }

  mainWordScore *= mainWordMult;
  if (mainWord.length >= 2) {
    wordsFormed.push({ word: mainWord, isMain: true, score: mainWordScore });
    if (!kwg.contains(mainWord)) invalidWords.push(mainWord);
    totalScore += mainWordScore;
  }

  for (const t of tilesPlaced) {
    let crossStart = isH ? t.r : t.c;
    let crossEnd = isH ? t.r : t.c;

    if (isH) {
      while (crossStart > 0 && board.hasTile(crossStart - 1, t.c)) crossStart--;
      while (crossEnd < 14 && board.hasTile(crossEnd + 1, t.c)) crossEnd++;
    } else {
      while (crossStart > 0 && board.hasTile(t.r, crossStart - 1)) crossStart--;
      while (crossEnd < 14 && board.hasTile(t.r, crossEnd + 1)) crossEnd++;
    }

    if (crossEnd > crossStart) {
      let cw = "";
      let cwScore = 0;
      let cwMult = 1;

      for (let cv = crossStart; cv <= crossEnd; cv++) {
        const cr = isH ? cv : t.r;
        const cc = isH ? t.c : cv;

        if (cr === t.r && cc === t.c) {
          let ls = t.isBlank ? 0 : (LETTER_SCORES[t.letter] ?? 0);
          const mult = MULTIPLIER_GRID[cr * 15 + cc];
          if (mult === SQ_2L) ls *= 2;
          else if (mult === SQ_3L) ls *= 3;
          else if (mult === SQ_2W || mult === SQ_START) cwMult *= 2;
          else if (mult === SQ_3W) cwMult *= 3;
          cw += t.letter;
          cwScore += ls;
        } else {
          const ex = board.getTile(cr, cc)!;
          cw += ex.letter;
          cwScore += ex.isBlank ? 0 : ex.score;
        }
      }

      cwScore *= cwMult;
      wordsFormed.push({ word: cw, isMain: false, score: cwScore });
      if (!kwg.contains(cw)) invalidWords.push(cw);
      totalScore += cwScore;
    }
  }

  if (tilesPlaced.length === 7) {
    totalScore += BINGO_BONUS;
  }

  const startRow = isH ? fixed : startVar;
  const startCol = isH ? startVar : fixed;
  const len = endVar - startVar + 1;
  const coord = formatCoord(startRow, startCol, isH);
  const hookedWord = buildHookedWord(board, startRow, startCol, isH, len, tilesPlaced);

  return {
    ok: true,
    coord,
    word: mainWord,
    hookedWord,
    wordsFormed,
    invalidWords,
    isPhony: invalidWords.length > 0,
    score: totalScore,
    tilesPlaced,
  };
}
