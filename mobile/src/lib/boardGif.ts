// HD board GIF export matching web src/lib/boardGif.ts. The heavy pixel work
// runs in a hidden WebView canvas (same engine as the web) using the exact
// web draw/palette/GIF encoder algorithms; the result is posted back in base64
// chunks and handed to the native share sheet.
import { LETTER_SCORES } from '@/lib/gcg';
import { saveAndShareBase64File } from '@/lib/shareFile';

export interface BoardGifPlayer {
  handle?: string | null;
  name?: string | null;
}

export interface BoardGifResult {
  bytes: Uint8Array;
  width: number;
  height: number;
  frameCount: number;
}

export function buildBoardGifHtml(
  moves: unknown[],
  playerOne: BoardGifPlayer,
  playerTwo: BoardGifPlayer,
): string {
  const payload = JSON.stringify({
    moves,
    players: [playerOne, playerTwo],
    letterScores: LETTER_SCORES,
  }).replace(/</g, '\\u003c');

  const script = `
(function () {
  const payload = window.__PAYLOAD__;
  const moves = payload.moves || [];
  const players = payload.players || [{}, {}];
  const LETTER_SCORES = payload.letterScores || {};
  const W = 720;
  const H = 900;
  const BOARD_SIZE = 648;
  const BOARD_X = (W - BOARD_SIZE) / 2;
  const BOARD_Y = 150;
  const MAX_FRAMES = 48;
  const TARGET_SAMPLES = 90000;
  function post(msg) { window.ReactNativeWebView.postMessage(JSON.stringify(msg)); }

  const BONUS_MAP = {};
  function addSymmetry(coords, type) {
    for (const rc of coords) {
      const r = rc[0], c = rc[1];
      for (const s of [[r,c],[r,14-c],[14-r,c],[14-r,14-c]]) BONUS_MAP[s[0] + ',' + s[1]] = type;
    }
  }
  addSymmetry([[0,0],[0,7],[7,0]], 'TW');
  addSymmetry([[1,1],[2,2],[3,3],[4,4]], 'DW');
  addSymmetry([[1,5],[5,1],[5,5]], 'TL');
  addSymmetry([[0,3],[2,6],[3,0],[3,7],[6,2],[6,6],[7,3]], 'DL');

  const COLORS = {
    frame: '#463829', grid: '#2b2620', empty: '#d8c9a5',
    tw: '#c0402f', dw: '#e08b7c', tl: '#3a74a6', dl: '#8fb6d6', star: '#c0402f',
    tile: '#f3e4c6', tileBlank: '#e7d9ba', tileBorder: '#c9b48a', tileBlankBorder: '#a68f63',
    tileText: '#241a0f', tileBlankText: '#7d6c4f', tilePoints: '#5a4a34', lastMove: '#f5b800'
  };
  function roundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.arcTo(x + w, y, x + w, y + rad, rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
    ctx.lineTo(x + rad, y + h);
    ctx.arcTo(x, y + h, x, y + h - rad, rad);
    ctx.lineTo(x, y + rad);
    ctx.arcTo(x, y, x + rad, y, rad);
    ctx.closePath();
  }
  function drawBoard(ctx, board, size, lastWordKeys, origin) {
    const cell = size / 15;
    const lastSet = new Set(lastWordKeys || []);
    const ox = origin.x, oy = origin.y;
    ctx.clearRect(ox, oy, size, size);
    ctx.fillStyle = COLORS.frame;
    ctx.fillRect(ox, oy, size, size);
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const key = r + ',' + c;
        const x = ox + c * cell;
        const y = oy + r * cell;
        const bonus = BONUS_MAP[key] || null;
        let bg = COLORS.empty;
        if (bonus === 'TW' || bonus === 'STAR') bg = COLORS.tw;
        else if (bonus === 'DW') bg = COLORS.dw;
        else if (bonus === 'TL') bg = COLORS.tl;
        else if (bonus === 'DL') bg = COLORS.dl;
        ctx.fillStyle = bg;
        ctx.fillRect(x, y, cell, cell);
        ctx.strokeStyle = 'rgba(0,0,0,0.18)';
        ctx.lineWidth = Math.max(1, size / 900);
        ctx.strokeRect(x, y, cell, cell);
        const tile = board[key];
        if (tile) {
          const pad = cell * 0.06;
          const tx = x + pad, ty = y + pad, tw = cell - pad * 2;
          const isBlank = !!tile.isBlank;
          const isLast = lastSet.has(key);
          const radius = Math.min(cell * 0.14, tw / 2);
          ctx.fillStyle = isLast ? COLORS.lastMove : isBlank ? COLORS.tileBlank : COLORS.tile;
          roundedRectPath(ctx, tx, ty, tw, tw, radius);
          ctx.fill();
          ctx.strokeStyle = isBlank ? COLORS.tileBlankBorder : COLORS.tileBorder;
          ctx.lineWidth = Math.max(1, size / 1000);
          if (isBlank) ctx.setLineDash([cell * 0.14, cell * 0.09]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          roundedRectPath(ctx, tx + tw * 0.08, ty + tw * 0.06, tw * 0.84, tw * 0.3, radius * 0.7);
          ctx.fill();
          ctx.fillStyle = isBlank ? COLORS.tileBlankText : COLORS.tileText;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (isBlank) {
            const raw = String(tile.letter || '').toUpperCase();
            const letter = /^[A-Z]$/.test(raw) ? raw : '?';
            ctx.font = 'italic 600 ' + Math.round(cell * 0.5) + 'px Georgia, serif';
            ctx.fillText(letter, x + cell / 2, y + cell / 2 + cell * 0.02);
          } else {
            ctx.font = '700 ' + Math.round(cell * 0.52) + 'px Arial, sans-serif';
            ctx.fillText(tile.letter, x + cell / 2, y + cell / 2);
          }
          const pts = isBlank ? 0 : (tile.points || LETTER_SCORES[tile.letter] || 0);
          ctx.fillStyle = COLORS.tilePoints;
          ctx.font = '700 ' + Math.round(cell * 0.2) + 'px Arial, sans-serif';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'bottom';
          ctx.fillText(String(pts), x + cell - pad * 1.5, y + cell - pad * 1.2);
        } else if (bonus) {
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.font = '700 ' + Math.round(cell * 0.22) + 'px Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const label = bonus === 'STAR' ? '\\u2605' : bonus === 'TW' ? '3W' : bonus === 'DW' ? '2W' : bonus === 'TL' ? '3L' : '2L';
          ctx.fillText(label, x + cell / 2, y + cell / 2);
        }
      }
    }
  }
  function buildBoardAtPly(ply) {
    const board = {};
    let lastWordKeys = [];
    let p1Score = 0, p2Score = 0;
    const limit = Math.max(0, Math.min(moves.length, ply));
    for (let i = 0; i < limit; i++) {
      const mv = moves[i];
      if (mv.playerIndex === 0) p1Score = mv.totalScore;
      else p2Score = mv.totalScore;
      if (mv.kind === 'play' && !(mv.challenged && mv.challengeResult === 'upheld') && mv.tilesPlaced) {
        const keys = [];
        for (const tp of mv.tilesPlaced) {
          const k = tp.r + ',' + tp.c;
          board[k] = {
            letter: tp.letter,
            points: tp.isBlank ? 0 : (LETTER_SCORES[String(tp.letter).toUpperCase()] || 0),
            isBlank: tp.isBlank, locked: true
          };
          keys.push(k);
        }
        lastWordKeys = keys;
      }
    }
    return { board: board, lastWordKeys: lastWordKeys, p1Score: p1Score, p2Score: p2Score };
  }
  function playerLabel(player, index) {
    const handle = String((player && player.handle) || '').trim().replace(/^@/, '');
    if (handle) return '@' + handle;
    const fromMove = moves.find(function (m) { return m.playerIndex === index; });
    if (fromMove && fromMove.playerHandle) return '@' + String(fromMove.playerHandle).replace(/^@/, '');
    const name = String((player && player.name) || '').trim();
    return name || ('Player ' + (index + 1));
  }
  function lastMoveCaption(mv) {
    if (!mv) return 'Opening position';
    const idx = mv.playerIndex === 1 ? 1 : 0;
    const who = playerLabel(players[idx], idx);
    if (mv.kind === 'play') {
      const word = String(mv.word || mv.hookedWord || (mv.wordsFormed || []).join(' / ')).trim();
      return word ? (who + ' \\u00b7 ' + word + ' +' + mv.points) : (who + ' \\u00b7 +' + mv.points);
    }
    if (mv.kind === 'pass') return who + ' \\u00b7 pass';
    if (mv.kind === 'swap') return who + ' \\u00b7 exchange';
    if (mv.kind === 'challenge') return who + ' \\u00b7 challenge ' + (mv.challengeResult === 'upheld' ? 'upheld' : 'denied');
    if (mv.kind === 'overtime') return who + ' \\u00b7 overtime';
    return who;
  }
  function fitFontSize(ctx, text, maxWidth, startPx, style) {
    let px = startPx;
    const fontFor = function (n) { return style + ' ' + n + 'px Arial, sans-serif'; };
    ctx.font = fontFor(px);
    while (px > 12 && ctx.measureText(text).width > maxWidth) {
      px -= 2;
      ctx.font = fontFor(px);
    }
    return px;
  }
  function drawFrame(ctx, frame, labels) {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0e4a34');
    bg.addColorStop(1, '#07271b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const padX = 36;
    const halfW = (W - padX * 2 - 64) / 2;
    const leader = frame.p1Score === frame.p2Score ? null : frame.p1Score > frame.p2Score ? 0 : 1;
    const sides = [
      { index: 0, label: labels[0], score: frame.p1Score, align: 'left', x: padX },
      { index: 1, label: labels[1], score: frame.p2Score, align: 'right', x: W - padX }
    ];
    for (const side of sides) {
      const isRight = side.align === 'right';
      ctx.textAlign = side.align;
      ctx.textBaseline = 'alphabetic';
      const handlePx = fitFontSize(ctx, side.label, halfW, 36, '700');
      ctx.font = '700 ' + handlePx + 'px Arial, sans-serif';
      ctx.fillStyle = '#fff6e5';
      ctx.fillText(side.label, side.x, 52);
      ctx.font = '800 46px Arial, sans-serif';
      ctx.fillStyle = leader === side.index ? '#f5b800' : '#e9dfc9';
      ctx.fillText(String(side.score), side.x, 106);
      if (frame.lastMoverIndex === side.index) {
        const dotX = isRight ? side.x - 14 : side.x + 14;
        ctx.beginPath();
        ctx.arc(dotX, 122, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#f5b800';
        ctx.fill();
      }
    }
    ctx.textAlign = 'center';
    ctx.font = 'italic 700 30px Georgia, serif';
    ctx.fillStyle = 'rgba(233,223,201,0.65)';
    ctx.fillText('vs', W / 2, 62);
    ctx.fillStyle = 'rgba(245,184,0,0.45)';
    ctx.fillRect(padX, 132, W - padX * 2, 3);
    drawBoard(ctx, frame.board, BOARD_SIZE, frame.lastWordKeys, { x: BOARD_X, y: BOARD_Y });
    const captionY = BOARD_Y + BOARD_SIZE;
    ctx.fillStyle = 'rgba(245,184,0,0.35)';
    ctx.fillRect(padX, captionY + 16, W - padX * 2, 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const captionPx = fitFontSize(ctx, frame.lastMoveText, W - padX * 2 - 170, 31, '600');
    ctx.font = '600 ' + captionPx + 'px Arial, sans-serif';
    ctx.fillStyle = '#f3ead9';
    ctx.fillText(frame.lastMoveText, padX, captionY + 64);
    ctx.textAlign = 'right';
    ctx.font = '600 22px Arial, sans-serif';
    ctx.fillStyle = 'rgba(157,184,168,0.85)';
    ctx.fillText('koalas.lol', W - padX, captionY + 64);
  }
  function framePlies(totalMoves, maxFrames) {
    if (totalMoves <= 0) return [0];
    const step = Math.max(1, Math.ceil(totalMoves / Math.max(1, maxFrames - 3)));
    const plies = [0];
    for (let ply = step; ply <= totalMoves; ply += step) plies.push(ply);
    if (plies[plies.length - 1] !== totalMoves) plies.push(totalMoves);
    plies.push(totalMoves, totalMoves);
    return plies;
  }

  // ---- gif encoder (port of src/lib/gif.ts) ----
  const PALETTE_BITS = 8;
  const PALETTE_SIZE = 1 << PALETTE_BITS;
  function buildPalette() {
    const table = new Uint8Array(PALETTE_SIZE * 3);
    for (let i = 0; i < PALETTE_SIZE; i++) {
      const r = ((i >> 5) & 7) * 36;
      const g = ((i >> 2) & 7) * 36;
      const b = (i & 3) * 85;
      table[i * 3] = r; table[i * 3 + 1] = g; table[i * 3 + 2] = b;
    }
    return table;
  }
  const PALETTE = buildPalette();
  function buildAdaptivePalette(samples, maxColors) {
    maxColors = maxColors || 256;
    const palette = new Uint8Array(maxColors * 3);
    if (samples.length === 0) return palette;
    const boxes = [samples.slice()];
    function channelStats(box) {
      let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
      for (const p of box) {
        const r = (p >> 16) & 255, g = (p >> 8) & 255, b = p & 255;
        if (r < rMin) rMin = r; if (r > rMax) rMax = r;
        if (g < gMin) gMin = g; if (g > gMax) gMax = g;
        if (b < bMin) bMin = b; if (b > bMax) bMax = b;
      }
      return [
        { shift: 16, range: rMax - rMin },
        { shift: 8, range: gMax - gMin },
        { shift: 0, range: bMax - bMin }
      ];
    }
    while (boxes.length < maxColors) {
      let bestIdx = -1, bestShift = 16, bestRange = 0, bestPop = 0;
      for (let i = 0; i < boxes.length; i++) {
        const stats = channelStats(boxes[i]);
        for (const s of stats) {
          if (s.range > bestRange || (s.range === bestRange && boxes[i].length > bestPop)) {
            bestRange = s.range; bestIdx = i; bestShift = s.shift; bestPop = boxes[i].length;
          }
        }
      }
      if (bestIdx < 0 || bestRange === 0) break;
      const box = boxes[bestIdx];
      box.sort(function (a, b) { return ((a >> bestShift) & 255) - ((b >> bestShift) & 255); });
      const mid = box.length >> 1;
      const lower = box.slice(0, mid);
      const upper = box.slice(mid);
      boxes.splice(bestIdx, 1, lower, upper);
    }
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      let r = 0, g = 0, b = 0;
      for (const p of box) { r += (p >> 16) & 255; g += (p >> 8) & 255; b += p & 255; }
      const n = Math.max(1, box.length);
      palette[i * 3] = Math.round(r / n);
      palette[i * 3 + 1] = Math.round(g / n);
      palette[i * 3 + 2] = Math.round(b / n);
    }
    return palette;
  }
  function quantizeFrameAdaptive(rgba, pixelCount, palette, cache) {
    const out = new Uint8Array(pixelCount);
    const colors = palette.length / 3;
    for (let i = 0; i < pixelCount; i++) {
      const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      let idx = cache.get(key);
      if (idx === undefined) {
        const cr = ((r >> 3) << 3) + 4;
        const cg = ((g >> 3) << 3) + 4;
        const cb = ((b >> 3) << 3) + 4;
        let best = 0, bestDist = Infinity;
        for (let c = 0; c < colors; c++) {
          const dr = cr - palette[c * 3];
          const dg = cg - palette[c * 3 + 1];
          const db = cb - palette[c * 3 + 2];
          const dist = dr * dr * 30 + dg * dg * 59 + db * db * 11;
          if (dist < bestDist) { bestDist = dist; best = c; }
        }
        cache.set(key, best);
        idx = best;
      }
      out[i] = idx;
    }
    return out;
  }
  function writeU16(target, value) { target.push(value & 255, (value >> 8) & 255); }
  function writeSubBlocks(target, data) {
    let offset = 0;
    while (offset < data.length) {
      const chunk = data.slice(offset, offset + 255);
      target.push(chunk.length);
      for (const byte of chunk) target.push(byte);
      offset += 255;
    }
    target.push(0);
  }
  function lzwEncode(indices, minCodeSize) {
    const clearCode = 1 << minCodeSize;
    const endCode = clearCode + 1;
    let codeSize = minCodeSize + 1;
    let nextCode = endCode + 1;
    let dict = new Map();
    const out = [];
    let cur = 0, curBits = 0;
    function emit(code) {
      cur |= code << curBits;
      curBits += codeSize;
      while (curBits >= 8) { out.push(cur & 255); cur >>= 8; curBits -= 8; }
    }
    function reset() { dict = new Map(); nextCode = endCode + 1; codeSize = minCodeSize + 1; }
    emit(clearCode);
    reset();
    if (indices.length === 0) {
      emit(endCode);
      if (curBits > 0) out.push(cur & 255);
      return out;
    }
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      const found = dict.get(key);
      if (found !== undefined) { prefix = found; continue; }
      emit(prefix);
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
        if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
      } else {
        emit(clearCode);
        reset();
      }
      prefix = k;
    }
    emit(prefix);
    emit(endCode);
    if (curBits > 0) out.push(cur & 255);
    return out;
  }
  function encodeGif(frames, width, height, delayCs, palette) {
    const table = palette && palette.length === PALETTE_SIZE * 3 ? palette : PALETTE;
    const bytes = [];
    for (const ch of 'GIF89a') bytes.push(ch.charCodeAt(0));
    writeU16(bytes, width);
    writeU16(bytes, height);
    bytes.push(0xf7, 0x00, 0x00);
    for (const byte of table) bytes.push(byte);
    bytes.push(0x21, 0xff, 0x0b);
    for (const ch of 'NETSCAPE2.0') bytes.push(ch.charCodeAt(0));
    bytes.push(0x03, 0x01);
    writeU16(bytes, 0);
    bytes.push(0x00);
    for (const frame of frames) {
      bytes.push(0x21, 0xf9, 0x04, 0x04);
      writeU16(bytes, delayCs);
      bytes.push(0x00, 0x00);
      bytes.push(0x2c);
      writeU16(bytes, 0); writeU16(bytes, 0); writeU16(bytes, width); writeU16(bytes, height);
      bytes.push(0x00, 0x08);
      const compressed = lzwEncode(frame.indices, 8);
      writeSubBlocks(bytes, compressed);
    }
    bytes.push(0x3b);
    return Uint8Array.from(bytes);
  }
  function bytesToBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function run() {
    try {
      const labels = [playerLabel(players[0], 0), playerLabel(players[1], 1)];
      const plies = framePlies(moves.length, MAX_FRAMES);
      const inputs = plies.map(function (ply) {
        const view = buildBoardAtPly(ply);
        const mv = ply > 0 ? moves[ply - 1] : undefined;
        return {
          board: view.board,
          lastWordKeys: view.lastWordKeys,
          p1Score: view.p1Score,
          p2Score: view.p2Score,
          lastMoveText: lastMoveCaption(mv),
          lastMoverIndex: mv ? (mv.playerIndex === 1 ? 1 : 0) : null
        };
      });
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      const totalPixels = W * H;
      const stride = Math.max(1, Math.ceil((totalPixels * inputs.length) / TARGET_SAMPLES));
      const samples = [];
      for (let i = 0; i < inputs.length; i++) {
        drawFrame(ctx, inputs[i], labels);
        const data = ctx.getImageData(0, 0, W, H).data;
        for (let p = 0; p < totalPixels; p += stride) {
          samples.push((data[p * 4] << 16) | (data[p * 4 + 1] << 8) | data[p * 4 + 2]);
        }
        if (i % 4 === 3) post({ type: 'progress', value: ((i + 1) / (inputs.length * 2)) * 0.9 });
      }
      const palette = buildAdaptivePalette(samples, 256);
      samples.length = 0;
      const cache = new Map();
      const frames = [];
      for (let i = 0; i < inputs.length; i++) {
        drawFrame(ctx, inputs[i], labels);
        const data = ctx.getImageData(0, 0, W, H).data;
        frames.push({ indices: quantizeFrameAdaptive(data, totalPixels, palette, cache) });
        post({ type: 'progress', value: 0.5 + ((i + 1) / (inputs.length * 2)) * 0.45 });
      }
      const bytes = encodeGif(frames, W, H, 50, palette);
      const base64 = bytesToBase64(bytes);
      const CHUNK = 120000;
      let index = 0;
      for (let off = 0; off < base64.length; off += CHUNK) {
        post({ type: 'chunk', index: index++, data: base64.slice(off, off + CHUNK) });
      }
      post({ type: 'done', total: index, width: W, height: H, frameCount: frames.length, byteLength: bytes.length });
    } catch (err) {
      post({ type: 'error', message: String(err && err.message ? err.message : err) });
    }
  }
  setTimeout(run, 40);
})();
`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;background:#07271b;overflow:hidden}canvas{display:none}</style></head><body><script>window.__PAYLOAD__ = ${payload};</script><script>${script}</script></body></html>`;
}

/** Write a base64 GIF to a file and open the native share sheet. */
export async function shareBoardGifBase64(
  base64: string,
  p1Name: string,
  p2Name: string,
): Promise<string> {
  const slug = (s: string) => s.replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/^-+|-+$/g, '') || 'player';
  const filename = `koala-${slug(p1Name)}-vs-${slug(p2Name)}.gif`;
  return saveAndShareBase64File(filename, base64, 'image/gif');
}
