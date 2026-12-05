import type { TilePlacement } from "@/lib/ackee/constants";
import type { BoardMap, MoveLogItem } from "@/server/gameStore";

const LETTER_SCORE_MAP: Record<string, number> = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1,
  J: 8, K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1,
  S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10,
};

interface GcgExportGame {
  id: string;
  dictionary: string;
  minutesPerSide: number;
  overtimeMaxSec?: number;
  playerOne: { name: string; handle: string; score: number };
  playerTwo: { name: string; handle: string; score: number };
  moves: MoveLogItem[];
  endReason?: string;
}

export interface ParsedGcgGame {
  title: string;
  dictionary: "CSW24" | "NWL23";
  playerOne: { handle: string; name: string; score: number };
  playerTwo: { handle: string; name: string; score: number };
  moves: MoveLogItem[];
  endReason: string;
}

function parseGcgCoord(raw: string): { row: number; col: number; isHorizontal: boolean } | null {
  const s = raw.trim().toUpperCase();
  const hMatch = s.match(/^(\d{1,2})([A-O])$/);
  if (hMatch) {
    const row = Number(hMatch[1]) - 1;
    const col = hMatch[2].charCodeAt(0) - 65;
    if (row >= 0 && row < 15 && col >= 0 && col < 15) {
      return { row, col, isHorizontal: true };
    }
  }
  const vMatch = s.match(/^([A-O])(\d{1,2})$/);
  if (vMatch) {
    const col = vMatch[1].charCodeAt(0) - 65;
    const row = Number(vMatch[2]) - 1;
    if (row >= 0 && row < 15 && col >= 0 && col < 15) {
      return { row, col, isHorizontal: false };
    }
  }
  return null;
}

interface ParsedPatternCell {
  letter: string;
  isBlank: boolean;
  throughBoard: boolean;
}

function parseGcgWordPattern(pattern: string): {
  tokens: ParsedPatternCell[];
  cleanWord: string;
  hookedWord: string;
} {
  const tokens: ParsedPatternCell[] = [];
  let inParen = false;
  let cleanWord = "";
  for (const ch of pattern.trim()) {
    if (ch === "(") {
      inParen = true;
      continue;
    }
    if (ch === ")") {
      inParen = false;
      continue;
    }
    if (ch === ".") {
      tokens.push({ letter: "", isBlank: false, throughBoard: true });
      continue;
    }
    if (!/[a-zA-Z]/.test(ch)) continue;
    const upper = ch.toUpperCase();
    cleanWord += upper;
    tokens.push({
      letter: upper,
      isBlank: ch >= "a" && ch <= "z",
      throughBoard: inParen,
    });
  }
  return { tokens, cleanWord, hookedWord: pattern.trim() };
}

/**
 * Parses a standard Quackle / Woogles / Koala `.gcg` transcript into Koala's MoveLogItem sequence
 * with exact board tile coordinates so `/analyze` can replay and analyze every turn.
 */
export function parseGcgToGame(
  rawText: string,
  fallbackDict: "CSW24" | "NWL23" = "CSW24",
): ParsedGcgGame {
  const lines = rawText.split(/\r?\n/);
  let title = "Imported Match";
  let dictionary: "CSW24" | "NWL23" = fallbackDict;
  let p1 = { handle: "p1", name: "Player 1", score: 0 };
  let p2 = { handle: "p2", name: "Player 2", score: 0 };
  let p1Set = false;
  let p2Set = false;
  let endReason = "Imported .gcg";

  const board = new Map<string, { letter: string; isBlank: boolean }>();
  const moves: MoveLogItem[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("#")) {
      const mTitle = line.match(/^#title\s+(.+)$/i);
      if (mTitle) {
        title = mTitle[1].trim();
        continue;
      }
      const mP1 = line.match(/^#player1\s+(\S+)\s+(.+)$/i);
      if (mP1) {
        p1 = { handle: mP1[1].trim(), name: mP1[2].trim(), score: 0 };
        p1Set = true;
        continue;
      }
      const mP2 = line.match(/^#player2\s+(\S+)\s+(.+)$/i);
      if (mP2) {
        p2 = { handle: mP2[1].trim(), name: mP2[2].trim(), score: 0 };
        p2Set = true;
        continue;
      }
      const mNote = line.match(/^#note\s+(.+)$/i);
      if (mNote) {
        const note = mNote[1].trim();
        if (/CSW/i.test(note)) dictionary = "CSW24";
        else if (/NWL|TWL/i.test(note)) dictionary = "NWL23";
        if (/^Result:/i.test(note)) endReason = note.replace(/^Result:\s*/i, "").trim();
        continue;
      }
      if (/^#lexicon\s+/i.test(line)) {
        dictionary = /NWL|TWL/i.test(line) ? "NWL23" : "CSW24";
      }
      continue;
    }

    if (!line.startsWith(">")) continue;
    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;

    const nick = line.slice(1, colonIdx).trim();
    if (!p1Set) {
      p1 = { handle: nick, name: nick, score: 0 };
      p1Set = true;
    } else if (!p2Set && nick.toLowerCase() !== p1.handle.toLowerCase()) {
      p2 = { handle: nick, name: nick, score: 0 };
      p2Set = true;
    }

    const seatIdx: 0 | 1 = nick.toLowerCase() === p1.handle.toLowerCase() ? 0 : 1;
    const rest = line.slice(colonIdx + 1).trim();
    const parts = rest.split(/\s+/);
    if (parts.length < 3) continue;

    const totalScore = Number(parts[parts.length - 1]);
    const points = Number(parts[parts.length - 2]);
    if (!Number.isFinite(totalScore) || !Number.isFinite(points)) continue;

    const middle = parts.slice(0, -2);
    // Determine optional rack token before the move token
    const first = middle[0] ?? "";
    let rackStr = "";
    let moveTokens = middle;
    if (
      middle.length >= 2 &&
      !parseGcgCoord(first) &&
      first !== "-" &&
      first !== "--" &&
      !first.startsWith("-") &&
      !first.startsWith("(")
    ) {
      rackStr = first.toUpperCase();
      moveTokens = middle.slice(1);
    }

    const playerObj = seatIdx === 0 ? p1 : p2;
    const prevScore = playerObj.score;
    playerObj.score = totalScore;

    const head = moveTokens[0] ?? "";
    const pushEntry = (
      entry: Pick<MoveLogItem, "kind" | "coord" | "word" | "hookedWord" | "points"> &
        Partial<MoveLogItem>,
    ) => {
      moves.push({
        turn: moves.length + 1,
        playerIndex: seatIdx,
        playerName: playerObj.name,
        playerHandle: playerObj.handle,
        avatarUrl: "",
        rackStr,
        prevScore,
        totalScore,
        clockSecAfter: 0,
        time: "",
        ...entry,
      });
    };

    // 1. Overtime penalty
    if (head.toLowerCase() === "-overtime" || /^\(time\)$/i.test(head)) {
      pushEntry({ kind: "overtime", coord: "-", word: "Overtime", hookedWord: "Overtime", points });
      continue;
    }

    // 2. Challenged-off removal / phony rollback (`--`) or end-rack bonus (`(LETTERS)`)
    if (head === "--") {
      if (points <= 0) {
        for (let k = moves.length - 1; k >= 0; k--) {
          const prev = moves[k];
          if (prev.kind === "play" && !prev.challenged) {
            prev.challenged = true;
            prev.challengeResult = "upheld";
            for (const tp of prev.tilesPlaced ?? []) {
              board.delete(`${tp.r},${tp.c}`);
            }
            break;
          }
        }
      }
      pushEntry({
        kind: "challenge",
        coord: "-",
        word: points <= 0 ? "Challenge upheld" : "End bonus",
        hookedWord: points <= 0 ? "Challenge upheld" : "End bonus",
        points,
        challengeResult: points <= 0 ? "upheld" : undefined,
      });
      continue;
    }

    if (/^\(challenge/i.test(head)) {
      pushEntry({
        kind: "challenge",
        coord: "-",
        word: "Challenge denied",
        hookedWord: "Challenge denied",
        points,
        challengeResult: "denied",
      });
      continue;
    }

    if (/^\([A-Z?]+\)$/i.test(head)) {
      pushEntry({
        kind: "pass",
        coord: "-",
        word: `Rack ${head}`,
        hookedWord: `Rack ${head}`,
        points,
      });
      continue;
    }

    // 3. Pass (`-`) or Exchange (`-3` or `-AEI`)
    if (head === "-") {
      pushEntry({ kind: "pass", coord: "-", word: "Pass", hookedWord: "Pass", points: 0 });
      continue;
    }

    if (head.startsWith("-")) {
      const token = head.slice(1);
      const count = /^\d+$/.test(token) ? Number(token) : Math.max(1, token.length);
      pushEntry({
        kind: "swap",
        coord: "-",
        word: `Swap ${count}`,
        hookedWord: `Swap ${count}`,
        points: 0,
      });
      continue;
    }

    // 4. Board Play (`<coord> <wordPattern>`)
    const parsedCoord = parseGcgCoord(head);
    const wordPattern = moveTokens[1] ?? "";
    if (!parsedCoord || !wordPattern) continue;

    const { tokens, cleanWord, hookedWord } = parseGcgWordPattern(wordPattern);
    const dr = parsedCoord.isHorizontal ? 0 : 1;
    const dc = parsedCoord.isHorizontal ? 1 : 0;
    const tilesPlaced: TilePlacement[] = [];

    let r = parsedCoord.row;
    let c = parsedCoord.col;
    for (const tok of tokens) {
      if (r < 0 || r >= 15 || c < 0 || c >= 15) break;
      const key = `${r},${c}`;
      const existing = board.get(key);
      if (tok.throughBoard || existing) {
        r += dr;
        c += dc;
        continue;
      }
      board.set(key, { letter: tok.letter, isBlank: tok.isBlank });
      tilesPlaced.push({ r, c, letter: tok.letter, isBlank: tok.isBlank });
      r += dr;
      c += dc;
    }

    pushEntry({
      kind: "play",
      coord: parsedCoord.isHorizontal
        ? `${parsedCoord.row + 1}${String.fromCharCode(65 + parsedCoord.col)}`
        : `${String.fromCharCode(65 + parsedCoord.col)}${parsedCoord.row + 1}`,
      word: cleanWord || hookedWord,
      hookedWord,
      points,
      tilesPlaced,
    });
  }

  return {
    title,
    dictionary,
    playerOne: p1,
    playerTwo: p2,
    moves,
    endReason,
  };
}

/** Build a ClientGameView-compatible BoardMap up to a specific ply of imported moves. */
export function buildBoardAtPly(moves: MoveLogItem[], ply: number): {
  board: BoardMap;
  lastWordKeys: string[];
  p1Score: number;
  p2Score: number;
} {
  const board: BoardMap = {};
  let lastWordKeys: string[] = [];
  let p1Score = 0;
  let p2Score = 0;
  const limit = Math.max(0, Math.min(moves.length, ply));
  for (let i = 0; i < limit; i++) {
    const mv = moves[i];
    if (mv.playerIndex === 0) p1Score = mv.totalScore;
    else p2Score = mv.totalScore;
    if (mv.kind === "play" && !(mv.challenged && mv.challengeResult === "upheld") && mv.tilesPlaced) {
      const keys: string[] = [];
      for (const tp of mv.tilesPlaced) {
        const k = `${tp.r},${tp.c}`;
        board[k] = {
          letter: tp.letter,
          points: tp.isBlank ? 0 : (LETTER_SCORE_MAP[tp.letter.toUpperCase()] ?? 1),
          isBlank: tp.isBlank,
          locked: true,
        };
        keys.push(k);
      }
      lastWordKeys = keys;
    }
  }
  return { board, lastWordKeys, p1Score, p2Score };
}

/** Format a finished or live Koala game into a standard Quackle/Woogles .gcg transcript. */
export function exportGameToGcg(game: GcgExportGame): string {
  const lines: string[] = [
    "#character-encoding UTF-8",
    `#title ${game.playerOne.name} vs ${game.playerTwo.name} on Koala`,
    `#player1 ${game.playerOne.handle || "p1"} ${game.playerOne.name}`,
    `#player2 ${game.playerTwo.handle || "p2"} ${game.playerTwo.name}`,
    `#note Lexicon: ${game.dictionary} · Time: ${game.minutesPerSide}m/${Math.round((game.overtimeMaxSec ?? 300) / 60)}m OT`,
  ];

  for (const m of game.moves) {
    const nick = m.playerIndex === 0 ? game.playerOne.handle || "p1" : game.playerTwo.handle || "p2";
    const rack = m.rackStr || "";
    if (m.kind === "overtime") {
      lines.push(`>${nick}: ${rack} -overtime ${m.points} ${m.totalScore}`);
      continue;
    }
    if (m.kind === "pass") {
      lines.push(`>${nick}: ${rack} - +0 ${m.totalScore}`);
      continue;
    }
    if (m.kind === "swap") {
      const countMatch = m.word.match(/\d+/);
      const swpToken = countMatch ? `-${countMatch[0]}` : "-";
      lines.push(`>${nick}: ${rack} ${swpToken} +0 ${m.totalScore}`);
      continue;
    }
    if (m.kind === "challenge") {
      if (m.challengeResult === "denied" && m.points < 0) {
        lines.push(`>${nick}: ${rack} (challenge) ${m.points} ${m.totalScore}`);
      } else {
        lines.push(`>${nick}: ${rack} -- ${m.points >= 0 ? `+${m.points}` : m.points} ${m.totalScore}`);
      }
      continue;
    }
    if (m.challenged && m.challengeResult === "upheld") {
      lines.push(`>${nick}: ${rack} ${m.coord} ${m.word.replace(/\s*\(Challenged!\)$/i, "")} +0 ${m.totalScore}`);
      lines.push(`>${nick}: ${rack} -- +0 ${m.totalScore}`);
      continue;
    }
    lines.push(
      `>${nick}: ${rack} ${m.coord} ${m.word} +${m.points} ${m.totalScore}`,
    );
  }

  if (game.endReason) {
    lines.push(`#note Result: ${game.endReason}`);
  }
  return `${lines.join("\n")}\n`;
}

export function downloadGcgFile(game: GcgExportGame): void {
  if (typeof window === "undefined") return;
  const content = exportGameToGcg(game);
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `koala-${game.id}.gcg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
