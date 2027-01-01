import type { LiveGameSnapshot } from '../../modules/koala-live-activity';

/** Build the lock-screen scoreboard snapshot from the client game view. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildClientLiveSnapshot(game: any): LiveGameSnapshot {
  const moves: any[] = Array.isArray(game.moves) ? game.moves : [];
  const last = moves.length > 0 ? moves[moves.length - 1] : null;
  const turnIndex = game.turnIndex === 1 ? 1 : 0;
  const active = turnIndex === 0 ? game.playerOne : game.playerTwo;
  const otMax = Number(game.overtimeMaxSec ?? 300);
  const turnStartedAt = typeof game.turnStartedAt === 'number' ? game.turnStartedAt : (typeof game.updatedAt === 'number' ? game.updatedAt : Date.now());
  let turnEndsAt: number | null = null;
  if (game.status === 'live') {
    if (active.clockSec > 0) turnEndsAt = turnStartedAt + active.clockSec * 1000;
    else turnEndsAt = turnStartedAt + Math.max(0, otMax + active.clockSec) * 1000;
  }
  const winner =
    game.winnerIndex === 'draw'
      ? 'draw'
      : game.winnerIndex === 0
        ? '0'
        : game.winnerIndex === 1
          ? '1'
          : null;
  return {
    gameId: String(game.id),
    status: game.status === 'done' ? 'done' : 'live',
    dictionary: String(game.dictionary ?? 'CSW24'),
    p1Name: String(game.playerOne?.name ?? 'Player 1'),
    p1Handle: String(game.playerOne?.handle ?? ''),
    p1Score: Number(game.playerOne?.score ?? 0),
    p2Name: String(game.playerTwo?.name ?? 'Player 2'),
    p2Handle: String(game.playerTwo?.handle ?? ''),
    p2Score: Number(game.playerTwo?.score ?? 0),
    turn: turnIndex,
    p1Clock: Number(game.playerOne?.clockSec ?? 0),
    p2Clock: Number(game.playerTwo?.clockSec ?? 0),
    turnStartedAt,
    turnEndsAt,
    lastWord: last ? String(last.hookedWord || last.word || '') : '',
    lastWordPoints: last ? Number(last.points ?? 0) : 0,
    lastWordBy: last ? Number(last.playerIndex ?? -1) : -1,
    winner,
    endReason: String(game.endReason ?? ''),
    pendingOutplay: Boolean(game.pendingOutplay),
    updatedAt: Number(game.updatedAt ?? Date.now()),
    url: `game/${game.id}`,
  };
}
