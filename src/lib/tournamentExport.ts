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
    .replace(/[—–·]/g, "-")
    .replace(/[^\x20-\x7e]/g, "");
}

function toLastFirst(name: string): string {
  const clean = foldAscii(name).trim();
  if (!clean) return "Player";
  if (clean.includes(",")) return clean;
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1];
  const rest = parts.slice(0, -1).join(" ");
  return `${last}, ${rest}`;
}

export function buildExportPreflight(
  tournament: TournamentRecord,
  entries: readonly TournamentEntry[],
  tables: readonly TournamentTable[],
): ExportPreflight {
  const activeEntries = entries.filter(
    (e) => e.status !== "withdrawn" && e.status !== "removed" && e.status !== "waitlisted",
  );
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
    missingRealNames,
    flaggedGames,
    changedSinceLastExport,
  };
}

function resolveExportName(e: TournamentEntry): string {
  const raw = (e.realName ?? "").trim() || e.name.trim() || e.handle;
  return foldAscii(raw);
}

/** Generate NASPA TSH `.t` file content per division from canonical score slips. */
export function generateTshExport(
  tournament: TournamentRecord,
  entries: readonly TournamentEntry[],
  tables: readonly TournamentTable[],
  divisionId = DIVISION_DEFAULT_ID,
): string {
  const divEntries = entries
    .filter(
      (e) =>
        e.divisionId === divisionId &&
        e.status !== "withdrawn" &&
        e.status !== "removed" &&
        e.status !== "waitlisted",
    )
    .sort((a, b) => a.seed - b.seed);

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
    const divEntries = entries
      .filter(
        (e) =>
          e.divisionId === div.id &&
          e.status !== "withdrawn" &&
          e.status !== "removed" &&
          e.status !== "waitlisted",
      )
      .sort((a, b) => a.seed - b.seed);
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

    const maxRound = Math.max(tournament.currentRound, 1);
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
