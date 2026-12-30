/**
 * Minimal GIF89a encoder for Koala board exports.
 *
 * Frames are indexed pixel buffers produced by the canvas board renderer.
 * Colour fidelity comes from an adaptive median-cut palette built from the
 * actual frames (see `buildAdaptivePalette`); the fixed 3-3-2 cube below
 * remains the fallback when no palette is supplied.
 */

const PALETTE_BITS = 8;
const PALETTE_SIZE = 1 << PALETTE_BITS;

function buildPalette(): Uint8Array {
  const table = new Uint8Array(PALETTE_SIZE * 3);
  for (let i = 0; i < PALETTE_SIZE; i++) {
    const r = ((i >> 5) & 0x07) * 36;
    const g = ((i >> 2) & 0x07) * 36;
    const b = (i & 0x03) * 85;
    table[i * 3] = r;
    table[i * 3 + 1] = g;
    table[i * 3 + 2] = b;
  }
  return table;
}

const PALETTE = buildPalette();

/**
 * Build a 256-colour palette (768 bytes, RGB triples) from packed RGB
 * samples (`r<<16 | g<<8 | b`) via median cut. Callers sample the rendered
 * frames sparsely; the returned palette holds the exact flat colours a
 * board render is made of, so exports stay crisp instead of muddy.
 */
export function buildAdaptivePalette(samples: number[], maxColors = 256): Uint8Array {
  const palette = new Uint8Array(maxColors * 3);
  if (samples.length === 0) return palette;
  const boxes: number[][] = [[...samples]];
  const channelStats = (box: number[]) => {
    let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
    for (const p of box) {
      const r = (p >> 16) & 0xff, g = (p >> 8) & 0xff, b = p & 0xff;
      if (r < rMin) rMin = r; if (r > rMax) rMax = r;
      if (g < gMin) gMin = g; if (g > gMax) gMax = g;
      if (b < bMin) bMin = b; if (b > bMax) bMax = b;
    }
    return [
      { shift: 16, range: rMax - rMin },
      { shift: 8, range: gMax - gMin },
      { shift: 0, range: bMax - bMin },
    ];
  };
  while (boxes.length < maxColors) {
    let bestIdx = -1;
    let bestShift = 16;
    let bestRange = 0;
    let bestPop = 0;
    for (let i = 0; i < boxes.length; i++) {
      const stats = channelStats(boxes[i]);
      for (const s of stats) {
        if (s.range > bestRange || (s.range === bestRange && boxes[i].length > bestPop)) {
          bestRange = s.range;
          bestIdx = i;
          bestShift = s.shift;
          bestPop = boxes[i].length;
        }
      }
    }
    if (bestIdx < 0 || bestRange === 0) break;
    const box = boxes[bestIdx];
    box.sort((a, b) => ((a >> bestShift) & 0xff) - ((b >> bestShift) & 0xff));
    const mid = box.length >> 1;
    const lower = box.slice(0, mid);
    const upper = box.slice(mid);
    boxes.splice(bestIdx, 1, lower, upper);
  }
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i];
    let r = 0, g = 0, b = 0;
    for (const p of box) {
      r += (p >> 16) & 0xff; g += (p >> 8) & 0xff; b += p & 0xff;
    }
    const n = Math.max(1, box.length);
    palette[i * 3] = Math.round(r / n);
    palette[i * 3 + 1] = Math.round(g / n);
    palette[i * 3 + 2] = Math.round(b / n);
  }
  return palette;
}

/**
 * Map RGBA pixels to the nearest entries of an adaptive palette. Results
 * are cached on a 15-bit colour key (shared across frames) so the
 * 256-colour search runs once per distinct shade, not per pixel.
 */
export function quantizeFrameAdaptive(
  rgba: Uint8ClampedArray,
  pixelCount: number,
  palette: Uint8Array,
  cache: Map<number, number> = new Map(),
): Uint8Array {
  const out = new Uint8Array(pixelCount);
  const colors = palette.length / 3;
  for (let i = 0; i < pixelCount; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let idx = cache.get(key);
    if (idx === undefined) {
      const cr = ((r >> 3) << 3) + 4;
      const cg = ((g >> 3) << 3) + 4;
      const cb = ((b >> 3) << 3) + 4;
      let best = 0;
      let bestDist = Infinity;
      for (let c = 0; c < colors; c++) {
        const dr = cr - palette[c * 3];
        const dg = cg - palette[c * 3 + 1];
        const db = cb - palette[c * 3 + 2];
        const dist = dr * dr * 30 + dg * dg * 59 + db * db * 11;
        if (dist < bestDist) {
          bestDist = dist;
          best = c;
        }
      }
      cache.set(key, best);
      idx = best;
    }
    out[i] = idx;
  }
  return out;
}

/** Map RGBA pixels to the 3-3-2 cube indices. */
export function quantizeFrame(rgba: Uint8ClampedArray, pixelCount: number): Uint8Array {
  const out = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    const ri = Math.min(7, Math.round(r / 36));
    const gi = Math.min(7, Math.round(g / 36));
    const bi = Math.min(3, Math.round(b / 85));
    out[i] = (ri << 5) | (gi << 2) | bi;
  }
  return out;
}

function lzwEncode(indices: Uint8Array, minCodeSize: number): number[] {
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = endCode + 1;
  let dict = new Map<number, number>();
  const out: number[] = [];
  let cur = 0;
  let curBits = 0;

  const emit = (code: number) => {
    cur |= code << curBits;
    curBits += codeSize;
    while (curBits >= 8) {
      out.push(cur & 0xff);
      cur >>= 8;
      curBits -= 8;
    }
  };

  const reset = () => {
    dict = new Map<number, number>();
    nextCode = endCode + 1;
    codeSize = minCodeSize + 1;
  };

  emit(clearCode);
  reset();

  if (indices.length === 0) {
    emit(endCode);
    if (curBits > 0) out.push(cur & 0xff);
    return out;
  }

  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
      continue;
    }
    emit(prefix);
    if (nextCode < 4096) {
      dict.set(key, nextCode++);
      // Decoders widen their read width when their table reaches 2^codeSize;
      // the encoder dictionary runs one entry ahead, so widen only past it.
      if (nextCode > 1 << codeSize && codeSize < 12) codeSize++;
    } else {
      emit(clearCode);
      reset();
    }
    prefix = k;
  }

  emit(prefix);
  emit(endCode);
  if (curBits > 0) out.push(cur & 0xff);
  return out;
}

function writeU16(target: number[], value: number) {
  target.push(value & 0xff, (value >> 8) & 0xff);
}

function writeSubBlocks(target: number[], data: number[]) {
  let offset = 0;
  while (offset < data.length) {
    const chunk = data.slice(offset, offset + 255);
    target.push(chunk.length);
    for (const byte of chunk) target.push(byte);
    offset += 255;
  }
  target.push(0x00);
}

export interface GifFrame {
  /** Indexed pixels, length = width * height. */
  indices: Uint8Array;
}

export function encodeGif(
  frames: GifFrame[],
  width: number,
  height: number,
  delayCs = 40,
  palette: Uint8Array = PALETTE,
): Uint8Array {
  const table = palette.length === PALETTE_SIZE * 3 ? palette : PALETTE;
  const bytes: number[] = [];

  // Header
  for (const ch of "GIF89a") bytes.push(ch.charCodeAt(0));

  // Logical screen descriptor
  writeU16(bytes, width);
  writeU16(bytes, height);
  bytes.push(0xf7); // global colour table, 256 entries, 8-bit colour
  bytes.push(0x00); // background colour index
  bytes.push(0x00); // pixel aspect ratio

  // Global colour table
  for (const byte of table) bytes.push(byte);

  // Netscape loop extension
  bytes.push(0x21, 0xff, 0x0b);
  for (const ch of "NETSCAPE2.0") bytes.push(ch.charCodeAt(0));
  bytes.push(0x03, 0x01);
  writeU16(bytes, 0); // infinite loop
  bytes.push(0x00);

  for (const frame of frames) {
    // Graphic control extension
    bytes.push(0x21, 0xf9, 0x04, 0x04);
    writeU16(bytes, delayCs);
    bytes.push(0x00, 0x00);

    // Image descriptor
    bytes.push(0x2c);
    writeU16(bytes, 0);
    writeU16(bytes, 0);
    writeU16(bytes, width);
    writeU16(bytes, height);
    bytes.push(0x00);

    // LZW image data
    bytes.push(8);
    const compressed = lzwEncode(frame.indices, 8);
    writeSubBlocks(bytes, compressed);
  }

  bytes.push(0x3b);
  return Uint8Array.from(bytes);
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
