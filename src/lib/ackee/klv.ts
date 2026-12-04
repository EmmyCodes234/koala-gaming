/**
 * Ackee Slim KLV2 (Kurnia Leave Values) Driver
 * Parses 914,624 precomputed tournament rack leaves in sub-microsecond time.
 */

export class KlvLexicon {
  readonly name: string;
  kwgSize = 0;
  nodes: Uint32Array | null = null;
  wordCounts: Uint32Array | null = null;
  numLeaves = 0;
  leaveValues: Float32Array | null = null;
  isLoaded = false;

  constructor(name = "CSW24") {
    this.name = name;
  }

  loadFromBytes(bytes: Uint8Array): this {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 0;

    this.kwgSize = view.getUint32(offset, true);
    offset += 4;

    this.nodes = new Uint32Array(this.kwgSize);
    for (let i = 0; i < this.kwgSize; i++) {
      this.nodes[i] = view.getUint32(offset, true);
      offset += 4;
    }

    this.numLeaves = view.getUint32(offset, true);
    offset += 4;

    this.leaveValues = new Float32Array(this.numLeaves);
    for (let i = 0; i < this.numLeaves; i++) {
      this.leaveValues[i] = view.getFloat32(offset, true);
      offset += 4;
    }

    this.wordCounts = new Uint32Array(this.kwgSize);
    for (let p = this.kwgSize - 1; p >= 0; p--) {
      this.countWordsAt(p);
    }

    this.isLoaded = true;
    return this;
  }

  private countWordsAt(p: number): number {
    if (!this.nodes || !this.wordCounts || p >= this.kwgSize) return 0;
    if (this.wordCounts[p] !== 0) return this.wordCounts[p];

    const node = this.nodes[p];
    const thisCount = (node & 0x800000) !== 0 ? 1 : 0;
    const nextIdx = node & 0x3fffff;
    const childCount = nextIdx !== 0 ? this.countWordsAt(nextIdx) : 0;
    const isNotEnd = (node & 0x400000) === 0;
    const siblingCount = isNotEnd ? this.countWordsAt(p + 1) : 0;

    const total = thisCount + childCount + siblingCount;
    this.wordCounts[p] = total;
    return total;
  }

  getLeaveEquity(leave: string | string[]): number {
    if (!this.isLoaded || !this.nodes || !this.wordCounts || !this.leaveValues) return 0;
    const leaveChars = Array.isArray(leave) ? leave : leave.split("");
    if (leaveChars.length === 0) return 0;

    const mls: number[] = [];
    for (let i = 0; i < leaveChars.length; i++) {
      const c = leaveChars[i];
      if (c === "?") mls.push(0);
      else {
        const code = c.toUpperCase().charCodeAt(0) - 64;
        if (code >= 1 && code <= 26) mls.push(code);
      }
    }
    mls.sort((a, b) => a - b);

    let nodeIdx = this.nodes[0] & 0x3fffff;
    let wordIdx = 0;

    for (let i = 0; i < mls.length; i++) {
      const targetMl = mls[i];
      let found = false;

      while (nodeIdx !== 0) {
        const node = this.nodes[nodeIdx];
        const tile = node >>> 24;

        if (tile === targetMl) {
          found = true;
          break;
        }
        if ((node & 0x400000) !== 0) break;

        wordIdx += this.wordCounts[nodeIdx] - this.wordCounts[nodeIdx + 1];
        nodeIdx++;
      }

      if (!found) return 0;
      if (i === mls.length - 1) return this.leaveValues[wordIdx] ?? 0;

      wordIdx += 1;
      nodeIdx = this.nodes[nodeIdx] & 0x3fffff;
      if (nodeIdx === 0) return 0;
    }

    return 0;
  }
}
