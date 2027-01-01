import {
  computeStandings,
  DIVISION_DEFAULT_ID,
  DIVISION_DEFAULT_NAME,
  formatSpread,
  type TournamentEntry,
  type TournamentRecord,
  type TournamentTable,
} from "./tournaments";

export interface ExportFlaggedItem {
  roundNumber: number;
  tableNumber: number;
  kind: "forfeit" | "void";
  summary: string;
}

export interface ExportPreflight {
  playerCount: number;
  roundCount: number;
  forfeitCount: number;
  voidCount: number;
  /** Tables without a recorded result: the file will contain 0/0 lines. */
  unrecordedTables: number;
  missingRealNames: Array<{ userId: string; handle: string; name: string }>;
  flaggedGames: ExportFlaggedItem[];
  changedSinceLastExport: boolean;
}

export function foldAscii(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[\u2014\u2013\u00B7]/g, "-")
    .replace(/[^\x20-\x7e]/g, "");
}

function toLastFirst(name: string): string {
  const clean = foldAscii(name).trim();
  if (!/[A-Za-z]/.test(clean)) return "Player";
  if (clean.includes(",")) return clean;
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1];
  const rest = parts.slice(0, -1).join(" ");
  return `${last}, ${rest}`;
}

/**
 * Entries that belong in an official file: everyone in the division who is not
 * merely waitlisted, PLUS anyone withdrawn/removed who already played a game.
 * Dropping a played opponent corrupts every opponent number that references them.
 */
function exportableEntries(
  entries: readonly TournamentEntry[],
  tables: readonly TournamentTable[],
  divisionId?: string,
): TournamentEntry[] {
  const played = new Set<string>();
  for (const tbl of tables) {
    if (tbl.playerOneUserId) played.add(tbl.playerOneUserId);
    if (tbl.playerTwoUserId) played.add(tbl.playerTwoUserId);
    if (tbl.byeUserId) played.add(tbl.byeUserId);
  }
  return entries.filter(
    (e) =>
      (divisionId === undefined || e.divisionId === divisionId) &&
      e.status !== "waitlisted" &&
      ((e.status !== "withdrawn" && e.status !== "removed") || played.has(e.userId)),
  );
}

export function buildExportPreflight(
  tournament: TournamentRecord,
  entries: readonly TournamentEntry[],
  tables: readonly TournamentTable[],
): ExportPreflight {
  const activeEntries = exportableEntries(entries, tables);
  const unrecordedTables = tables.filter((tbl) => tbl.status !== "recorded").length;
  const missingRealNames = activeEntries
    .filter((e) => !(e.realName ?? "").trim() && !(e.name ?? "").includes(" "))
    .map((e) => ({ userId: e.userId, handle: e.handle, name: e.name }));

  const flaggedGames: ExportFlaggedItem[] = [];
  let forfeitCount = 0;
  let voidCount = 0;

  for (const tbl of tables) {
    const slip = tbl.scoreSlip;
    if (!slip) continue;
    if (slip.winnerSeat === "forfeit") {
      forfeitCount += 1;
      flaggedGames.push({
        roundNumber: tbl.roundNumber,
        tableNumber: tbl.tableNumber,
        kind: "forfeit",
        summary: `R${tbl.roundNumber} Table ${tbl.tableNumber} · ${slip.endReason}`,
      });
    } else if (slip.status === "voided" || slip.winnerSeat === "void") {
      voidCount += 1;
      flaggedGames.push({
        roundNumber: tbl.roundNumber,
        tableNumber: tbl.tableNumber,
        kind: "void",
        summary: `R${tbl.roundNumber} Table ${tbl.tableNumber} · ${slip.endReason}`,
      });
    }
  }

  const changedSinceLastExport =
    typeof tournament.lastExportedRevision === "number" &&
    tournament.revision > tournament.lastExportedRevision;

  return {
    playerCount: activeEntries.length,
    roundCount: tournament.currentRound,
    forfeitCount,
    voidCount,
    unrecordedTables,
    missingRealNames,
    flaggedGames,
    changedSinceLastExport,
  };
}

function resolveExportName(e: TournamentEntry): string {
  const raw = (e.realName ?? "").trim() || e.name.trim() || e.handle;
  const folded = foldAscii(raw).trim();
  // A name that folds to nothing (or punctuation) would produce a malformed
  // official line; fall back to the handle instead.
  return /[A-Za-z]/.test(folded) ? folded : foldAscii(e.handle) || "Player";
}

export interface TshDivisionFile {
  divisionId: string;
  divisionName: string;
  filename: string;
  content: string;
}

function tshDivisionBasename(divisionName: string, divisionId: string): string {
  const cleaned = foldAscii(divisionName)
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || divisionId;
}

/**
 * Every division as its own TSH `.t` file plus one archive envelope that
 * embeds them all. A multi-division event must never silently export only
 * Division 1. Division order follows the tournament's declared flights;
 * divisions with no exportable players are omitted.
 */
export function generateTshArchiveExport(
  tournament: TournamentRecord,
  entries: readonly TournamentEntry[],
  tables: readonly TournamentTable[],
): { archive: string; files: TshDivisionFile[] } {
  const divisions =
    tournament.divisions.length > 0
      ? tournament.divisions
      : [{ id: DIVISION_DEFAULT_ID, name: DIVISION_DEFAULT_NAME }];

  const usedNames = new Set<string>();
  const files: TshDivisionFile[] = [];
  for (const div of divisions) {
    if (exportableEntries(entries, tables, div.id).length === 0) continue;
    let base = tshDivisionBasename(div.name, div.id);
    let filename = `${base}.t`;
    let suffix = 2;
    while (usedNames.has(filename)) {
      filename = `${base}_${suffix}.t`;
      suffix += 1;
    }
    usedNames.add(filename);
    files.push({
      divisionId: div.id,
      divisionName: div.name,
      filename,
      content: generateTshExport(tournament, entries, tables, div.id),
    });
  }

  const d = new Date(tournament.startsAt);
  const eventDate = d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const lines: string[] = [
    "# tsh archive file",
    "# automatically generated by Koala",
  ];
  for (const file of files) {
    lines.push(
      `division ${foldAscii(file.divisionName).replace(/\s+/g, "")} ${file.filename}`,
    );
  }
  lines.push("config archive_source_type = 'tsh'");
  lines.push(`config event_name = "${foldAscii(tournament.name).replace(/"/g, "'")}"`);
  lines.push(`config event_date = "${eventDate}"`);
  for (const file of files) {
    lines.push(`#begin_file name=${file.filename}`);
    const content = file.content.endsWith("\n") ? file.content.slice(0, -1) : file.content;
    if (content) lines.push(content);
    lines.push(`#end_file name=${file.filename}`);
  }
  return { archive: lines.join("\n") + "\n", files };
}

/** Generate NASPA TSH `.t` file content per division from canonical score slips. */
export function generateTshExport(
  tournament: TournamentRecord,
  entries: readonly TournamentEntry[],
  tables: readonly TournamentTable[],
  divisionId = DIVISION_DEFAULT_ID,
): string {
  const divEntries = exportableEntries(entries, tables, divisionId).sort(
    (a, b) => a.seed - b.seed,
  );

  const playerNumById = new Map<string, number>();
  divEntries.forEach((e, idx) => playerNumById.set(e.userId, idx + 1));

  const maxRound = Math.max(
    tournament.currentRound,
    ...tables.map((t) => t.roundNumber),
    0,
  );

  const lines: string[] = [];
  for (const entry of divEntries) {
    const opps: number[] = [];
    const scores: number[] = [];

    for (let r = 1; r <= maxRound; r += 1) {
      const tbl = tables.find(
        (t) =>
          t.roundNumber === r &&
          (t.playerOneUserId === entry.userId || t.playerTwoUserId === entry.userId),
      );
      if (!tbl || !tbl.scoreSlip) {
        opps.push(0);
        scores.push(0);
        continue;
      }
      const slip = tbl.scoreSlip;
      if (tbl.isBye || slip.winnerSeat === "bye") {
        opps.push(0);
        scores.push(50);
        continue;
      }
      if (slip.status === "voided" || slip.winnerSeat === "void") {
        opps.push(0);
        scores.push(0);
        continue;
      }
      if (slip.winnerSeat === "forfeit") {
        opps.push(0);
        scores.push(slip.winnerUserId === entry.userId ? 50 : -50);
        continue;
      }
      const amP1 = tbl.playerOneUserId === entry.userId;
      const oppUserId = amP1 ? tbl.playerTwoUserId : tbl.playerOneUserId;
      const oppNum = oppUserId ? (playerNumById.get(oppUserId) ?? 0) : 0;
      opps.push(oppNum);
      scores.push(amP1 ? slip.p1Score : slip.p2Score);
    }

    const displayName = toLastFirst(resolveExportName(entry));
    lines.push(`${displayName} ${entry.rating} ${opps.join(" ")}; ${scores.join(" ")}`);
  }

  return lines.join("\n") + (lines.length > 0 ? "\n" : "");
}

/** Generate `.tou` fixed-width tournament file across divisions. */
export function generateTouExport(
  tournament: TournamentRecord,
  entries: readonly TournamentEntry[],
  tables: readonly TournamentTable[],
): string {
  const d = new Date(tournament.startsAt);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  const divisions =
    tournament.divisions.length > 0
      ? tournament.divisions
      : [{ id: DIVISION_DEFAULT_ID, name: DIVISION_DEFAULT_NAME }];

  const blocks: string[] = [];

  for (const div of divisions) {
    const divEntries = exportableEntries(entries, tables, div.id).sort(
      (a, b) => a.seed - b.seed,
    );
    if (divEntries.length === 0) continue;

    const playerNumById = new Map<string, number>();
    divEntries.forEach((e, idx) => playerNumById.set(e.userId, idx + 1));

    const highWordScore = Math.max(
      0,
      ...divEntries.map((e) => e.bestWord?.points ?? 0),
    );
    blocks.push(`*M${dd}.${mm}.${yyyy} ${foldAscii(tournament.name)}`);
    blocks.push(`*${foldAscii(div.name)}`);
    blocks.push(`${"".padStart(38, " ")}${highWordScore}`);

    const maxRound = Math.max(
      tournament.currentRound,
      ...tables.map((t) => t.roundNumber),
      1,
    );
    const wideOpp = divEntries.length > 99;

    for (const entry of divEntries) {
      const myNum = playerNumById.get(entry.userId) ?? 1;
      const nameCol = resolveExportName(entry).slice(0, 20).padEnd(20, " ");
      const roundTokens: string[] = [];

      for (let r = 1; r <= maxRound; r += 1) {
        const tbl = tables.find(
          (t) =>
            t.roundNumber === r &&
            (t.playerOneUserId === entry.userId || t.playerTwoUserId === entry.userId),
        );
        const slip = tbl?.scoreSlip;
        if (!tbl || !slip || slip.status === "voided" || slip.winnerSeat === "void") {
          roundTokens.push(`   0  ${String(myNum).padStart(wideOpp ? 3 : 2, " ")}`);
          continue;
        }
        if (tbl.isBye || slip.winnerSeat === "bye") {
          roundTokens.push(`2 50  ${String(myNum).padStart(wideOpp ? 3 : 2, " ")}`);
          continue;
        }
        const amP1 = tbl.playerOneUserId === entry.userId;
        const oppId = amP1 ? tbl.playerTwoUserId : tbl.playerOneUserId;
        const oppNum = oppId ? (playerNumById.get(oppId) ?? myNum) : myNum;
        const myScore = amP1 ? slip.p1Score : slip.p2Score;
        const won =
          slip.winnerSeat === "forfeit"
            ? slip.winnerUserId === entry.userId
            : slip.winnerSeat === (amP1 ? 0 : 1);
        const drew = slip.winnerSeat === "draw";
        const outcomeChar = won ? "2" : drew ? "1" : " ";
        const wentFirst = (slip.firstSeat === 0 && amP1) || (slip.firstSeat === 1 && !amP1);
        const startChar = wentFirst ? "+" : " ";
        const scorePart = String(Math.min(999, Math.max(0, myScore))).padStart(3, " ");
        const oppPart = String(oppNum).padStart(wideOpp ? 3 : 2, " ");
        roundTokens.push(`${outcomeChar}${scorePart} ${startChar}${oppPart}`);
      }

      blocks.push(`${nameCol}${roundTokens.join(" ")}`);
    }
  }

  blocks.push("*** END OF FILE ***");
  return blocks.join("\r\n") + "\r\n";
}

function csvCell(val: string | number): string {
  const s = String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function generateStandingsCsv(
  tournament: TournamentRecord,
  entries: readonly TournamentEntry[],
): string {
  const divisions =
    tournament.divisions.length > 0
      ? tournament.divisions
      : [{ id: DIVISION_DEFAULT_ID, name: DIVISION_DEFAULT_NAME }];
  const rows: string[] = [
    "division,rank,handle,name,wins,losses,draws,points,spread,firsts",
  ];

  for (const div of divisions) {
    const standings = computeStandings(entries, div.id);
    for (const row of standings) {
      rows.push(
        [
          csvCell(div.name),
          csvCell(row.tied ? `${row.rank} (tied)` : row.rank),
          csvCell(row.entry.handle),
          csvCell(resolveExportName(row.entry)),
          row.entry.wins,
          row.entry.losses,
          row.entry.draws,
          row.entry.points,
          csvCell(formatSpread(row.entry.spread)),
          row.entry.firsts,
        ].join(","),
      );
    }
  }

  return rows.join("\n") + "\n";
}
