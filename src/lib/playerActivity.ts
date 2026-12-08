import type {
  PlayerActivityGame,
  PlayerActivitySnapshot,
} from "@/server/gameStore";

export type PlayerActivityTone = "playing" | "watching" | "idle" | "offline";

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
      detail: "Spectating a live board.",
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
