// Shared inline-analyzer types and replay helpers (web PlayerRoomClient /
// WatchRoomClient parity). Analysis runs inside the game/watch room instead
// of navigating to a separate screen.
import { LETTER_SCORES } from '@/lib/gcg';

export type AnalysisTilePlacement = { r: number; c: number; letter: string; isBlank?: boolean };

export interface AnalysisCandidate {
  rank: number;
  coord: string;
  word: string;
  hookedWord: string;
  score: number;
  leave: string;
  leaveEquity: number;
  totalEquity: number;
  tilesPlaced: AnalysisTilePlacement[];
  isBingo: boolean;
  winPct?: number;
  simSpread?: number;
  spreadStdev?: number;
  bingoPct?: number;
  endgameWdl?: 'W' | 'D' | 'L';
  endgameSpread?: number;
  endgameLine?: string[];
}

export interface AnalysisResult {
  candidates: AnalysisCandidate[];
  simIterations?: number;
  endgameSolved?: boolean;
}

export interface AnalyzedMove {
  coord?: string;
  word?: string;
  hookedWord?: string;
  points: number;
  kind: string;
  playerIndex: 0 | 1;
  totalScore: number;
  tilesPlaced?: AnalysisTilePlacement[];
  challenged?: boolean;
  challengeResult?: string;
  rackStr?: string;
  p1ScoreAfter?: number;
  p2ScoreAfter?: number;
  p1RackAfter?: string;
  p2RackAfter?: string;
  bagLettersAfter?: string[];
}

export type AnalyzerGameLike = {
  moves: AnalyzedMove[];
  playerOne: { rack: Array<{ id: string; letter: string; points: number }>; score: number };
  playerTwo: { rack: Array<{ id: string; letter: string; points: number }>; score: number };
  turnIndex: 0 | 1;
  initialP1Rack?: string;
  initialP2Rack?: string;
  unseenLetters?: string[];
};

export type RackLikeTile = { id: string; letter: string; points: number };
export type ReplayBoardTile = { letter: string; points: number; isBlank?: boolean; locked: boolean; turnPlayed?: number };

export function rackStrToAnalysisTiles(rackStr: string | undefined, prefix = 'replay'): RackLikeTile[] {
  if (!rackStr) return [];
  return rackStr.split('').map((ch, idx) => ({
    id: `${prefix}_${idx}_${ch}`,
    letter: ch,
    points: ch === '?' ? 0 : (LETTER_SCORES[ch] ?? 0),
  }));
}

/** Build the board/score/rack snapshot at a given ply for the play room. */
export function buildGameRoomReplay(game: AnalyzerGameLike, ply: number) {
  const viewPly = Math.max(0, Math.min(ply, game.moves.length));
  const board: Record<string, ReplayBoardTile> = {};
  let lastWordKeys: string[] = [];
  let p1Score = 0;
  let p2Score = 0;
  for (let i = 0; i < viewPly; i++) {
    const mv = game.moves[i];
    if (mv.kind === 'play' && !(mv.challenged && mv.challengeResult === 'upheld')) {
      const keys: string[] = [];
      for (const tp of mv.tilesPlaced ?? []) {
        const k = `${tp.r},${tp.c}`;
        board[k] = {
          letter: tp.letter,
          points: tp.isBlank ? 0 : (LETTER_SCORES[tp.letter.toUpperCase()] ?? 0),
          isBlank: tp.isBlank,
          locked: true,
          turnPlayed: i + 1,
        };
        keys.push(k);
      }
      if (i === viewPly - 1) lastWordKeys = keys;
    }
    if (typeof mv.p1ScoreAfter === 'number') p1Score = mv.p1ScoreAfter;
    else if (mv.playerIndex === 0) p1Score = mv.totalScore;
    if (typeof mv.p2ScoreAfter === 'number') p2Score = mv.p2ScoreAfter;
    else if (mv.playerIndex === 1) p2Score = mv.totalScore;
  }
  const mvAtPrev = viewPly > 0 ? game.moves[viewPly - 1] : null;
  const mvNext = game.moves[viewPly];
  const activeSeat: 0 | 1 = mvNext ? mvNext.playerIndex : game.turnIndex;
  const firstP1Rack = game.initialP1Rack || game.moves.find((m) => m.playerIndex === 0)?.rackStr || '';
  const firstP2Rack = game.initialP2Rack || game.moves.find((m) => m.playerIndex === 1)?.rackStr || '';
  const rawRack =
    mvNext?.rackStr ||
    (viewPly === 0
      ? activeSeat === 0 ? firstP1Rack : firstP2Rack
      : activeSeat === 0 ? mvAtPrev?.p1RackAfter : mvAtPrev?.p2RackAfter) ||
    '';
  return {
    ply: viewPly,
    board,
    lastWordKeys,
    p1Score,
    p2Score,
    activeSeat,
    bagLetters: mvAtPrev?.bagLettersAfter ?? game.unseenLetters ?? [],
    rackTiles: rackStrToAnalysisTiles(rawRack, `replay_${viewPly}`) as RackLikeTile[],
  };
}

/** Watch view snapshot at a ply (both racks, scores, board and bag). */
export function buildWatchReplay(
  game: AnalyzerGameLike,
  ply: number | null,
  liveLastWordKeys: string[] = [],
) {
  const total = game.moves.length;
  if (ply === null || ply >= total) {
    return {
      isHistorical: false,
      ply: total,
      board: undefined as Record<string, ReplayBoardTile> | undefined,
      lastWordKeys: liveLastWordKeys,
      p1Score: game.playerOne.score,
      p2Score: game.playerTwo.score,
      p1Rack: game.playerOne.rack,
      p2Rack: game.playerTwo.rack,
      bagLetters: game.unseenLetters ?? [],
      activeSeat: game.turnIndex,
    };
  }
  const viewPly = Math.max(0, Math.min(ply, total));
  const board: Record<string, ReplayBoardTile> = {};
  let lastWordKeys: string[] = [];
  let p1Score = 0;
  let p2Score = 0;
  for (let i = 0; i < viewPly; i++) {
    const mv = game.moves[i];
    if (mv.kind === 'play' && !(mv.challenged && mv.challengeResult === 'upheld')) {
      const keys: string[] = [];
      for (const tp of mv.tilesPlaced ?? []) {
        const k = `${tp.r},${tp.c}`;
        board[k] = {
          letter: tp.letter,
          points: tp.isBlank ? 0 : (LETTER_SCORES[tp.letter.toUpperCase()] ?? 0),
          isBlank: tp.isBlank,
          locked: true,
          turnPlayed: i + 1,
        };
        keys.push(k);
      }
      if (i === viewPly - 1) lastWordKeys = keys;
    }
    if (typeof mv.p1ScoreAfter === 'number') p1Score = mv.p1ScoreAfter;
    else if (mv.playerIndex === 0) p1Score = mv.totalScore;
    if (typeof mv.p2ScoreAfter === 'number') p2Score = mv.p2ScoreAfter;
    else if (mv.playerIndex === 1) p2Score = mv.totalScore;
  }
  const mvAtPrev = viewPly > 0 ? game.moves[viewPly - 1] : null;
  const mvNext = game.moves[viewPly];
  const firstP1Rack = game.initialP1Rack || game.moves.find((m) => m.playerIndex === 0)?.rackStr || '';
  const firstP2Rack = game.initialP2Rack || game.moves.find((m) => m.playerIndex === 1)?.rackStr || '';
  const p1Rack =
    viewPly === 0
      ? rackStrToAnalysisTiles(firstP1Rack, 'h1')
      : mvAtPrev?.p1RackAfter !== undefined
        ? rackStrToAnalysisTiles(mvAtPrev.p1RackAfter, 'h1')
        : mvNext?.playerIndex === 0 && mvNext.rackStr
          ? rackStrToAnalysisTiles(mvNext.rackStr, 'h1')
          : game.playerOne.rack;
  const p2Rack =
    viewPly === 0
      ? rackStrToAnalysisTiles(firstP2Rack, 'h2')
      : mvAtPrev?.p2RackAfter !== undefined
        ? rackStrToAnalysisTiles(mvAtPrev.p2RackAfter, 'h2')
        : mvNext?.playerIndex === 1 && mvNext.rackStr
          ? rackStrToAnalysisTiles(mvNext.rackStr, 'h2')
          : game.playerTwo.rack;
  return {
    isHistorical: true,
    ply: viewPly,
    board,
    lastWordKeys,
    p1Score,
    p2Score,
    p1Rack,
    p2Rack,
    bagLetters: mvAtPrev?.bagLettersAfter ?? game.unseenLetters ?? [],
    activeSeat: mvNext ? mvNext.playerIndex : game.turnIndex,
  };
}

export function sameCandidatePlay(
  cand: AnalysisCandidate,
  played: { coord?: string; word?: string; hookedWord?: string; points: number; kind: string; tilesPlaced?: AnalysisTilePlacement[] } | null,
): boolean {
  if (!played || played.kind !== 'play') return false;
  const playedWord = (played.word || played.hookedWord || '').toUpperCase();
  if (cand.coord === played.coord && cand.word.toUpperCase() === playedWord && cand.score === played.points) {
    return true;
  }
  if (played.tilesPlaced && played.tilesPlaced.length === cand.tilesPlaced.length && played.tilesPlaced.length > 0) {
    const a = new Set(cand.tilesPlaced.map((t) => `${t.r},${t.c},${t.letter.toUpperCase()},${t.isBlank ? 1 : 0}`));
    return played.tilesPlaced.every((t) => a.has(`${t.r},${t.c},${t.letter.toUpperCase()},${t.isBlank ? 1 : 0}`));
  }
  return false;
}
