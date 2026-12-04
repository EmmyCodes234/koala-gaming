/**
 * Ackee Slim KWG (Kurnia Word Graph) Driver
 * Pure Uint32Array DAWG + GADDAG traversal for CSW24.kwg & NWL23.kwg.
 */

export class KwgLexicon {
  readonly name: string;
  nodes: Uint32Array | null = null;
  dawgRoot = 0;
  gaddagRoot = 0;

  constructor(name = "CSW24") {
    this.name = name;
  }

  /** Load binary .kwg bytes into a flat Uint32Array view. */
  loadFromBytes(bytes: Uint8Array): this {
    const aligned =
      bytes.byteOffset % 4 === 0
        ? new Uint32Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 4))
        : new Uint32Array(bytes.slice().buffer);

    this.nodes = aligned;
    this.dawgRoot = this.nodes[0] & 0x3fffff;
    this.gaddagRoot = this.nodes[1] & 0x3fffff;
    return this;
  }

  /** Fast exact dictionary lookup via DAWG root. */
  contains(word: string): boolean {
    if (!this.nodes) return false;
    const upper = word.toUpperCase();
    if (upper.length < 2) return false;

    let nodeIdx = this.dawgRoot;

    for (let l = 0; l < upper.length; l++) {
      const targetLetter = upper.charCodeAt(l) - 64; // A=1 .. Z=26
      if (targetLetter < 1 || targetLetter > 26) return false;

      let found = false;
      for (let i = nodeIdx; ; i++) {
        const val = this.nodes[i];
        const tile = val >>> 24;
        const isEnd = (val & 0x400000) !== 0;
        const accepts = (val & 0x800000) !== 0;
        const arc = val & 0x3fffff;

        if (tile === targetLetter) {
          if (l === upper.length - 1) {
            return accepts;
          }
          nodeIdx = arc;
          found = true;
          break;
        }
        if (isEnd) break;
      }

      if (!found || nodeIdx === 0) return false;
    }

    return false;
  }

  forEachChild(
    nodeIdx: number,
    callback: (tile: number, accepts: boolean, arc: number) => void,
  ): void {
    if (!this.nodes || nodeIdx === 0) return;
    for (let i = nodeIdx; ; i++) {
      const val = this.nodes[i];
      const tile = val >>> 24;
      const isEnd = (val & 0x400000) !== 0;
      const accepts = (val & 0x800000) !== 0;
      const arc = val & 0x3fffff;

      callback(tile, accepts, arc);
      if (isEnd) break;
    }
  }

  getChild(nodeIdx: number, targetTile: number): { accepts: boolean; arc: number } | null {
    if (!this.nodes || nodeIdx === 0) return null;
    for (let i = nodeIdx; ; i++) {
      const val = this.nodes[i];
      const tile = val >>> 24;
      const isEnd = (val & 0x400000) !== 0;

      if (tile === targetTile) {
        return {
          accepts: (val & 0x800000) !== 0,
          arc: val & 0x3fffff,
        };
      }
      if (isEnd) break;
    }
    return null;
  }
}
