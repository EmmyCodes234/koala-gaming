import { AckeeCandidateMove, formatCoord, TilePlacement } from "./constants";
import type { Board } from "./board";
import type { KwgLexicon } from "./kwg";

export function buildHookedWord(
  board: Board,
  startRow: number,
  startCol: number,
  isHorizontal: boolean,
  length: number,
  tilesPlaced: TilePlacement[],
): string {
  const placedMap = new Map(tilesPlaced.map((p) => [`${p.r},${p.c}`, p]));
  let out = "";
  let inExistingRun = false;

  let r = startRow;
  let c = startCol;
  for (let i = 0; i < length; i++) {
    const p = placedMap.get(`${r},${c}`);
    if (p) {
      if (inExistingRun) {
        out += ")";
        inExistingRun = false;
      }
      out += p.isBlank ? p.letter.toLowerCase() : p.letter;
    } else {
      const existing = board.getTile(r, c);
      const ch = existing ? (existing.isBlank ? existing.letter.toLowerCase() : existing.letter) : "";
      if (!inExistingRun) {
        out += "(";
        inExistingRun = true;
      }
      out += ch;
    }
    if (isHorizontal) c++;
    else r++;
  }
  if (inExistingRun) out += ")";
  return out;
}

export class KwgMoveGenerator {
  private board: Board;
  private kwg: KwgLexicon;
  private foundMoves: AckeeCandidateMove[] = [];
  private seenKeys = new Set<string>();

  constructor(board: Board, kwg: KwgLexicon) {
    this.board = board;
    this.kwg = kwg;
  }

  generateAllMoves(rack: string[]): AckeeCandidateMove[] {
    this.foundMoves = [];
    this.seenKeys.clear();
    this.board.updateCrossChecks(this.kwg);

    const rackCounts = new Uint8Array(27);
    let blankCount = 0;

    for (let i = 0; i < rack.length; i++) {
      const ch = rack[i].toUpperCase();
      if (ch === "?") blankCount++;
      else {
        const code = ch.charCodeAt(0) - 64;
        if (code >= 1 && code <= 26) rackCounts[code]++;
      }
    }

    this.generateDirectionalMoves(true, rackCounts, blankCount);
    if (!this.board.isEmpty) {
      this.generateDirectionalMoves(false, rackCounts, blankCount);
    }

    this.foundMoves.sort((a, b) => b.score - a.score);
    return this.foundMoves;
  }

  private generateDirectionalMoves(
    isHorizontal: boolean,
    rackCounts: Uint8Array,
    blankCount: number,
  ): void {
    const anchors = this.board.getAnchors(isHorizontal);
    for (let i = 0; i < anchors.length; i++) {
      const [anchorR, anchorC] = anchors[i];
      this.traverse(
        anchorR,
        anchorC,
        anchorR,
        anchorC,
        -1,
        this.kwg.gaddagRoot,
        isHorizontal,
        rackCounts,
        blankCount,
        [],
      );
    }
  }

  private checkAccept(
    currR: number,
    currC: number,
    anchorR: number,
    anchorC: number,
    direction: 1 | -1,
    isHorizontal: boolean,
    tilesPlaced: TilePlacement[],
  ): void {
    if (direction === 1) {
      const nextR = isHorizontal ? currR : currR + 1;
      const nextC = isHorizontal ? currC + 1 : currC;
      if (!this.board.hasTile(nextR, nextC)) {
        this.recordMove(anchorR, anchorC, isHorizontal, tilesPlaced);
      }
    } else {
      const prevR = isHorizontal ? currR : currR - 1;
      const prevC = isHorizontal ? currC - 1 : currC;
      const anchorNextR = isHorizontal ? anchorR : anchorR + 1;
      const anchorNextC = isHorizontal ? anchorC + 1 : anchorC;
      if (!this.board.hasTile(prevR, prevC) && !this.board.hasTile(anchorNextR, anchorNextC)) {
        this.recordMove(anchorR, anchorC, isHorizontal, tilesPlaced);
      }
    }
  }

  private traverse(
    currR: number,
    currC: number,
    anchorR: number,
    anchorC: number,
    direction: 1 | -1,
    nodeIdx: number,
    isHorizontal: boolean,
    rackCounts: Uint8Array,
    blankCount: number,
    tilesPlaced: TilePlacement[],
  ): void {
    if (nodeIdx === 0) return;
    if (currR < 0 || currR >= 15 || currC < 0 || currC >= 15) {
      // Walking left/up off the edge of the board: still follow GADDAG separator (0)
      // to extend the word right/down past the anchor.
      if (direction === -1) {
        const sep = this.kwg.getChild(nodeIdx, 0);
        if (sep) {
          const nextR = isHorizontal ? anchorR : anchorR + 1;
          const nextC = isHorizontal ? anchorC + 1 : anchorC;
          this.traverse(
            nextR,
            nextC,
            anchorR,
            anchorC,
            1,
            sep.arc,
            isHorizontal,
            rackCounts,
            blankCount,
            tilesPlaced,
          );
        }
      }
      return;
    }

    const idx = currR * 15 + currC;
    const existing = this.board.grid[idx];

    if (existing) {
      const targetTile = existing.letter.charCodeAt(0) - 64;
      const child = this.kwg.getChild(nodeIdx, targetTile);
      if (child) {
        if (child.accepts && tilesPlaced.length > 0) {
          this.checkAccept(currR, currC, anchorR, anchorC, direction, isHorizontal, tilesPlaced);
        }
        const nextR = isHorizontal ? currR : currR + direction;
        const nextC = isHorizontal ? currC + direction : currC;
        this.traverse(
          nextR,
          nextC,
          anchorR,
          anchorC,
          direction,
          child.arc,
          isHorizontal,
          rackCounts,
          blankCount,
          tilesPlaced,
        );
      }
      return;
    }

    const crossMask = isHorizontal ? this.board.crossChecksH[idx] : this.board.crossChecksV[idx];

    this.kwg.forEachChild(nodeIdx, (tile, accepts, arc) => {
      if (tile === 0 && direction === -1) {
        const nextR = isHorizontal ? anchorR : anchorR + 1;
        const nextC = isHorizontal ? anchorC + 1 : anchorC;
        this.traverse(
          nextR,
          nextC,
          anchorR,
          anchorC,
          1,
          arc,
          isHorizontal,
          rackCounts,
          blankCount,
          tilesPlaced,
        );
        return;
      }

      if (tile >= 1 && tile <= 26) {
        const letterBit = 1 << (tile - 1);
        if ((crossMask & letterBit) === 0) return;

        const letter = String.fromCharCode(64 + tile);

        if (rackCounts[tile] > 0) {
          rackCounts[tile]--;
          tilesPlaced.push({ r: currR, c: currC, letter, isBlank: false });

          if (accepts) {
            this.checkAccept(currR, currC, anchorR, anchorC, direction, isHorizontal, tilesPlaced);
          }

          const nextR = isHorizontal ? currR : currR + direction;
          const nextC = isHorizontal ? currC + direction : currC;
          this.traverse(
            nextR,
            nextC,
            anchorR,
            anchorC,
            direction,
            arc,
            isHorizontal,
            rackCounts,
            blankCount,
            tilesPlaced,
          );

          tilesPlaced.pop();
          rackCounts[tile]++;
        }

        if (blankCount > 0) {
          blankCount--;
          tilesPlaced.push({ r: currR, c: currC, letter, isBlank: true });

          if (accepts) {
            this.checkAccept(currR, currC, anchorR, anchorC, direction, isHorizontal, tilesPlaced);
          }

          const nextR = isHorizontal ? currR : currR + direction;
          const nextC = isHorizontal ? currC + direction : currC;
          this.traverse(
            nextR,
            nextC,
            anchorR,
            anchorC,
            direction,
            arc,
            isHorizontal,
            rackCounts,
            blankCount,
            tilesPlaced,
          );

          tilesPlaced.pop();
          blankCount++;
        }
      }
    });
  }

  private recordMove(
    anchorR: number,
    anchorC: number,
    isHorizontal: boolean,
    tilesPlaced: TilePlacement[],
  ): void {
    if (tilesPlaced.length === 0) return;

    let minR = anchorR;
    let maxR = anchorR;
    let minC = anchorC;
    let maxC = anchorC;
    for (const p of tilesPlaced) {
      if (p.r < minR) minR = p.r;
      if (p.r > maxR) maxR = p.r;
      if (p.c < minC) minC = p.c;
      if (p.c > maxC) maxC = p.c;
    }

    if (isHorizontal) {
      while (minC > 0 && this.board.hasTile(minR, minC - 1)) minC--;
      while (maxC < 14 && this.board.hasTile(minR, maxC + 1)) maxC++;
    } else {
      while (minR > 0 && this.board.hasTile(minR - 1, minC)) minR--;
      while (maxR < 14 && this.board.hasTile(maxR + 1, minC)) maxR++;
    }

    let fullWord = "";
    let r = minR;
    let c = minC;
    const len = isHorizontal ? maxC - minC + 1 : maxR - minR + 1;

    for (let i = 0; i < len; i++) {
      const placed = tilesPlaced.find((p) => p.r === r && p.c === c);
      if (placed) {
        fullWord += placed.letter;
      } else {
        const existing = this.board.getTile(r, c);
        fullWord += existing ? existing.letter : "";
      }
      if (isHorizontal) c++;
      else r++;
    }

    if (fullWord.length < 2) return;

    const blankTag = tilesPlaced
      .filter((p) => p.isBlank)
      .map((p) => `${p.r},${p.c}`)
      .join(";");
    const moveKey = `${minR},${minC},${isHorizontal ? "H" : "V"},${fullWord},${blankTag}`;
    if (this.seenKeys.has(moveKey)) return;
    this.seenKeys.add(moveKey);

    const clonedPlaced = tilesPlaced.map((p) => ({ ...p }));
    const score = this.board.scoreMove({
      startRow: minR,
      startCol: minC,
      isHorizontal,
      word: fullWord,
      tilesPlaced: clonedPlaced,
    });

    const hookedWord = buildHookedWord(this.board, minR, minC, isHorizontal, len, clonedPlaced);

    this.foundMoves.push({
      key: moveKey,
      word: fullWord,
      hookedWord,
      startRow: minR,
      startCol: minC,
      isHorizontal,
      tilesPlaced: clonedPlaced,
      coord: formatCoord(minR, minC, isHorizontal),
      score,
    });
  }
}
