/**
 * Minimal GIF89a encoder for Koala board exports.
 *
 * Uses a fixed 3-3-2 RGB cube (256 colours) so no external dependency or
 * per-frame palette negotiation is needed. Frames are indexed pixel buffers
 * produced by the canvas board renderer.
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
): Uint8Array {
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
  for (const byte of PALETTE) bytes.push(byte);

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
