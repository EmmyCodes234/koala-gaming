import type {
  PlayerActivityGame,
  PlayerActivitySnapshot,
} from "@/server/gameStore";

export type PlayerActivityTone = "playing" | "watching" | "idle" | "offline";

/**
 * A table with no server activity for this long is stale. A game that was
 * abandoned by a restart, a closed tab or a lost connection must not keep a
 * player looking "in a match" forever.
 *
 * Live games get at least the base window, expanded for slow clocks so a
 * legitimate 20-minute think is not mistaken for an abandoned table.
 */
export const ACTIVE_PLAY_WINDOW_MS = 15 * 60_000;
export const WAITING_TABLE_WINDOW_MS = 30 * 60_000;

export function isPlayerActivityFresh(
  game: Pick<PlayerActivityGame, "status" | "minutesPerSide" | "updatedAt">,
  now: number,
): boolean {
  const age = now - game.updatedAt;
  // A timestamp in the future is clock skew, not staleness.
  if (age <= 0) return true;
  if (game.status === "waiting") return age <= WAITING_TABLE_WINDOW_MS;
  const clockWindow = Math.max(
    ACTIVE_PLAY_WINDOW_MS,
    game.minutesPerSide * 60_000 * 2 + 2 * 60_000,
  );
  return age <= clockWindow;
}

export interface PlayerActivityDescription {
  tone: PlayerActivityTone;
  label: string;
  detail: string;
  game: PlayerActivityGame | null;
}

/**
 * Human-readable presence for a player card or profile header:
 * playing → live/waiting table, watching → spectating a live board,
 * idle → online but not in a match, offline → not around.
 */
export function describePlayerActivity(
  snapshot: PlayerActivitySnapshot | null | undefined,
): PlayerActivityDescription {
  if (!snapshot) {
    return { tone: "idle", label: "Checking…", detail: "", game: null };
  }

  const { activity } = snapshot;
  if (activity.kind === "playing") {
    return {
      tone: "playing",
      label: activity.game.status === "waiting" ? "Waiting at a table" : "Playing now",
      detail:
        activity.game.status === "waiting"
          ? "The board is open for an opponent."
          : `${activity.game.moveCount} move${activity.game.moveCount === 1 ? "" : "s"} played.`,
      game: activity.game,
    };
  }
  if (activity.kind === "watching") {
    return {
      tone: "watching",
      label: "Watching live",
      detail: `${activity.game.playerOne.name} vs ${activity.game.playerTwo.name}.`,
      game: activity.game,
    };
  }
  if (snapshot.online) {
    return {
      tone: "idle",
      label: "Online · idle",
      detail: "Not in a match right now.",
      game: null,
    };
  }
  return {
    tone: "offline",
    label: "Offline",
    detail: "Not online right now.",
    game: null,
  };
}

/** Where to send someone to follow what the player is doing (never for idle). */
export function playerActivityHref(
  description: PlayerActivityDescription,
): string | null {
  return description.game ? `/watch/${description.game.id}` : null;
}

export interface LiveGameCandidate {
  id: string;
  mode?: string;
  status: string;
  minutesPerSide: number;
  updatedAt: number;
  turnStartedAt?: number;
  playerOne: { userId?: string };
  playerTwo: { userId?: string };
}

/**
 * The fresh live game a user is already seated in, if any. Used to enforce
 * one live match per player: stale/abandoned tables and waiting lobbies do
 * not block a new game, arena boards never seat humans.
 */
export function findFreshLiveGameForUser<T extends LiveGameCandidate>(
  games: readonly T[],
  userId: string,
  now = Date.now(),
): T | null {
  const fresh = games.filter(
    (g) =>
      g.status === "live" &&
      g.mode !== "arena" &&
      (g.playerOne.userId === userId || g.playerTwo.userId === userId) &&
      isPlayerActivityFresh(
        {
          status: "live",
          minutesPerSide: g.minutesPerSide,
          updatedAt: Math.max(g.updatedAt, g.turnStartedAt ?? 0),
        },
        now,
      ),
  );
  fresh.sort((a, b) => b.updatedAt - a.updatedAt);
  return fresh[0] ?? null;
}
