import { api } from "../../convex/_generated/api";
import type { ChallengeRule } from "@/lib/gameFormat";
import type { VegasTerms } from "@/lib/vegasScorecard";
import { DictionaryName } from "./ackeePool";
import { getUserById, PublicUser } from "./authStore";
import { convexMutation, convexPublicQuery, convexQuery } from "./convex";
import {
  createGameRecord,
  enqueueUserGameTask,
  findLiveGameForUser,
  LiveGameExistsError,
  pickRating,
} from "./gameStore";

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
  vegasScoring?: boolean;
  vegasTerms?: VegasTerms;
  status: "open" | "matched" | "cancelled";
  matchedGameId?: string;
  /** When set, only this player may see and accept the seek. */
  targetUserId?: string;
  targetHandle?: string;
  /** Retired Canopy queue marker; such seeks are never listed. */
  canopyEventId?: string;
  createdAt: number;
}

export async function listActiveSeeks(
  viewerUserId?: string | null,
): Promise<OpenSeekRecord[]> {
  const seeks = await convexPublicQuery<OpenSeekRecord[]>(api.seeks.listActive, {
    now: Date.now(),
  });
  // Public seeks are visible to everyone. Direct seeks stay private to the
  // creator and the player they challenged. Retired Canopy seeks are hidden.
  return seeks
    .filter((seek) => !seek.canopyEventId)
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
    vegasScoring?: boolean;
    vegasTerms?: VegasTerms;
    targetUser?: PublicUser | null;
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
    ...(options.vegasScoring ? { vegasScoring: true } : {}),
    ...(options.vegasTerms ? { vegasTerms: options.vegasTerms } : {}),
    status: "open",
    ...(options.targetUser
      ? { targetUserId: options.targetUser.id, targetHandle: options.targetUser.handle }
      : {}),
    createdAt: Date.now(),
  };

  await convexMutation(api.seeks.create, { seek });
  if (options.targetUser) {
    void import("./push")
      .then(({ notifyDirectChallenge }) =>
        notifyDirectChallenge({
          seekId: seek.id,
          creatorHandle: creator.handle,
          creatorName: creator.fullName || creator.handle,
          targetUserId: options.targetUser!.id,
        }),
      )
      .catch((err) => console.error("[push] direct challenge failed", err));
  }
  return seek;
}

export async function cancelOpenSeek(seekId: string, userId: string): Promise<boolean> {
  await convexMutation(api.seeks.cancel, { id: seekId, userId });
  return true;
}

export async function acceptOpenSeek(
  seekId: string,
  acceptor: PublicUser,
): Promise<{ ok: true; gameId: string } | { ok: false; error: string }> {
  // Serialized per acceptor: two simultaneous accepts cannot seat them twice.
  return enqueueUserGameTask(acceptor.id, () => acceptOpenSeekInner(seekId, acceptor));
}

async function acceptOpenSeekInner(
  seekId: string,
  acceptor: PublicUser,
): Promise<{ ok: true; gameId: string } | { ok: false; error: string }> {
  const acceptorLive = await findLiveGameForUser(acceptor.id);
  if (acceptorLive) {
    return { ok: false, error: "Finish your current game first." };
  }
  const claimed = await convexMutation<
    { ok: true; seek: OpenSeekRecord } | { ok: false; error: string }
  >(api.seeks.claim, { id: seekId, acceptorId: acceptor.id });
  if (!claimed.ok) return claimed;

  const seek = claimed.seek;

  if (seek.vegasScoring && acceptor.isGuest) {
    await convexMutation(api.seeks.release, { id: seek.id }).catch(() => null);
    return { ok: false, error: "Create a free account to join Vegas scoring games." };
  }

  if (seek.targetUserId && seek.targetUserId !== acceptor.id) {
    // Put the seek back so the intended player can still accept it.
    await convexMutation(api.seeks.release, { id: seek.id }).catch(() => null);
    return {
      ok: false,
      error: `This direct challenge is for @${seek.targetHandle ?? "another player"}.`,
    };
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
      ...(seek.vegasScoring ? { vegasScoring: true } : {}),
      ...(seek.vegasTerms ? { vegasTerms: seek.vegasTerms } : {}),
    });
    await convexMutation(api.seeks.markMatched, { id: seek.id, gameId: game.id });
    void import("./push")
      .then(async ({ notifyMatchFound }) => {
        await notifyMatchFound({
          gameId: game.id,
          userId: acceptor.id,
          opponentHandle: seek.hostHandle,
          opponentName: seek.hostName,
        });
        if (seek.creatorUserId && seek.creatorUserId !== acceptor.id) {
          await notifyMatchFound({
            gameId: game.id,
            userId: seek.creatorUserId,
            opponentHandle: acceptor.handle,
            opponentName: acceptor.fullName || acceptor.handle,
          });
        }
      })
      .catch((err) => console.error("[push] match found failed", err));
    return { ok: true, gameId: game.id };
  } catch (e) {
    // Never leave a claimed-but-gameless seek behind.
    await convexMutation(api.seeks.release, { id: seek.id }).catch(() => null);
    if (e instanceof LiveGameExistsError) {
      return { ok: false, error: "That player is already in a game." };
    }
    throw e;
  }
}
