import type { MoveLogItem } from "@/server/gameStore";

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
