// Build a print-ready PDF of every five-letter CSW24 word with its hooks.
// Usage: node scripts/build-csw24-five-letter-pdf.mjs

import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";

const ROOT = process.cwd();
const KWG_PATH = path.join(ROOT, "data", "ackee", "CSW24.kwg");
const OUT_DIR = path.join(ROOT, "output");

// Two editions share one design:
//   default   — the private gift, addressed to the Champ.
//   --public  — the download linked from the blog: same dedication, no mention
//               of a private gift.
const IS_PUBLIC = process.argv.includes("--public");
const OUT_PATH = IS_PUBLIC
  ? path.join(ROOT, "public", "downloads", "koala-five-letter-words-csw24.pdf")
  : path.join(OUT_DIR, "koala-five-letter-words-csw24.pdf");

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

// Koala light-theme palette.
const INK = "#231f1a";
const INK_SOFT = "#5a5348";
const MUTED = "#6f675a";
const GOLD = "#f0b400";
const GOLD_DEEP = "#8a5a00";
const PAPER = "#fffdf8";
const HAIRLINE = "#e6dfd1";

// A4 geometry.
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 38;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const COL_GAP = 18;
const COL_W = (CONTENT_W - COL_GAP * 2) / 3;
const COL_X = [0, 1, 2].map((i) => MARGIN_X + i * (COL_W + COL_GAP));
const ROWS_PER_COLUMN = 48;
const ROW_PITCH = 14.4;

const CONTENT_TOP = 68;
const LETTER_TOP = 108;
const ROWS_FIRST_PAGE = 46;
const WORD_SIZE = 9.2;
const FRONT_ZONE = { x: 0, w: 48 };
const WORD_ZONE = { x: 54, w: 52 };
const BACK_ZONE = { x: 112, w: 48 };

function loadKwgWords(filePath) {
  const raw = fs.readFileSync(filePath);
  const bytes = new Uint8Array(raw);
  const nodes =
    bytes.byteOffset % 4 === 0
      ? new Uint32Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 4))
      : new Uint32Array(bytes.slice().buffer);

  const dawgRoot = nodes[0] & 0x3fffff;
  const words = [];

  const walk = (nodeIdx, prefix) => {
    if (!nodeIdx) return;
    for (let i = nodeIdx; ; i++) {
      const val = nodes[i];
      const tile = val >>> 24;
      const isEnd = (val & 0x400000) !== 0;
      const accepts = (val & 0x800000) !== 0;
      const arc = val & 0x3fffff;

      if (tile >= 1 && tile <= 26) {
        const next = prefix + String.fromCharCode(64 + tile);
        if (accepts) words.push(next);
        if (arc) walk(arc, next);
      }

      if (isEnd) break;
    }
  };

  walk(dawgRoot, "");
  return words;
}

function buildEntries() {
  const allWords = loadKwgWords(KWG_PATH);
  const wordSet = new Set(allWords);
  const fiveLetter = allWords.filter((w) => w.length === 5).sort();

  const entries = fiveLetter.map((word) => {
    let front = "";
    let back = "";
    for (const letter of LETTERS) {
      if (wordSet.has(letter + word)) front += letter;
      if (wordSet.has(word + letter)) back += letter;
    }
    return { word, front, back };
  });

  const groups = new Map(LETTERS.split("").map((l) => [l, []]));
  for (const entry of entries) groups.get(entry.word[0]).push(entry);

  const unique = new Set(entries.map((e) => e.word));
  if (unique.size !== entries.length) throw new Error("Duplicate five-letter words in lexicon");
  if (entries.some((e) => !/^[A-Z]{5}$/.test(e.word))) {
    throw new Error("Unexpected five-letter word characters");
  }

  return { entries, groups };
}

function drawKoala(doc, x, y, size) {
  const s = size / 32;
  const px = (v) => x + v * s;
  const py = (v) => y + v * s;

  // 3D shadow lip.
  doc.fillColor("#8c6200").roundedRect(px(2.5), py(4.5), 27 * s, 25.5 * s, 8 * s).fill();

  // Ears.
  doc.fillColor("#e0a800").circle(px(7), py(11.5), 5 * s).fill();
  doc.fillColor("#e0a800").circle(px(25), py(11.5), 5 * s).fill();
  doc.fillColor("#181715").fillOpacity(0.18);
  doc.circle(px(7), py(11.8), 2.5 * s).fill();
  doc.circle(px(25), py(11.8), 2.5 * s).fill();
  doc.fillOpacity(1);

  // Glossy tile face.
  const grad = doc.linearGradient(px(16), py(2), px(16), py(30));
  grad.stop(0, "#ffe159").stop(0.65, "#f5b800").stop(1, "#d69500");
  doc.roundedRect(px(3), py(3), 26 * s, 24.5 * s, 7.5 * s).fill(grad);

  // Inner highlight.
  doc
    .lineWidth(Math.max(0.35, 0.9 * s))
    .strokeColor("#ffffff")
    .strokeOpacity(0.45)
    .roundedRect(px(3.75), py(3.75), 24.5 * s, 23 * s, 6.75 * s)
    .stroke();
  doc.strokeOpacity(1);

  // Face.
  doc.fillColor("#181715");
  doc.circle(px(11.4), py(14), 2 * s).fill();
  doc.circle(px(20.6), py(14), 2 * s).fill();
  doc.roundedRect(px(13.5), py(15.2), 5 * s, 6.2 * s, 2.5 * s).fill();

  doc.fillColor("#ffffff");
  doc.circle(px(10.8), py(13.3), 0.65 * s).fill();
  doc.circle(px(20), py(13.3), 0.65 * s).fill();
  doc.fillOpacity(0.35);
  doc.ellipse(px(15.3), py(16.5), 0.9 * s, 0.6 * s).fill();
  doc.fillOpacity(1);
}

const hookSizeCache = new Map();

function hookFontSize(doc, str, maxWidth) {
  if (hookSizeCache.has(str)) return hookSizeCache.get(str);
  doc.font("Helvetica");
  let size = 6.4;
  while (size > 5.2) {
    doc.fontSize(size);
    const width = doc.widthOfString(str) + 0.2 * Math.max(0, str.length - 1);
    if (width <= maxWidth) break;
    size -= 0.1;
  }
  const rounded = Math.round(size * 10) / 10;
  hookSizeCache.set(str, rounded);
  return rounded;
}

function drawPageChrome(doc) {
  drawKoala(doc, MARGIN_X, 32, 12);
  doc
    .font("Helvetica-Bold")
    .fontSize(7)
    .fillColor(INK)
    .text("KOALA", MARGIN_X + 17, 35.5, {
      characterSpacing: 2.2,
      lineBreak: false,
    });
  doc
    .font("Helvetica")
    .fontSize(7)
    .fillColor(MUTED)
    .text("Five-Letter Words", 0, 35.5, {
      width: PAGE_W - MARGIN_X,
      align: "right",
      characterSpacing: 1.4,
      lineBreak: false,
    });
  doc
    .moveTo(MARGIN_X, 53)
    .lineTo(PAGE_W - MARGIN_X, 53)
    .lineWidth(0.6)
    .strokeColor(HAIRLINE)
    .stroke();
}

function drawFooter(doc, pageNumber) {
  doc
    .font("Helvetica")
    .fontSize(7)
    .fillColor(MUTED)
    .text(String(pageNumber), 0, PAGE_H - 30, {
      width: PAGE_W,
      align: "center",
      characterSpacing: 0.6,
      lineBreak: false,
    });
}

function drawCover(doc) {
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(PAPER);

  // Soft gold wash behind the mark.
  doc.fillColor("#fff6db").circle(PAGE_W / 2, 202, 112).fill();

  // Top brand line.
  drawKoala(doc, MARGIN_X, 40, 15);
  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor(INK)
    .text("KOALA", MARGIN_X + 21, 44, { characterSpacing: 3, lineBreak: false });
  doc
    .font("Helvetica")
    .fontSize(7.5)
    .fillColor(MUTED)
    .text("koalas.lol", 0, 44.5, {
      width: PAGE_W - MARGIN_X,
      align: "right",
      characterSpacing: 1.2,
      lineBreak: false,
    });

  drawKoala(doc, PAGE_W / 2 - 32, 148, 64);

  doc
    .font("Helvetica-Bold")
    .fontSize(35)
    .fillColor(INK)
    .text("Five-Letter Words", 0, 242, {
      width: PAGE_W,
      align: "center",
      characterSpacing: -0.4,
      lineBreak: false,
    });

  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(GOLD_DEEP)
    .text("CSW24", 0, 291, {
      width: PAGE_W,
      align: "center",
      characterSpacing: 4,
      lineBreak: false,
    });

  doc
    .moveTo(PAGE_W / 2 - 34, 320)
    .lineTo(PAGE_W / 2 + 34, 320)
    .lineWidth(2)
    .strokeColor(GOLD)
    .stroke();

  // Dedication.
  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor(MUTED)
    .text(IS_PUBLIC ? "DEDICATED TO" : "FOR", 0, 418, {
      width: PAGE_W,
      align: "center",
      characterSpacing: 3,
      lineBreak: false,
    });
  doc
    .font("Helvetica-Bold")
    .fontSize(19)
    .fillColor(INK)
    .text("Mr. Femi Awowade", 0, 436, {
      width: PAGE_W,
      align: "center",
      characterSpacing: 0.2,
      lineBreak: false,
    });
  doc
    .font("Helvetica-Oblique")
    .fontSize(11)
    .fillColor(GOLD_DEEP)
    .text("\u201cThe Champ\u201d", 0, 462, {
      width: PAGE_W,
      align: "center",
      characterSpacing: 1.2,
      lineBreak: false,
    });
  doc
    .font("Helvetica")
    .fontSize(9.5)
    .fillColor(INK_SOFT)
    .text(
      IS_PUBLIC
        ? "In honour of a legend of the game."
        : "Thank you for your generous gift to Koala.",
      0,
      492,
      {
        width: PAGE_W,
        align: "center",
        lineBreak: false,
      },
    );

  // How to read an entry.
  const cx = PAGE_W / 2;
  const ey = 640;
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(GOLD_DEEP)
    .text("K", cx - 76, ey + 2.2, {
      width: 42,
      align: "right",
      characterSpacing: 0.3,
      lineBreak: false,
    });
  doc
    .font("Helvetica-Bold")
    .fontSize(12)
    .fillColor(INK)
    .text("ABAKA", cx - 26, ey, {
      width: 52,
      align: "center",
      characterSpacing: 0.4,
      lineBreak: false,
    });
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(GOLD_DEEP)
    .text("S", cx + 34, ey + 2.2, {
      width: 30,
      align: "left",
      characterSpacing: 0.3,
      lineBreak: false,
    });

  doc
    .font("Helvetica")
    .fontSize(8.5)
    .fillColor(MUTED)
    .text("Gold letters join the word to make a longer word.", 0, 664, {
      width: PAGE_W,
      align: "center",
      lineBreak: false,
    });

  doc
    .font("Helvetica")
    .fontSize(7.5)
    .fillColor(MUTED)
    .text("December 2026", 0, PAGE_H - 52, {
      width: PAGE_W,
      align: "center",
      characterSpacing: 1.6,
      lineBreak: false,
    });
}

function drawLetterHeading(doc, letter) {
  doc
    .font("Helvetica-Bold")
    .fontSize(34)
    .fillColor(GOLD)
    .text(letter, MARGIN_X, 58, { lineBreak: false, characterSpacing: -0.5 });
  doc
    .moveTo(MARGIN_X + 34, 96)
    .lineTo(PAGE_W - MARGIN_X, 96)
    .lineWidth(0.8)
    .strokeColor(HAIRLINE)
    .stroke();
}

function drawEntry(doc, entry, x, y) {
  if (entry.front) {
    const size = hookFontSize(doc, entry.front, FRONT_ZONE.w - 1);
    doc
      .font("Helvetica")
      .fontSize(size)
      .fillColor(GOLD_DEEP)
      .text(entry.front, x + FRONT_ZONE.x, y + (WORD_SIZE - size) * 0.72, {
        width: FRONT_ZONE.w,
        align: "right",
        characterSpacing: 0.2,
        lineBreak: false,
      });
  }

  doc
    .font("Helvetica-Bold")
    .fontSize(WORD_SIZE)
    .fillColor(INK)
    .text(entry.word, x + WORD_ZONE.x, y, {
      width: WORD_ZONE.w,
      align: "center",
      characterSpacing: 0.3,
      lineBreak: false,
    });

  if (entry.back) {
    const size = hookFontSize(doc, entry.back, BACK_ZONE.w - 1);
    doc
      .font("Helvetica")
      .fontSize(size)
      .fillColor(GOLD_DEEP)
      .text(entry.back, x + BACK_ZONE.x, y + (WORD_SIZE - size) * 0.72, {
        width: BACK_ZONE.w,
        align: "left",
        characterSpacing: 0.2,
        lineBreak: false,
      });
  }
}

function drawClosing(doc) {
  doc.addPage();
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(PAPER);
  drawKoala(doc, PAGE_W / 2 - 21, 322, 42);
  doc
    .font("Helvetica-Bold")
    .fontSize(23)
    .fillColor(INK)
    .text("Thank you, Champ.", 0, 394, {
      width: PAGE_W,
      align: "center",
      characterSpacing: 0.2,
      lineBreak: false,
    });
  doc
    .font("Helvetica-Oblique")
    .fontSize(11)
    .fillColor(GOLD_DEEP)
    .text("\u2014 Koala", 0, 426, {
      width: PAGE_W,
      align: "center",
      characterSpacing: 1,
      lineBreak: false,
    });
  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor(MUTED)
    .text("koalas.lol", 0, 600, {
      width: PAGE_W,
      align: "center",
      characterSpacing: 2,
      lineBreak: false,
    });
}

function columnSizes(total, perColumn) {
  const capacity = perColumn * 3;
  if (total >= capacity) return [perColumn, perColumn, perColumn];
  const base = Math.floor(total / 3);
  const remainder = total % 3;
  return [base + (remainder > 0 ? 1 : 0), base + (remainder > 1 ? 1 : 0), base];
}

function buildPdf() {
  const { groups } = buildEntries();

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });

  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    info: {
      Title: "Five-Letter Words \u2014 CSW24",
      Author: "Koala",
      Subject: "Every five-letter CSW24 word with its front and back hooks",
      Creator: "Koala",
    },
  });

  const stream = fs.createWriteStream(OUT_PATH);
  doc.pipe(stream);

  drawCover(doc);

  let pageNumber = 1;

  for (const letter of LETTERS) {
    const entries = groups.get(letter) ?? [];
    if (entries.length === 0) continue;

    // Split into pages, then balance each page across the three columns so a
    // short letter does not end with one lonely column.
    const pages = [];
    let cursor = 0;
    while (cursor < entries.length) {
      const perColumn = pages.length === 0 ? ROWS_FIRST_PAGE : ROWS_PER_COLUMN;
      const capacity = perColumn * 3;
      pages.push({ items: entries.slice(cursor, cursor + capacity), perColumn });
      cursor += capacity;
    }

    for (let p = 0; p < pages.length; p++) {
      doc.addPage();
      pageNumber += 1;
      doc.rect(0, 0, PAGE_W, PAGE_H).fill(PAPER);
      drawPageChrome(doc);
      drawFooter(doc, pageNumber);
      if (p === 0) {
        if (doc.outline) doc.outline.addItem(letter);
        drawLetterHeading(doc, letter);
      }

      const { items, perColumn } = pages[p];
      const top = p === 0 ? LETTER_TOP : CONTENT_TOP;
      const sizes = columnSizes(items.length, perColumn);
      let index = 0;
      for (let c = 0; c < 3; c++) {
        for (let r = 0; r < sizes[c]; r++) {
          drawEntry(doc, items[index], COL_X[c], top + r * ROW_PITCH);
          index += 1;
        }
      }
    }
  }

  drawClosing(doc);
  pageNumber += 1;
  doc.end();

  return new Promise((resolve, reject) => {
    stream.on("finish", () => resolve({ count: pageNumber }));
    stream.on("error", reject);
    doc.on("error", reject);
  });
}

const result = await buildPdf();
const sizeMb = (fs.statSync(OUT_PATH).size / 1024 / 1024).toFixed(2);
console.log(`Wrote ${OUT_PATH} (${result.count} pages, ${sizeMb} MB)`);
