import { api } from "../../convex/_generated/api";
import type { ChallengeRule } from "@/lib/gameFormat";
import { DictionaryName } from "./ackeePool";
import { getUserById, PublicUser } from "./authStore";
import { convexMutation, convexPublicQuery, convexQuery } from "./convex";
import { createGameRecord, listCanopyGames, pickRating } from "./gameStore";

export interface OpenSeekRecord {
  id: string;
  creatorUserId: string;
  hostName: string;
  hostHandle: string;
  avatarUrl: string;
  countryCode: string;
  rating: number;
  dictionary: DictionaryName;
  minutesPerSide: number;
  /** Overtime allowance in minutes (defaults to 5 for legacy seeks). */
  overtimeMinutes?: number;
  /** Per-turn increment in seconds (defaults to 0). */
  incrementSec?: number;
  challengeRule: ChallengeRule;
  rated: boolean;
  status: "open" | "matched" | "cancelled";
  matchedGameId?: string;
  /** When set, only this player may see and accept the seek. */
  targetUserId?: string;
  targetHandle?: string;
  /** When set, this seek belongs to a Canopy event and is auto-paired. */
  canopyEventId?: string;
  canopyWins?: number;
  createdAt: number;
}

export async function listActiveSeeks(
  viewerUserId?: string | null,
  options: { includeCanopy?: boolean; canopyOnly?: boolean } = {},
): Promise<OpenSeekRecord[]> {
  const seeks = await convexPublicQuery<OpenSeekRecord[]>(api.seeks.listActive, {
    now: Date.now(),
  });
  // Public seeks are visible to everyone. Direct seeks stay private to the
  // creator and the player they challenged. Canopy seeks are private to the
  // arena unless explicitly requested.
  return seeks
    .filter((seek) => {
      if (options.canopyOnly) return Boolean(seek.canopyEventId);
      if (!options.includeCanopy && seek.canopyEventId) return false;
      return true;
    })
    .filter(
      (seek) =>
        !seek.targetUserId ||
        seek.targetUserId === viewerUserId ||
        seek.creatorUserId === viewerUserId,
    );
}

export async function findMatchedSeekForUser(userId: string): Promise<OpenSeekRecord | null> {
  return await convexQuery<OpenSeekRecord | null>(api.seeks.findMatchedForUser, {
    userId,
    now: Date.now(),
  });
}

export async function consumeMatchedSeek(userId: string, gameId: string): Promise<void> {
  await convexMutation(api.seeks.consumeMatched, { userId, gameId });
}

export async function createOpenSeek(
  creator: PublicUser,
  options: {
    dictionary: DictionaryName;
    minutesPerSide: number;
    overtimeMinutes?: number;
    incrementSec?: number;
    challengeRule: ChallengeRule;
    rated: boolean;
    targetUser?: PublicUser | null;
    canopyEventId?: string;
    canopyWins?: number;
  },
): Promise<OpenSeekRecord> {
  const seek: OpenSeekRecord = {
    id: `seek_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    creatorUserId: creator.id,
    hostName: creator.fullName,
    hostHandle: creator.handle,
    avatarUrl: creator.avatarUrl,
    countryCode: creator.countryCode,
    rating: pickRating(creator, options.dictionary, options.minutesPerSide),
    dictionary: options.dictionary,
    minutesPerSide: options.minutesPerSide,
    overtimeMinutes: options.overtimeMinutes,
    incrementSec: options.incrementSec,
    challengeRule: options.challengeRule,
    rated: options.rated,
    status: "open",
    ...(options.targetUser
      ? { targetUserId: options.targetUser.id, targetHandle: options.targetUser.handle }
      : {}),
    ...(options.canopyEventId ? { canopyEventId: options.canopyEventId } : {}),
    ...(typeof options.canopyWins === "number" ? { canopyWins: options.canopyWins } : {}),
    createdAt: Date.now(),
  };

  await convexMutation(api.seeks.create, { seek });
  return seek;
}

export async function cancelOpenSeek(seekId: string, userId: string): Promise<boolean> {
  await convexMutation(api.seeks.cancel, { id: seekId, userId });
  return true;
}

export async function acceptOpenSeek(
  seekId: string,
  acceptor: PublicUser,
  options: { allowCanopy?: boolean } = {},
): Promise<{ ok: true; gameId: string } | { ok: false; error: string }> {
  const claimed = await convexMutation<
    { ok: true; seek: OpenSeekRecord } | { ok: false; error: string }
  >(api.seeks.claim, { id: seekId, acceptorId: acceptor.id });
  if (!claimed.ok) return claimed;

  const seek = claimed.seek;

  if (seek.canopyEventId && !options.allowCanopy) {
    await convexMutation(api.seeks.release, { id: seek.id }).catch(() => null);
    return {
      ok: false,
      error: "This table is part of a Canopy and pairs automatically.",
    };
  }

  if (seek.targetUserId && seek.targetUserId !== acceptor.id) {
    // Put the seek back so the intended player can still accept it.
    await convexMutation(api.seeks.release, { id: seek.id }).catch(() => null);
    return {
      ok: false,
      error: `This direct challenge is for @${seek.targetHandle ?? "another player"}.`,
    };
  }

  if (seek.canopyEventId) {
    // A Canopy pairing must never overlap another live Canopy game. This also
    // catches orphaned queue entries before they can create a second board.
    const activeGames = await listCanopyGames();
    const conflict = activeGames.find(
      (game) =>
        game.canopyEventId === seek.canopyEventId &&
        game.status !== "done" &&
        [game.playerOne.userId, game.playerTwo.userId].some(
          (id) => id === seek.creatorUserId || id === acceptor.id,
        ),
    );
    if (conflict) {
      await convexMutation(api.seeks.release, { id: seek.id }).catch(() => null);
      return {
        ok: false,
        error: "That player is already in a Canopy game.",
      };
    }
    // Clear both players' other open Canopy seeks before the board is created.
    const open = await listActiveSeeks(null, { canopyOnly: true });
    await Promise.all(
      open
        .filter(
          (item) =>
            item.canopyEventId === seek.canopyEventId &&
            (item.creatorUserId === seek.creatorUserId ||
              item.creatorUserId === acceptor.id),
        )
        .map((item) =>
          convexMutation(api.seeks.cancel, {
            id: item.id,
            userId: item.creatorUserId,
          }).catch(() => null),
        ),
    );
  }

  const creatorUser: PublicUser = (await getUserById(seek.creatorUserId)) ?? {
    id: seek.creatorUserId,
    handle: seek.hostHandle,
    fullName: seek.hostName,
    countryCode: seek.countryCode,
    avatarUrl: seek.avatarUrl,
    bio: "",
    ratings: {
      cswRapid: seek.rating,
      cswRegular: seek.rating,
      cswBlitz: seek.rating,
      nwlRapid: seek.rating,
    },
    online: true,
  };

  try {
    const game = await createGameRecord({
      mode: "seek",
      creator: creatorUser,
      opponentUser: acceptor,
      dictionary: seek.dictionary,
      minutesPerSide: seek.minutesPerSide,
      overtimeMaxSec: (seek.overtimeMinutes ?? 5) * 60,
      incrementSec: seek.incrementSec ?? 0,
      challengeRule: seek.challengeRule,
      rated: seek.rated,
      ...(seek.canopyEventId ? { canopyEventId: seek.canopyEventId } : {}),
    });
    await convexMutation(api.seeks.markMatched, { id: seek.id, gameId: game.id });
    return { ok: true, gameId: game.id };
  } catch (e) {
    // Never leave a claimed-but-gameless seek behind.
    await convexMutation(api.seeks.release, { id: seek.id }).catch(() => null);
    throw e;
  }
}
